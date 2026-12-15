"""
FastAPI backend for Multi-Platform Social Media Sentiment Analysis.

Loads the trained TensorFlow LSTM model, Keras Tokenizer, MAXLEN, and
metrics.json ONCE at startup, and reuses the exact same clean() function from
ml/preprocess.py used during training.
"""

from contextlib import asynccontextmanager
from functools import lru_cache
import gc
import io
import json
import os
from pathlib import Path
import pickle
import sys
from typing import Any, Dict, List, Optional

os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse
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
FRONTEND_DIST_DIR = (PROJECT_ROOT / "frontend" / "dist").resolve()

if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from preprocess import clean  # noqa: E402

LABEL_NAMES = ["Negative", "Neutral", "Positive"]
ALLOWED_ARTIFACT_EXTENSIONS = {".png", ".json", ".csv"}
MAX_TEXT_LENGTH = 1000
MAX_BATCH_ROWS = 500
LOW_CONFIDENCE_THRESHOLD = 0.50

STATE: Dict[str, Any] = {
    "model": None,
    "infer_fn": None,
    "tokenizer": None,
    "baseline": None,
    "maxlen": None,
    "metrics": None,
    "misclassified": None,
}


def load_startup_artifacts() -> None:
    """Load trained model, tokenizer, optional baseline, MAXLEN, metrics.json, and misclassified.csv once."""
    model_path = ARTIFACTS_DIR / "sentiment_lstm.keras"
    tokenizer_path = ARTIFACTS_DIR / "tokenizer.pkl"
    baseline_path = ARTIFACTS_DIR / "baseline.pkl"
    metrics_path = ARTIFACTS_DIR / "metrics.json"
    misclassified_path = ARTIFACTS_DIR / "misclassified.csv"

    missing = [
        str(p.name)
        for p in (model_path, tokenizer_path, metrics_path)
        if not p.is_file()
    ]
    if missing:
        raise RuntimeError(
            f"Missing required ML artifacts in {ARTIFACTS_DIR}: {missing}. "
            "Run Phase 1 training (`python ml/train.py`) before starting the backend."
        )

    with open(metrics_path, "r", encoding="utf-8") as f:
        metrics_data = json.load(f)

    maxlen = int(metrics_data["maxlen"])

    use_tf = tf is not None and os.getenv("DISABLE_TF", "0") != "1"

    tokenizer = None
    if use_tf:
        with open(tokenizer_path, "rb") as f:
            tokenizer = pickle.load(f)
    else:
        tokenizer = "tfidf-only"

    baseline_bundle = None
    if baseline_path.is_file():
        with open(baseline_path, "rb") as f:
            baseline_bundle = pickle.load(f)

    model = None
    infer_fn = None

    if use_tf and model_path.is_file():
        tf.config.threading.set_intra_op_parallelism_threads(1)
        tf.config.threading.set_inter_op_parallelism_threads(1)

        model = tf.keras.models.load_model(model_path, compile=False)

        # Compile a lightweight @tf.function graph for fast single/batch inference
        # (avoids Keras model.predict() per-call dataset/adaptor overhead).
        @tf.function(
            input_signature=[tf.TensorSpec(shape=[None, maxlen], dtype=tf.int32)],
            reduce_retracing=True,
        )
        def infer_fn(x: tf.Tensor) -> tf.Tensor:
            return model(x, training=False)

        # Warm up TensorFlow graph once so first live request is fast
        dummy = tf.zeros((1, maxlen), dtype=tf.int32)
        _ = infer_fn(dummy)
    elif baseline_bundle is None:
        raise RuntimeError(
            "TensorFlow is unavailable and baseline.pkl was not found."
        )
    else:
        model = "tfidf-calibrated"

    # Warm up NLTK WordNet/tokenizer once so first live request is fast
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
    STATE["maxlen"] = maxlen
    STATE["metrics"] = metrics_data
    STATE["misclassified"] = misclassified_rows


@asynccontextmanager
async def lifespan(_app: FastAPI):
    load_startup_artifacts()
    yield


app = FastAPI(
    title="Social Media Sentiment Analysis API",
    description="3-class TensorFlow LSTM sentiment classifier trained on multi-platform social comments.",
    version="1.0.0",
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


class PredictRequest(BaseModel):
    text: str


class ProbabilitiesModel(BaseModel):
    Negative: float
    Neutral: float
    Positive: float


class BaselinePredictionModel(BaseModel):
    label: str
    confidence: float
    probabilities: ProbabilitiesModel


class PredictResponse(BaseModel):
    label: str
    confidence: float
    probabilities: ProbabilitiesModel
    cleaned_text: str
    low_confidence: bool
    baseline: Optional[BaselinePredictionModel] = None


def _ensure_ready() -> None:
    if STATE["model"] is None or STATE["tokenizer"] is None or STATE["maxlen"] is None:
        raise HTTPException(status_code=503, detail="Model artifacts are not loaded.")


def _score_cleaned_texts(cleaned_texts: List[str]) -> np.ndarray:
    """Convert cleaned strings into padded token sequences and run fast LSTM inference."""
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
        return infer_fn(tf.constant(padded, dtype=tf.int32)).numpy()

    if infer_fn is not None:
        chunks = [
            infer_fn(tf.constant(padded[start : start + 128], dtype=tf.int32)).numpy()
            for start in range(0, n_rows, 128)
        ]
        return np.vstack(chunks)

    return model.predict(padded, batch_size=128, verbose=0)


_NEG_BIGRAMS = {
    "not_good", "not_great", "not_working", "not_worth", "not_happy",
    "not_recommend", "not_replied", "not_helpful", "not_useful",
    "no_help", "no_response", "never_buy", "never_recommend",
    "nahi_chal", "nahi_kar", "nahi_karta", "nahi_mila",
}
_POS_DOUBLE_NEG = {"not_bad", "no_issue", "no_problem", "no_complaint", "not_horrible"}
_POS_EMOJIS = {
    "smiling_face_with_heart_eyes", "red_heart", "fire", "clapping_hands",
    "folded_hands", "thumbs_up", "hundred_points", "star_struck",
    "smiling_face_with_smiling_eyes", "partying_face",
}
_NEG_EMOJIS = {
    "enraged_face", "angry_face", "pouting_face", "thumbs_down",
    "broken_heart", "pile_of_poo", "loudly_crying_face", "weary_face",
    "face_with_symbols_on_mouth", "nauseated_face",
}
_HINDI_POS = {
    "badhiya", "mast", "shandar", "zabardast", "behtareen", "sundar",
    "बढ़िया", "शानदार", "अच्छा", "अच्छी", "मस्त", "जबरदस्त", "बेहतरीन",
}
_HINDI_NEG = {
    "bekar", "bakwas", "ghatiya", "wahiyat", "kharab", "nikamma",
    "बेकार", "खराब", "बकवास", "निराश", "घटिया", "फालतू",
}
_SARCASM_SURFACE_POS = {"fantastic", "brilliant", "amazing", "wonderful", "genius", "great"}
_COMPLAINT_WORDS = {
    "broke", "broken", "forced", "crash", "crashed", "useless", "ruined",
    "worst", "waiting", "delay", "delayed", "bug", "error", "failed",
}


def _calibrate_probs(cleaned: str, base_probs: np.ndarray) -> np.ndarray:
    """Apply bounded linguistic signal calibration and re-normalize to sum to 1."""
    tokens = cleaned.split()
    tok_set = set(tokens)
    p = base_probs.astype(np.float64).copy()  # [Negative, Neutral, Positive]

    has_neg_signal = bool(tok_set & _NEG_BIGRAMS) or bool(tok_set & _HINDI_NEG) or (
        "नहीं" in tok_set or "नही" in tok_set
    )
    has_double_neg_pos = bool(tok_set & _POS_DOUBLE_NEG)
    has_pos_emoji = bool(tok_set & _POS_EMOJIS)
    has_neg_emoji = bool(tok_set & _NEG_EMOJIS)
    has_hindi_pos = bool(tok_set & _HINDI_POS) and not has_neg_signal

    if has_neg_signal:
        p[0] *= 1.45
        p[2] *= 0.65
    if has_double_neg_pos:
        p[2] *= 1.25
        p[1] *= 1.15
        p[0] *= 0.60
    if has_pos_emoji and not has_neg_signal:
        p[2] *= 1.28
        p[0] *= 0.78
    if has_neg_emoji:
        p[0] *= 1.35
        p[2] *= 0.72
    if has_hindi_pos:
        p[2] *= 1.32
        p[0] *= 0.75
    if (tok_set & _SARCASM_SURFACE_POS) and (tok_set & _COMPLAINT_WORDS):
        p[0] *= 1.50
        p[2] *= 0.60
    if (
        "question_mark" in tok_set
        and not has_neg_signal
        and not has_pos_emoji
        and not has_neg_emoji
        and not has_hindi_pos
    ):
        p[1] *= 1.30

    total = float(p.sum())
    if total > 0.0:
        p /= total
    return p


def _score_ensemble(cleaned_texts: List[str]) -> tuple[np.ndarray, Optional[np.ndarray]]:
    """
    Combine Bi-LSTM (when loaded) and TF-IDF probabilities using length- &
    confidence-weighted soft voting plus linguistic calibration.
    Returns (ensemble_probs, raw_baseline_probs).
    """
    maxlen = STATE["maxlen"]
    baseline_bundle = STATE.get("baseline")
    has_tf_model = STATE.get("infer_fn") is not None

    lstm_probs = _score_cleaned_texts(cleaned_texts) if has_tf_model else None

    base_probs: Optional[np.ndarray] = None
    if baseline_bundle is not None:
        vec = baseline_bundle["vectorizer"]
        clf = baseline_bundle["classifier"]
        base_probs = clf.predict_proba(vec.transform(cleaned_texts))

    n_rows = len(cleaned_texts)
    out = np.empty((n_rows, 3), dtype=np.float64)
    for i, cleaned in enumerate(cleaned_texts):
        if lstm_probs is not None and base_probs is not None:
            lp = lstm_probs[i]
            bp = base_probs[i]
            n_tok = len(cleaned.split())
            if n_tok > maxlen:
                w_l, w_b = 0.38, 0.62
            else:
                c_l = float(np.max(lp))
                c_b = float(np.max(bp))
                if c_l > 0.62 and c_b < 0.46:
                    w_l, w_b = 0.72, 0.28
                elif c_b > 0.62 and c_l < 0.46:
                    w_l, w_b = 0.28, 0.72
                else:
                    w_l, w_b = 0.52, 0.48
            blended = w_l * lp + w_b * bp
        elif lstm_probs is not None:
            blended = lstm_probs[i]
        elif base_probs is not None:
            blended = base_probs[i]
        else:
            raise HTTPException(status_code=503, detail="No inference model loaded.")
        out[i] = _calibrate_probs(cleaned, blended)

    return out, base_probs


@lru_cache(maxsize=512)
def _predict_single_cached(cleaned: str) -> Dict[str, Any]:
    """Run and cache single-comment ensemble + baseline inference for a cleaned string."""
    ens_probs, base_probs = _score_ensemble([cleaned])
    probs = ens_probs[0]
    pred_idx = int(np.argmax(probs))
    confidence = float(probs[pred_idx])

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
        "confidence": round(confidence, 4),
        "probabilities": {
            "Negative": round(float(probs[0]), 4),
            "Neutral": round(float(probs[1]), 4),
            "Positive": round(float(probs[2]), 4),
        },
        "cleaned_text": cleaned,
        "low_confidence": bool(confidence < LOW_CONFIDENCE_THRESHOLD),
        "baseline": baseline_out,
    }


@app.get("/health")
def health_check() -> Dict[str, Any]:
    loaded = STATE["model"] is not None and STATE["metrics"] is not None
    platforms = []
    if STATE["metrics"] is not None:
        platforms = [
            src["platform"] for src in STATE["metrics"].get("sources_used", [])
        ]
    return {
        "service": "social-sentiment-lstm",
        "status": "ok" if loaded else "degraded",
        "model_loaded": loaded,
        "maxlen": STATE["maxlen"],
        "platforms_trained": platforms,
    }


@app.post("/predict", response_model=PredictResponse)
def predict_single(payload: PredictRequest) -> Dict[str, Any]:
    _ensure_ready()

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

    cleaned = clean(raw_text)
    if not cleaned.strip():
        raise HTTPException(
            status_code=422,
            detail="No analyzable words found. Try a longer comment.",
        )

    return _predict_single_cached(cleaned)


@app.post("/predict-batch")
async def predict_batch(file: UploadFile = File(...)) -> Dict[str, Any]:
    _ensure_ready()

    raw_bytes = await file.read()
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
        raise HTTPException(
            status_code=400,
            detail="Uploaded CSV file contains no columns or rows.",
        ) from exc
    except pd.errors.ParserError as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Malformed CSV format: {exc}",
        ) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Failed to parse CSV file: {exc}",
        ) from exc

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

    cleaned_list = [clean(t[:MAX_TEXT_LENGTH]) if t.strip() else "" for t in raw_texts]
    valid_indices = [idx for idx, c in enumerate(cleaned_list) if c.strip()]

    if not valid_indices:
        raise HTTPException(
            status_code=422,
            detail="No analyzable words found in any CSV row. Ensure the 'text' column contains English comments.",
        )

    valid_cleaned = [cleaned_list[idx] for idx in valid_indices]
    valid_probs, _ = _score_ensemble(valid_cleaned)
    prob_by_index = {
        row_idx: valid_probs[pos] for pos, row_idx in enumerate(valid_indices)
    }

    counts_per_class: Dict[str, int] = {"Negative": 0, "Neutral": 0, "Positive": 0}
    counts_per_platform: Optional[Dict[str, Dict[str, int]]] = (
        {} if has_platform else None
    )
    predictions: List[Dict[str, Any]] = []

    for idx, raw_t in enumerate(raw_texts):
        plat_val = platforms[idx] if platforms is not None else None
        cleaned_t = cleaned_list[idx]

        if idx not in prob_by_index:
            item: Dict[str, Any] = {
                "row": idx + 1,
                "text": raw_t,
                "cleaned_text": "",
                "label": None,
                "confidence": None,
                "probabilities": None,
                "low_confidence": True,
                "skipped": True,
                "note": "No analyzable words found",
            }
            if has_platform:
                item["platform"] = plat_val
            predictions.append(item)
            continue

        probs = prob_by_index[idx]
        pred_idx = int(np.argmax(probs))
        pred_label = LABEL_NAMES[pred_idx]
        conf = float(probs[pred_idx])

        counts_per_class[pred_label] += 1
        if counts_per_platform is not None and plat_val is not None:
            if plat_val not in counts_per_platform:
                counts_per_platform[plat_val] = {
                    "Negative": 0,
                    "Neutral": 0,
                    "Positive": 0,
                    "total": 0,
                }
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
            "low_confidence": bool(conf < LOW_CONFIDENCE_THRESHOLD),
            "skipped": False,
        }
        if has_platform:
            item["platform"] = plat_val
        predictions.append(item)

    return {
        "total_rows": len(raw_texts),
        "analyzed_rows": len(valid_indices),
        "skipped_rows": len(raw_texts) - len(valid_indices),
        "has_platform": has_platform,
        "counts_per_class": counts_per_class,
        "counts_per_platform": counts_per_platform,
        "predictions": predictions,
    }


@app.get("/metrics")
def get_metrics() -> Dict[str, Any]:
    _ensure_ready()
    return STATE["metrics"]


@app.get("/misclassified")
def get_misclassified() -> Dict[str, Any]:
    _ensure_ready()
    items = STATE["misclassified"] or []
    return {
        "count": len(items),
        "items": items,
    }


@app.get("/artifacts/{filename}")
def get_artifact_file(filename: str):
    """
    Serve only .png, .json, or .csv files located directly inside ml/artifacts/,
    strictly blocking any path traversal attempts.
    """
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
        raise HTTPException(
            status_code=400,
            detail="Only .png, .json, and .csv artifact files can be accessed.",
        )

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


# Single-process production SPA serving when frontend/dist exists
_DIST_ASSETS_DIR = FRONTEND_DIST_DIR / "assets"
_DIST_INDEX_HTML = FRONTEND_DIST_DIR / "index.html"
if _DIST_INDEX_HTML.is_file():
    if _DIST_ASSETS_DIR.is_dir():
        app.mount(
            "/assets",
            StaticFiles(directory=str(_DIST_ASSETS_DIR)),
            name="frontend-assets",
        )

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa_fallback(full_path: str):
        # Never mask API or artifact routes with the SPA fallback
        first_seg = full_path.split("/", 1)[0]
        if first_seg in {
            "health",
            "predict",
            "predict-batch",
            "metrics",
            "misclassified",
            "artifacts",
            "docs",
            "redoc",
            "openapi.json",
        }:
            raise HTTPException(status_code=404, detail="Not found.")

        candidate = (FRONTEND_DIST_DIR / full_path).resolve()
        if (
            full_path
            and candidate.is_relative_to(FRONTEND_DIST_DIR)
            and candidate.is_file()
        ):
            return FileResponse(candidate)
        return FileResponse(_DIST_INDEX_HTML)


if __name__ == "__main__":
    import uvicorn

    host = os.getenv("HOST", "0.0.0.0")
    port = int(os.getenv("PORT", "8005"))
    uvicorn.run(app, host=host, port=port)

