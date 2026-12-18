"""
FastAPI backend for VibeLens Social Media Sentiment Intelligence Platform.

Features:
  - Loads calibrated v2.0.0 ML artifacts (TF-IDF Word+Char LogReg/LinearSVC, Bi-LSTM,
    temperature/Platt calibration config, and SHA-256 manifest) once at startup.
  - Zero hardcoded sentiment probability overrides: uses real calibrated probabilities,
    configurable uncertainty thresholds, OOD/unsupported-language detection, and
    token-level linear feature attributions.
  - Production hardening: separate /health (liveness) and /ready (readiness) endpoints,
    per-IP sliding-window rate limiting, 2 MB CSV upload byte cap, non-blocking thread-pool
    inference, structured JSON logging, and live drift/latency telemetry (/ops/stats).
"""

from collections import deque
from contextlib import asynccontextmanager
import csv
import datetime
from functools import lru_cache
import gc
import hashlib
import io
import json
import logging
import os
from pathlib import Path
import pickle
import sys
import threading
import time
from typing import Any, Deque, Dict, List, Optional

os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import anyio
from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
import numpy as np
import pandas as pd
from pydantic import BaseModel

try:
    import tensorflow as tf
except ImportError:
    tf = None

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
ML_DIR = (PROJECT_ROOT / "ml").resolve()
ARTIFACTS_DIR = (ML_DIR / "artifacts").resolve()
FEEDBACK_PATH = (ML_DIR / "data" / "feedback" / "user_feedback.csv").resolve()
FRONTEND_DIST_DIR = (PROJECT_ROOT / "frontend" / "dist").resolve()
_FEEDBACK_LOCK = threading.Lock()

if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from preprocess import clean, detect_language, is_supported_language  # noqa: E402

LABEL_NAMES = ["Negative", "Neutral", "Positive"]
ALLOWED_ARTIFACT_EXTENSIONS = {".png", ".json", ".csv"}
MAX_TEXT_LENGTH = 1000
MAX_BATCH_ROWS = 500
MAX_CSV_BYTES = int(os.getenv("MAX_CSV_BYTES", str(2 * 1024 * 1024)))  # 2 MB default
LOW_CONFIDENCE_THRESHOLD = float(os.getenv("LOW_CONFIDENCE_THRESHOLD", "0.52"))
AMBIGUITY_MARGIN_THRESHOLD = float(os.getenv("AMBIGUITY_MARGIN_THRESHOLD", "0.10"))
RATE_LIMIT_PER_MIN = int(os.getenv("RATE_LIMIT_PER_MIN", "120"))

logger = logging.getLogger("vibelens.api")
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("%(message)s"))
    logger.addHandler(handler)
logger.setLevel(logging.INFO)

_RATE_BUCKETS: Dict[str, Deque[float]] = {}

STATE: Dict[str, Any] = {
    "model": None,
    "infer_fn": None,
    "tokenizer": None,
    "baseline": None,
    "linear_svc": None,
    "calibration": None,
    "manifest": None,
    "maxlen": None,
    "metrics": None,
    "misclassified": None,
    "checksum_verified": False,
    "model_version": "v2.0.0",
    "ops": {
        "total_requests": 0,
        "batch_requests": 0,
        "error_count": 0,
        "low_confidence_count": 0,
        "ood_count": 0,
        "class_counts": {"Negative": 0, "Neutral": 0, "Positive": 0},
        "language_counts": {},
        "total_latency_ms": 0.0,
    },
}


def _log_event(event: str, **fields: Any) -> None:
    payload = {"event": event, "ts": round(time.time(), 3), **fields}
    logger.info(json.dumps(payload, ensure_ascii=False))


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def _apply_temperature_scaling(probs: np.ndarray, temp: float) -> np.ndarray:
    eps = 1e-7
    log_p = np.log(np.clip(probs, eps, 1.0)) / max(float(temp), 1e-3)
    log_p -= np.max(log_p, axis=1, keepdims=True)
    exp_p = np.exp(log_p)
    return exp_p / np.sum(exp_p, axis=1, keepdims=True)


def load_startup_artifacts() -> None:
    """Load trained models, calibration metadata, manifest, and evaluation metrics once."""
    model_path = ARTIFACTS_DIR / "sentiment_lstm.keras"
    tokenizer_path = ARTIFACTS_DIR / "tokenizer.pkl"
    baseline_path = ARTIFACTS_DIR / "baseline.pkl"
    svc_path = ARTIFACTS_DIR / "linear_svc.pkl"
    calibration_path = ARTIFACTS_DIR / "calibration.json"
    manifest_path = ARTIFACTS_DIR / "manifest.json"
    metrics_path = ARTIFACTS_DIR / "metrics.json"
    misclassified_path = ARTIFACTS_DIR / "misclassified.csv"

    if not metrics_path.is_file():
        raise RuntimeError(
            f"Missing required metrics.json in {ARTIFACTS_DIR}. Run `python ml/train.py` first."
        )

    with open(metrics_path, "r", encoding="utf-8") as f:
        metrics_data = json.load(f)

    maxlen = int(metrics_data["maxlen"])

    calibration_cfg = {
        "lstm_temperature": 1.0,
        "ensemble_linear_model": "LogisticRegression",
        "ensemble_linear_weight": 0.8,
        "ensemble_lstm_weight": 0.2,
    }
    if calibration_path.is_file():
        with open(calibration_path, "r", encoding="utf-8") as f:
            calibration_cfg.update(json.load(f))

    manifest_data = None
    checksum_verified = False
    if manifest_path.is_file():
        with open(manifest_path, "r", encoding="utf-8") as f:
            manifest_data = json.load(f)
        expected_sums = manifest_data.get("artifact_checksums", {})
        checksum_verified = True
        for fname, expected_hash in expected_sums.items():
            fpath = ARTIFACTS_DIR / fname
            if fpath.is_file() and _sha256_file(fpath) != expected_hash:
                checksum_verified = False
                _log_event("artifact_checksum_mismatch", file=fname)
                break

    use_tf = tf is not None and os.getenv("DISABLE_TF", "0") != "1"
    tokenizer = None
    if use_tf and tokenizer_path.is_file():
        with open(tokenizer_path, "rb") as f:
            tokenizer = pickle.load(f)
    else:
        tokenizer = "tfidf-only"

    baseline_bundle = None
    if baseline_path.is_file():
        with open(baseline_path, "rb") as f:
            baseline_bundle = pickle.load(f)

    svc_bundle = None
    if svc_path.is_file():
        with open(svc_path, "rb") as f:
            svc_bundle = pickle.load(f)

    model = None
    infer_fn = None

    if use_tf and model_path.is_file():
        tf.config.threading.set_intra_op_parallelism_threads(1)
        tf.config.threading.set_inter_op_parallelism_threads(1)
        model = tf.keras.models.load_model(model_path, compile=False)

        @tf.function(
            input_signature=[tf.TensorSpec(shape=[None, maxlen], dtype=tf.int32)],
            reduce_retracing=True,
        )
        def infer_fn(x: tf.Tensor) -> tf.Tensor:
            return model(x, training=False)

        _ = infer_fn(tf.zeros((1, maxlen), dtype=tf.int32))
    elif baseline_bundle is None and svc_bundle is None:
        raise RuntimeError("No inference model artifacts found (TF and linear models missing).")
    else:
        model = "tfidf-calibrated"

    _ = clean("warming up wordnet lemmatizer and tokenizer")
    gc.collect()

    misclassified_rows: List[Dict[str, Any]] = []
    if misclassified_path.is_file():
        mis_df = pd.read_csv(misclassified_path, encoding="utf-8").fillna("")
        for _, row in mis_df.iterrows():
            misclassified_rows.append(
                {
                    "platform": str(row.get("platform", "")),
                    "text": str(row.get("text", "")),
                    "true": str(row.get("true", "")),
                    "predicted": str(row.get("predicted", "")),
                    "confidence": float(row.get("confidence", 0.0)),
                }
            )

    STATE["model"] = model
    STATE["infer_fn"] = infer_fn
    STATE["tokenizer"] = tokenizer
    STATE["baseline"] = baseline_bundle
    STATE["linear_svc"] = svc_bundle
    STATE["calibration"] = calibration_cfg
    STATE["manifest"] = manifest_data
    STATE["checksum_verified"] = checksum_verified
    STATE["model_version"] = str(
        (manifest_data or {}).get("model_version") or metrics_data.get("model_version") or "v2.0.0"
    )
    STATE["maxlen"] = maxlen
    STATE["metrics"] = metrics_data
    STATE["misclassified"] = misclassified_rows

    _log_event(
        "startup_complete",
        model_version=STATE["model_version"],
        tf_loaded=infer_fn is not None,
        checksum_verified=checksum_verified,
    )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_startup_artifacts()
    yield


app = FastAPI(
    title="VibeLens Sentiment Intelligence API",
    description="Calibrated 3-class multilingual sentiment classifier (English, Hinglish, Hindi).",
    version="2.0.0",
    lifespan=lifespan,
)

_CORS_RAW = os.getenv("CORS_ORIGINS", "*").strip()
_CORS_ORIGINS = (
    ["*"]
    if _CORS_RAW == "*"
    else [o.strip() for o in _CORS_RAW.split(",") if o.strip()]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_CORS_ORIGINS,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.middleware("http")
async def rate_limit_and_error_guard(request: Request, call_next):
    path = request.url.path
    if path in {"/predict", "/predict-batch", "/feedback"} and RATE_LIMIT_PER_MIN > 0:
        client_ip = request.client.host if request.client else "unknown"
        now = time.monotonic()
        bucket = _RATE_BUCKETS.setdefault(client_ip, deque())
        while bucket and now - bucket[0] > 60.0:
            bucket.popleft()
        if len(bucket) >= RATE_LIMIT_PER_MIN:
            return JSONResponse(
                status_code=429,
                content={"detail": "Rate limit exceeded. Please retry in a few seconds."},
                headers={"Retry-After": "60"},
            )
        bucket.append(now)

    try:
        return await call_next(request)
    except HTTPException:
        raise
    except Exception as exc:
        STATE["ops"]["error_count"] += 1
        _log_event("unhandled_error", path=path, error_type=type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content={"detail": "Internal inference error. Please try again later."},
        )


class PredictRequest(BaseModel):
    text: str


class FeedbackRequest(BaseModel):
    text: str
    predicted_label: str
    is_correct: bool
    corrected_label: Optional[str] = None
    confidence: Optional[float] = None
    language: Optional[str] = None


class ProbabilitiesModel(BaseModel):
    Negative: float
    Neutral: float
    Positive: float


class AttributionItem(BaseModel):
    token: str
    impact: float
    direction: str


class BaselinePredictionModel(BaseModel):
    label: str
    confidence: float
    probabilities: ProbabilitiesModel


class PredictResponse(BaseModel):
    label: str
    sentiment: str
    confidence: float
    probabilities: ProbabilitiesModel
    cleaned_text: str
    low_confidence: bool
    uncertain: bool
    ood_detected: bool
    language: str
    model_version: str
    attributions: List[AttributionItem] = []
    baseline: Optional[BaselinePredictionModel] = None


def _ensure_ready() -> None:
    if STATE["model"] is None or STATE["tokenizer"] is None or STATE["maxlen"] is None:
        raise HTTPException(status_code=503, detail="Model artifacts are not loaded.")


def _score_lstm_batch(cleaned_texts: List[str]) -> np.ndarray:
    tokenizer = STATE["tokenizer"]
    maxlen = STATE["maxlen"]
    infer_fn = STATE.get("infer_fn")
    model = STATE["model"]

    sequences = tokenizer.texts_to_sequences(cleaned_texts)
    n_rows = len(sequences)
    padded = np.zeros((n_rows, maxlen), dtype=np.int32)
    for i, seq in enumerate(sequences):
        if seq:
            length = min(len(seq), maxlen)
            padded[i, :length] = seq[:length]

    if infer_fn is not None and n_rows <= 128:
        raw = infer_fn(tf.constant(padded, dtype=tf.int32)).numpy()
    elif infer_fn is not None:
        chunks = [
            infer_fn(tf.constant(padded[s : s + 128], dtype=tf.int32)).numpy()
            for s in range(0, n_rows, 128)
        ]
        raw = np.vstack(chunks)
    else:
        raw = model.predict(padded, batch_size=128, verbose=0)

    temp = float((STATE.get("calibration") or {}).get("lstm_temperature", 1.0))
    return _apply_temperature_scaling(raw, temp)


def _compute_token_attributions(cleaned: str, pred_idx: int, top_k: int = 6) -> List[Dict[str, Any]]:
    """
    Compute linear model feature attributions (TF-IDF weight * class coefficient)
    for explainability. Represents statistical association, not causal proof.
    """
    bundle = STATE.get("baseline") or STATE.get("linear_svc")
    if not bundle:
        return []
    vec = bundle.get("vectorizer")
    raw_clf = bundle.get("raw_classifier")
    if vec is None or raw_clf is None or not hasattr(raw_clf, "coef_"):
        return []

    try:
        word_vec = None
        if hasattr(vec, "transformer_list"):
            for name, trans in vec.transformer_list:
                if name == "word":
                    word_vec = trans
                    break
        else:
            word_vec = vec

        if word_vec is None:
            return []

        x_word = word_vec.transform([cleaned])
        n_word_feats = len(word_vec.get_feature_names_out())
        coefs = raw_clf.coef_[pred_idx, :n_word_feats]
        feature_names = word_vec.get_feature_names_out()

        row_coo = x_word.tocoo()
        contributions = []
        for col_idx, val in zip(row_coo.col, row_coo.data):
            score = float(val * coefs[col_idx])
            contributions.append((feature_names[col_idx], score))

        contributions.sort(key=lambda item: abs(item[1]), reverse=True)
        out: List[Dict[str, Any]] = []
        for tok, score in contributions[:top_k]:
            out.append(
                {
                    "token": str(tok),
                    "impact": round(score, 4),
                    "direction": "supports" if score >= 0 else "opposes",
                }
            )
        return out
    except Exception:
        return []


def _check_ood_flags(cleaned_texts: List[str], languages: List[str]) -> List[bool]:
    """Detect out-of-distribution inputs via unsupported script or zero vocabulary overlap."""
    bundle = STATE.get("baseline") or STATE.get("linear_svc")
    word_nnz: Optional[np.ndarray] = None
    if bundle is not None and bundle.get("vectorizer") is not None:
        vec = bundle["vectorizer"]
        word_vec = None
        if hasattr(vec, "transformer_list"):
            for name, trans in vec.transformer_list:
                if name == "word":
                    word_vec = trans
                    break
        else:
            word_vec = vec
        if word_vec is not None:
            mat = word_vec.transform(cleaned_texts)
            word_nnz = np.asarray(mat.getnnz(axis=1)).ravel()

    flags: List[bool] = []
    for i, lang in enumerate(languages):
        unsupported = not is_supported_language(lang)
        zero_vocab = word_nnz is not None and int(word_nnz[i]) == 0
        flags.append(bool(unsupported or zero_vocab))
    return flags


def _score_ensemble(cleaned_texts: List[str]) -> tuple[np.ndarray, Optional[np.ndarray]]:
    """
    Combine calibrated Linear and calibrated Bi-LSTM probabilities using
    validation-tuned weights from calibration.json (no heuristic rule overrides).
    """
    cal = STATE.get("calibration") or {}
    w_lin = float(cal.get("ensemble_linear_weight", 0.8))
    w_lstm = float(cal.get("ensemble_lstm_weight", 0.2))

    baseline_bundle = STATE.get("baseline")
    svc_bundle = STATE.get("linear_svc")
    has_tf = STATE.get("infer_fn") is not None

    lstm_probs = _score_lstm_batch(cleaned_texts) if has_tf else None

    base_probs: Optional[np.ndarray] = None
    if baseline_bundle is not None:
        base_probs = baseline_bundle["classifier"].predict_proba(
            baseline_bundle["vectorizer"].transform(cleaned_texts)
        )

    lin_probs = base_probs
    if cal.get("ensemble_linear_model") == "LinearSVC" and svc_bundle is not None:
        lin_probs = svc_bundle["classifier"].predict_proba(
            svc_bundle["vectorizer"].transform(cleaned_texts)
        )
    elif lin_probs is None and svc_bundle is not None:
        lin_probs = svc_bundle["classifier"].predict_proba(
            svc_bundle["vectorizer"].transform(cleaned_texts)
        )

    if lstm_probs is not None and lin_probs is not None:
        blended = w_lin * lin_probs + w_lstm * lstm_probs
    elif lin_probs is not None:
        blended = lin_probs
    elif lstm_probs is not None:
        blended = lstm_probs
    else:
        raise HTTPException(status_code=503, detail="No inference model loaded.")

    row_sums = np.sum(blended, axis=1, keepdims=True)
    normalized = np.divide(blended, row_sums, out=np.full_like(blended, 1.0 / 3.0), where=row_sums > 0)
    return normalized, base_probs


@lru_cache(maxsize=512)
def _predict_single_cached(cleaned: str, language: str) -> Dict[str, Any]:
    """Run and cache calibrated single-comment inference + token attributions."""
    ens_probs, base_probs = _score_ensemble([cleaned])
    probs = ens_probs[0]
    sorted_probs = np.sort(probs)
    margin = float(sorted_probs[-1] - sorted_probs[-2])
    pred_idx = int(np.argmax(probs))
    confidence = float(probs[pred_idx])

    ood_flag = _check_ood_flags([cleaned], [language])[0]
    uncertain = bool(
        confidence < LOW_CONFIDENCE_THRESHOLD
        or margin < AMBIGUITY_MARGIN_THRESHOLD
        or ood_flag
    )
    attributions = _compute_token_attributions(cleaned, pred_idx, top_k=6)

    baseline_out = None
    if base_probs is not None:
        b_probs = base_probs[0]
        b_idx = int(np.argmax(b_probs))
        baseline_out = {
            "label": LABEL_NAMES[b_idx],
            "confidence": round(float(b_probs[b_idx]), 4),
            "probabilities": {
                "Negative": round(float(b_probs[0]), 4),
                "Neutral": round(float(b_probs[1]), 4),
                "Positive": round(float(b_probs[2]), 4),
            },
        }

    return {
        "label": LABEL_NAMES[pred_idx],
        "sentiment": LABEL_NAMES[pred_idx],
        "confidence": round(confidence, 4),
        "probabilities": {
            "Negative": round(float(probs[0]), 4),
            "Neutral": round(float(probs[1]), 4),
            "Positive": round(float(probs[2]), 4),
        },
        "cleaned_text": cleaned,
        "low_confidence": uncertain,
        "uncertain": uncertain,
        "ood_detected": ood_flag,
        "language": language,
        "model_version": STATE["model_version"],
        "attributions": attributions,
        "baseline": baseline_out,
    }


@app.get("/health")
def health_check() -> Dict[str, Any]:
    """Liveness check confirming process & model state."""
    loaded = STATE["model"] is not None and STATE["metrics"] is not None
    platforms = []
    if STATE["metrics"] is not None:
        platforms = [src["platform"] for src in STATE["metrics"].get("sources_used", [])]
    return {
        "service": "social-sentiment-lstm",
        "status": "ok" if loaded else "degraded",
        "model_loaded": loaded,
        "model_version": STATE["model_version"],
        "maxlen": STATE["maxlen"],
        "platforms_trained": platforms,
    }


@app.get("/ready")
def readiness_check() -> JSONResponse:
    """Strict readiness probe verifying model + manifest checksums."""
    ready = (
        STATE["model"] is not None
        and STATE["metrics"] is not None
        and (STATE["baseline"] is not None or STATE["infer_fn"] is not None)
    )
    if not ready:
        return JSONResponse(status_code=503, content={"ready": False, "reason": "Artifacts not loaded"})
    return JSONResponse(
        status_code=200,
        content={
            "ready": True,
            "model_version": STATE["model_version"],
            "checksum_verified": STATE["checksum_verified"],
        },
    )


@app.get("/manifest")
def get_manifest() -> Dict[str, Any]:
    """Return MLOps model version, dataset SHA-256, and artifact checksums."""
    _ensure_ready()
    return STATE["manifest"] or {"model_version": STATE["model_version"]}


@app.get("/ops/stats")
def get_ops_stats() -> Dict[str, Any]:
    """Return live inference telemetry, latency, and class/language drift counts."""
    ops = STATE["ops"]
    n = ops["total_requests"]
    return {
        "model_version": STATE["model_version"],
        "total_requests": n,
        "batch_requests": ops["batch_requests"],
        "error_count": ops["error_count"],
        "low_confidence_rate": round(ops["low_confidence_count"] / n, 4) if n else 0.0,
        "ood_rate": round(ops["ood_count"] / n, 4) if n else 0.0,
        "avg_latency_ms": round(ops["total_latency_ms"] / n, 2) if n else 0.0,
        "class_counts": ops["class_counts"],
        "language_counts": ops["language_counts"],
    }


@app.post("/predict", response_model=PredictResponse)
async def predict_single(payload: PredictRequest) -> Dict[str, Any]:
    _ensure_ready()
    t0 = time.perf_counter()

    if not isinstance(payload.text, str):
        raise HTTPException(status_code=422, detail="Field 'text' must be a string.")

    raw_text = payload.text
    if len(raw_text.strip()) < 1:
        raise HTTPException(
            status_code=422,
            detail="Comment text must be between 1 and 1000 characters.",
        )
    if len(raw_text) > MAX_TEXT_LENGTH:
        raise HTTPException(
            status_code=422,
            detail=f"Comment text exceeds maximum length of {MAX_TEXT_LENGTH} characters (got {len(raw_text)}).",
        )

    language = detect_language(raw_text)
    cleaned = clean(raw_text)
    if not cleaned.strip():
        raise HTTPException(
            status_code=422,
            detail="No analyzable words found. Try a longer comment.",
        )

    result = await anyio.to_thread.run_sync(_predict_single_cached, cleaned, language)

    latency_ms = (time.perf_counter() - t0) * 1000.0
    ops = STATE["ops"]
    ops["total_requests"] += 1
    ops["total_latency_ms"] += latency_ms
    ops["class_counts"][result["label"]] = ops["class_counts"].get(result["label"], 0) + 1
    ops["language_counts"][language] = ops["language_counts"].get(language, 0) + 1
    if result["low_confidence"]:
        ops["low_confidence_count"] += 1
    if result["ood_detected"]:
        ops["ood_count"] += 1

    _log_event(
        "predict",
        label=result["label"],
        confidence=result["confidence"],
        language=language,
        uncertain=result["uncertain"],
        ood=result["ood_detected"],
        latency_ms=round(latency_ms, 2),
    )
    return result


@app.post("/predict-batch")
async def predict_batch(file: UploadFile = File(...)) -> Dict[str, Any]:
    _ensure_ready()
    t0 = time.perf_counter()

    raw_bytes = await file.read(MAX_CSV_BYTES + 1)
    if len(raw_bytes) > MAX_CSV_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"CSV file exceeds maximum size of {MAX_CSV_BYTES // (1024 * 1024)} MB.",
        )
    if not raw_bytes or not raw_bytes.strip():
        raise HTTPException(
            status_code=400,
            detail="Uploaded CSV file is empty. Please upload a CSV with a 'text' column.",
        )

    try:
        decoded_text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise HTTPException(
            status_code=400,
            detail="Could not decode file as UTF-8. Please save your CSV with UTF-8 encoding and try again.",
        ) from exc

    try:
        df = pd.read_csv(io.StringIO(decoded_text))
    except pd.errors.EmptyDataError as exc:
        raise HTTPException(status_code=400, detail="Uploaded CSV file contains no columns or rows.") from exc
    except pd.errors.ParserError as exc:
        raise HTTPException(status_code=400, detail=f"Malformed CSV format: {exc}") from exc
    except Exception:
        raise HTTPException(status_code=400, detail="Failed to parse CSV file.")

    df.columns = [str(col).strip() for col in df.columns]

    if "text" not in df.columns:
        raise HTTPException(
            status_code=400,
            detail=f"Missing required 'text' column. Found columns: {list(df.columns)}",
        )
    if len(df) == 0:
        raise HTTPException(
            status_code=400,
            detail="CSV has headers but 0 data rows. Add at least 1 comment row.",
        )
    if len(df) > MAX_BATCH_ROWS:
        raise HTTPException(
            status_code=400,
            detail=f"CSV has {len(df)} rows, exceeding the maximum allowed {MAX_BATCH_ROWS} rows per batch.",
        )

    has_platform = "platform" in df.columns
    raw_texts = df["text"].fillna("").astype(str).tolist()
    platforms: Optional[List[str]] = None
    if has_platform:
        platforms = (
            df["platform"]
            .fillna("Unspecified")
            .astype(str)
            .str.strip()
            .replace("", "Unspecified")
            .tolist()
        )

    languages = [detect_language(t[:MAX_TEXT_LENGTH]) for t in raw_texts]
    cleaned_list = [clean(t[:MAX_TEXT_LENGTH]) if t.strip() else "" for t in raw_texts]
    valid_indices = [idx for idx, c in enumerate(cleaned_list) if c.strip()]

    if not valid_indices:
        raise HTTPException(
            status_code=422,
            detail="No analyzable words found in any CSV row.",
        )

    valid_cleaned = [cleaned_list[idx] for idx in valid_indices]
    valid_langs = [languages[idx] for idx in valid_indices]

    def _run_batch():
        probs_mat, _ = _score_ensemble(valid_cleaned)
        ood_flags = _check_ood_flags(valid_cleaned, valid_langs)
        return probs_mat, ood_flags

    valid_probs, valid_oods = await anyio.to_thread.run_sync(_run_batch)
    prob_by_index = {row_idx: valid_probs[pos] for pos, row_idx in enumerate(valid_indices)}
    ood_by_index = {row_idx: valid_oods[pos] for pos, row_idx in enumerate(valid_indices)}

    counts_per_class: Dict[str, int] = {"Negative": 0, "Neutral": 0, "Positive": 0}
    counts_per_platform: Optional[Dict[str, Dict[str, int]]] = {} if has_platform else None
    predictions: List[Dict[str, Any]] = []

    for idx, raw_t in enumerate(raw_texts):
        plat_val = platforms[idx] if platforms is not None else None
        cleaned_t = cleaned_list[idx]
        lang_val = languages[idx]

        if idx not in prob_by_index:
            item: Dict[str, Any] = {
                "row": idx + 1,
                "text": raw_t,
                "cleaned_text": "",
                "label": None,
                "confidence": None,
                "probabilities": None,
                "language": lang_val,
                "low_confidence": True,
                "ood_detected": True,
                "skipped": True,
                "note": "No analyzable words found",
            }
            if has_platform:
                item["platform"] = plat_val
            predictions.append(item)
            continue

        probs = prob_by_index[idx]
        sorted_p = np.sort(probs)
        margin = float(sorted_p[-1] - sorted_p[-2])
        pred_idx = int(np.argmax(probs))
        pred_label = LABEL_NAMES[pred_idx]
        conf = float(probs[pred_idx])
        ood_flag = ood_by_index[idx]
        uncertain = bool(
            conf < LOW_CONFIDENCE_THRESHOLD
            or margin < AMBIGUITY_MARGIN_THRESHOLD
            or ood_flag
        )

        counts_per_class[pred_label] += 1
        if counts_per_platform is not None and plat_val is not None:
            if plat_val not in counts_per_platform:
                counts_per_platform[plat_val] = {"Negative": 0, "Neutral": 0, "Positive": 0, "total": 0}
            counts_per_platform[plat_val][pred_label] += 1
            counts_per_platform[plat_val]["total"] += 1

        item = {
            "row": idx + 1,
            "text": raw_t,
            "cleaned_text": cleaned_t,
            "label": pred_label,
            "confidence": round(conf, 4),
            "probabilities": {
                "Negative": round(float(probs[0]), 4),
                "Neutral": round(float(probs[1]), 4),
                "Positive": round(float(probs[2]), 4),
            },
            "language": lang_val,
            "low_confidence": uncertain,
            "ood_detected": ood_flag,
            "skipped": False,
        }
        if has_platform:
            item["platform"] = plat_val
        predictions.append(item)

    STATE["ops"]["batch_requests"] += 1
    _log_event("predict_batch", rows=len(raw_texts), analyzed=len(valid_indices), latency_ms=round((time.perf_counter() - t0) * 1000.0, 2))

    return {
        "model_version": STATE["model_version"],
        "total_rows": len(raw_texts),
        "analyzed_rows": len(valid_indices),
        "skipped_rows": len(raw_texts) - len(valid_indices),
        "has_platform": has_platform,
        "counts_per_class": counts_per_class,
        "counts_per_platform": counts_per_platform,
        "predictions": predictions,
    }


@app.post("/feedback")
def submit_feedback(payload: FeedbackRequest) -> Dict[str, Any]:
    """
    Record human review feedback into ml/data/feedback/user_feedback.csv
    with verified=False. Never auto-retrains production models on unverified input.
    """
    raw_text = (payload.text or "").strip()
    if not raw_text or len(raw_text) > MAX_TEXT_LENGTH:
        raise HTTPException(
            status_code=422,
            detail=f"Feedback text must be between 1 and {MAX_TEXT_LENGTH} characters.",
        )

    if payload.predicted_label not in LABEL_NAMES:
        raise HTTPException(status_code=422, detail="Invalid predicted_label.")

    if payload.is_correct:
        final_label = payload.predicted_label
    else:
        if payload.corrected_label not in LABEL_NAMES:
            raise HTTPException(
                status_code=422,
                detail="Please select the correct sentiment (Negative, Neutral, or Positive).",
            )
        final_label = payload.corrected_label

    cleaned = clean(raw_text)
    language = payload.language or detect_language(raw_text)
    ts_utc = datetime.datetime.now(datetime.timezone.utc).isoformat()
    row = [
        ts_utc,
        raw_text,
        cleaned,
        payload.predicted_label,
        round(float(payload.confidence), 4) if payload.confidence is not None else "",
        bool(payload.is_correct),
        final_label,
        language,
        STATE["model_version"],
        False,  # verified=False: requires human audit before retraining/eval
    ]

    with _FEEDBACK_LOCK:
        FEEDBACK_PATH.parent.mkdir(parents=True, exist_ok=True)
        write_header = not FEEDBACK_PATH.is_file() or FEEDBACK_PATH.stat().st_size == 0
        with open(FEEDBACK_PATH, "a", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            if write_header:
                writer.writerow(
                    [
                        "timestamp_utc",
                        "text",
                        "cleaned_text",
                        "predicted_label",
                        "confidence",
                        "is_correct",
                        "corrected_label",
                        "language",
                        "model_version",
                        "verified",
                    ]
                )
            writer.writerow(row)

    _log_event(
        "feedback_recorded",
        is_correct=bool(payload.is_correct),
        predicted=payload.predicted_label,
        corrected=final_label,
        verified=False,
    )
    return {
        "status": "recorded",
        "verified": False,
        "corrected_label": final_label,
        "message": "Feedback saved to review queue (pending verification before future evaluation).",
    }


@app.get("/feedback/stats")
def get_feedback_stats() -> Dict[str, Any]:
    """Return aggregate counts of reviewed vs pending user feedback."""
    if not FEEDBACK_PATH.is_file():
        return {"total": 0, "correct": 0, "incorrect": 0, "verified": 0, "pending_review": 0}
    try:
        df = pd.read_csv(FEEDBACK_PATH, encoding="utf-8")
        total = int(len(df))
        correct = int(df["is_correct"].astype(str).str.lower().isin({"true", "1"}).sum()) if "is_correct" in df.columns else 0
        verified = int(df["verified"].astype(str).str.lower().isin({"true", "1"}).sum()) if "verified" in df.columns else 0
        return {
            "total": total,
            "correct": correct,
            "incorrect": total - correct,
            "verified": verified,
            "pending_review": total - verified,
        }
    except Exception:
        return {"total": 0, "correct": 0, "incorrect": 0, "verified": 0, "pending_review": 0}


@app.get("/metrics")
def get_metrics() -> Dict[str, Any]:
    _ensure_ready()
    return STATE["metrics"]


@app.get("/misclassified")
def get_misclassified() -> Dict[str, Any]:
    _ensure_ready()
    items = STATE["misclassified"] or []
    return {"count": len(items), "items": items}


@app.get("/artifacts/{filename}")
def get_artifact_file(filename: str):
    """Serve only .png, .json, or .csv files inside ml/artifacts/, blocking traversal."""
    if (
        not filename
        or "/" in filename
        or "\\" in filename
        or ".." in filename
        or Path(filename).name != filename
    ):
        raise HTTPException(status_code=400, detail="Invalid artifact filename.")

    suffix = Path(filename).suffix.lower()
    if suffix not in ALLOWED_ARTIFACT_EXTENSIONS:
        raise HTTPException(status_code=400, detail="Only .png, .json, and .csv artifact files can be accessed.")

    candidate = (ARTIFACTS_DIR / filename).resolve()
    if candidate.parent != ARTIFACTS_DIR or not candidate.is_relative_to(ARTIFACTS_DIR):
        raise HTTPException(status_code=400, detail="Path traversal blocked.")

    if not candidate.is_file():
        raise HTTPException(status_code=404, detail=f"Artifact '{filename}' not found.")

    media_types = {
        ".png": "image/png",
        ".json": "application/json",
        ".csv": "text/csv; charset=utf-8",
    }
    return FileResponse(candidate, media_type=media_types[suffix])


_DIST_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"
_DIST_INDEX_HTML = FRONTEND_DIST_DIR / "index.html"
if _DIST_INDEX_HTML.is_file():
    if _DIST_ASSETS_DIR.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_DIST_ASSETS_DIR)), name="frontend-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa_fallback(full_path: str):
        first_seg = full_path.split("/", 1)[0]
        if first_seg in {
            "health",
            "ready",
            "manifest",
            "ops",
            "predict",
            "predict-batch",
            "feedback",
            "metrics",
            "misclassified",
            "artifacts",
            "docs",
            "redoc",
            "openapi.json",
        }:
            raise HTTPException(status_code=404, detail="Not found.")

        candidate = (FRONTEND_DIST_DIR / full_path).resolve()
        if full_path and candidate.is_relative_to(FRONTEND_DIST_DIR) and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(_DIST_INDEX_HTML)


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "8005"))
    uvicorn.run(app, host=host, port=port)
