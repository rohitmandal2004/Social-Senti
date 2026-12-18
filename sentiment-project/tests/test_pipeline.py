"""
Comprehensive regression & production-readiness test suite for VibeLens.

Covers:
  1. Dataset validation
  2. Preprocessing & language detection
  3. Model loading, readiness & MLOps manifest checksums
  4. Single prediction & functional sentiment cases
  5. Batch CSV prediction
  6. Multilingual & unsupported-script OOD detection
  7. Invalid input & payload-size validation
  8. Probability normalization & calibration (ECE)
  9. API security & rate limiting
 10. Inference latency & /ops/stats telemetry

Run from sentiment-project/:
    pytest tests/test_pipeline.py -v
"""

import json
from pathlib import Path
import sys
import time

from fastapi.testclient import TestClient
import pandas as pd
import pytest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ML_DIR = PROJECT_ROOT / "ml"
BACKEND_DIR = PROJECT_ROOT / "backend"
ARTIFACTS_DIR = ML_DIR / "artifacts"

for p in (str(ML_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from preprocess import clean, detect_language, is_supported_language  # noqa: E402
import main as backend_main  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(backend_main.app) as c:
        yield c


# ---------------------------------------------------------------------------
# 1. Dataset validation tests
# ---------------------------------------------------------------------------

def test_dataset_hygiene_and_no_conflicting_labels():
    combined_path = ML_DIR / "data" / "combined.csv"
    assert combined_path.is_file()
    df = pd.read_csv(combined_path, encoding="utf-8")
    assert {"text", "label", "platform"}.issubset(df.columns)
    assert df[["text", "label", "platform"]].isna().sum().sum() == 0
    assert set(df["label"].unique()) == {0, 1, 2}
    # No conflicting labels on identical lowercased raw text
    dups = df.assign(k=df["text"].astype(str).str.lower()).groupby("k")["label"].nunique()
    assert int((dups > 1).sum()) == 0


# ---------------------------------------------------------------------------
# 2. Preprocessing & language detection tests
# ---------------------------------------------------------------------------

def test_clean_negation_bigrams_and_contractions():
    assert clean("this is not good") == "not_good"
    assert clean("I can't stand this") == "not_stand"
    assert clean("this is not bad") == "not_bad"
    assert "not_good" in clean("this is not very good")


def test_clean_preserves_emoji_sentiment_and_question_mark():
    res = clean("Worked first try 😍")
    assert "smiling_face_with_heart_eyes" in res
    assert "worked first try" in res

    q_res = clean("what song is playing at 5:14?")
    assert q_res == "song playing question_mark"


def test_clean_strips_urls_mentions_html_timestamps_and_hashtags():
    raw = "@user Check https://example.com at 12:34 &amp; #Awesome soooo cool!!!"
    cleaned = clean(raw)
    assert "http" not in cleaned
    assert "user" not in cleaned
    assert "12" not in cleaned
    assert "amp" not in cleaned
    assert "#" not in cleaned
    assert "soo cool" in cleaned


def test_clean_returns_empty_for_noise_only():
    assert clean("https://t.co/xyz @user 5:14 !!!") == ""
    assert clean("   ") == ""


def test_clean_and_detect_multilingual():
    hi = clean("बैटरी लाइफ बहुत बढ़िया है।")
    assert "बैटरी" in hi and "बढ़िया" in hi
    assert "है" not in hi
    assert "।" not in hi

    hi_neg = clean("क्वालिटी अच्छी नहीं है")
    assert "अच्छी" in hi_neg and "नहीं" in hi_neg

    hg = clean("Bhai video bahut mast hai aur kuch kaam nahi karta 😡")
    assert "mast" in hg and "nahi_karta" in hg and "enraged_face" in hg

    assert detect_language("The food was delicious!") == "English"
    assert detect_language("वाह! खाना बहुत अच्छा था।") == "Hindi"
    assert detect_language("Bhai video bahut mast hai") == "Hinglish"
    assert detect_language("খাবারটা খুব ভালো ছিল।") == "Bengali (Unsupported)"
    assert is_supported_language("English") is True
    assert is_supported_language("Bengali (Unsupported)") is False


# ---------------------------------------------------------------------------
# 3. Model loading, readiness & MLOps manifest tests
# ---------------------------------------------------------------------------

def test_health_readiness_and_manifest(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["service"] == "social-sentiment-lstm"
    assert body["status"] == "ok"
    assert body["model_loaded"] is True
    assert body["model_version"] == "v2.0.0"

    ready = client.get("/ready")
    assert ready.status_code == 200
    assert ready.json()["ready"] is True
    assert ready.json()["checksum_verified"] is True

    man = client.get("/manifest")
    assert man.status_code == 200
    assert man.json()["model_version"] == "v2.0.0"
    assert "dataset_sha256" in man.json()


# ---------------------------------------------------------------------------
# 4 & 6. Single prediction, functional cases, explainability & OOD tests
# ---------------------------------------------------------------------------

def test_functional_sentiment_and_explainability(client):
    cases = [
        ("The food was delicious and delivery was very fast!", "Positive"),
        ("The food arrived at 7 PM.", "Neutral"),
        ("वाह! खाना बहुत अच्छा था।", "Positive"),
    ]
    for text, expected in cases:
        res = client.post("/predict", json={"text": text})
        assert res.status_code == 200
        data = res.json()
        assert data["label"] == expected, f"Expected {expected} for '{text}', got {data}"
        assert data["sentiment"] == expected
        assert data["model_version"] == "v2.0.0"
        assert set(data["probabilities"].keys()) == {"Negative", "Neutral", "Positive"}
        assert pytest.approx(sum(data["probabilities"].values()), abs=1e-2) == 1.0
        assert isinstance(data["attributions"], list)

    # Out-of-domain food delivery complaint: either Negative or flagged uncertain with Negative > Positive
    neg_food = client.post("/predict", json={"text": "The delivery was extremely late and the food was cold."})
    assert neg_food.status_code == 200
    ndata = neg_food.json()
    assert ndata["label"] == "Negative" or ndata["low_confidence"] is True
    assert ndata["probabilities"]["Negative"] > ndata["probabilities"]["Positive"]

    # Mixed sentiment should produce valid normalized probs and lower confidence / uncertainty or non-extreme confidence
    mixed = client.post("/predict", json={"text": "I loved the food, but the delivery was terrible."})
    assert mixed.status_code == 200
    mdata = mixed.json()
    assert mdata["label"] in {"Negative", "Neutral", "Positive"}
    assert mdata["confidence"] < 0.90

    # Bengali (unsupported script) should be flagged as OOD & low confidence
    ben = client.post("/predict", json={"text": "খাবারটা খুব ভালো ছিল।"})
    assert ben.status_code == 422 or (
        ben.status_code == 200
        and ben.json()["language"] == "Bengali (Unsupported)"
        and ben.json()["ood_detected"] is True
        and ben.json()["low_confidence"] is True
    )


# ---------------------------------------------------------------------------
# 7. Invalid input & payload validation tests
# ---------------------------------------------------------------------------

def test_backend_predict_validation_errors(client):
    r_noise = client.post("/predict", json={"text": "https://t.co/xyz @user 5:14"})
    assert r_noise.status_code == 422
    assert r_noise.json()["detail"] == "No analyzable words found. Try a longer comment."

    r_long = client.post("/predict", json={"text": "a" * 1001})
    assert r_long.status_code == 422


# ---------------------------------------------------------------------------
# 5. Batch CSV tests
# ---------------------------------------------------------------------------

def test_backend_batch_csv_and_error_handling(client):
    csv_bytes = (
        "text,platform\n"
        "Worked first try legend!,YouTube\n"
        "Terrible update broke everything,Twitter\n"
    ).encode("utf-8")
    r = client.post("/predict-batch", files={"file": ("test.csv", csv_bytes, "text/csv")})
    assert r.status_code == 200
    data = r.json()
    assert data["analyzed_rows"] == 2
    assert data["has_platform"] is True
    assert data["model_version"] == "v2.0.0"
    assert "YouTube" in data["counts_per_platform"]

    # Missing 'text' column -> 400
    bad_csv = b"comment,platform\nhello,YouTube\n"
    r_bad = client.post("/predict-batch", files={"file": ("bad.csv", bad_csv, "text/csv")})
    assert r_bad.status_code == 400

    # Oversized CSV (> MAX_CSV_BYTES) -> 413
    orig_max = backend_main.MAX_CSV_BYTES
    try:
        backend_main.MAX_CSV_BYTES = 20
        r_big = client.post("/predict-batch", files={"file": ("big.csv", csv_bytes, "text/csv")})
        assert r_big.status_code == 413
    finally:
        backend_main.MAX_CSV_BYTES = orig_max


# ---------------------------------------------------------------------------
# 8. Calibration & metrics tests
# ---------------------------------------------------------------------------

def test_calibration_and_metrics_artifacts(client):
    m = client.get("/metrics")
    assert m.status_code == 200
    mdata = m.json()
    assert "accuracy" in mdata and "per_platform" in mdata
    assert "model_comparison" in mdata
    assert mdata["ece"] <= 0.05
    assert (ARTIFACTS_DIR / "calibration_curve.png").is_file()
    cal = json.loads((ARTIFACTS_DIR / "calibration.json").read_text(encoding="utf-8"))
    assert "lstm_temperature" in cal


# ---------------------------------------------------------------------------
# 9. API security & rate limiting tests
# ---------------------------------------------------------------------------

def test_backend_artifact_security_and_rate_limit(client):
    assert client.get("/artifacts/metrics.json").status_code == 200
    assert client.get("/artifacts/sentiment_lstm.keras").status_code == 400
    assert client.get("/artifacts/..%2Ftrain.py").status_code in (400, 404)
    assert client.get("/artifacts/..%5Ctrain.py").status_code in (400, 404)

    orig_limit = backend_main.RATE_LIMIT_PER_MIN
    backend_main._RATE_BUCKETS.clear()
    try:
        backend_main.RATE_LIMIT_PER_MIN = 2
        assert client.post("/predict", json={"text": "great video"}).status_code == 200
        assert client.post("/predict", json={"text": "bad video"}).status_code == 200
        r3 = client.post("/predict", json={"text": "okay video"})
        assert r3.status_code == 429
    finally:
        backend_main.RATE_LIMIT_PER_MIN = orig_limit
        backend_main._RATE_BUCKETS.clear()


# ---------------------------------------------------------------------------
# 10. Performance & /ops/stats telemetry tests
# ---------------------------------------------------------------------------

def test_performance_and_ops_telemetry(client):
    # Warm cache hit / fast path
    t0 = time.perf_counter()
    res = client.post("/predict", json={"text": "The food was delicious and delivery was very fast!"})
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    assert res.status_code == 200
    assert elapsed_ms < 250.0

    ops = client.get("/ops/stats")
    assert ops.status_code == 200
    odata = ops.json()
    assert odata["total_requests"] >= 1
    assert odata["model_version"] == "v2.0.0"


# ---------------------------------------------------------------------------
# 11. Review feedback collection & unverified isolation tests
# ---------------------------------------------------------------------------

def test_feedback_collection_and_unverified_isolation(client, tmp_path, monkeypatch):
    import data_loader

    temp_feedback = tmp_path / "user_feedback.csv"
    monkeypatch.setattr(backend_main, "FEEDBACK_PATH", temp_feedback)

    r_yes = client.post(
        "/feedback",
        json={
            "text": "Great explanation!",
            "predicted_label": "Positive",
            "is_correct": True,
            "confidence": 0.91,
        },
    )
    assert r_yes.status_code == 200
    assert r_yes.json()["verified"] is False
    assert r_yes.json()["corrected_label"] == "Positive"

    r_no = client.post(
        "/feedback",
        json={
            "text": "Not working at all",
            "predicted_label": "Neutral",
            "is_correct": False,
            "corrected_label": "Negative",
        },
    )
    assert r_no.status_code == 200
    assert r_no.json()["verified"] is False
    assert r_no.json()["corrected_label"] == "Negative"

    # Missing corrected_label when is_correct=False -> 422
    r_bad = client.post(
        "/feedback",
        json={
            "text": "Not working",
            "predicted_label": "Neutral",
            "is_correct": False,
        },
    )
    assert r_bad.status_code == 422

    stats = client.get("/feedback/stats").json()
    assert stats["total"] == 2
    assert stats["verified"] == 0
    assert stats["pending_review"] == 2

    # Unverified rows must never be loaded by data_loader.load_verified_feedback()
    df_fb = pd.read_csv(temp_feedback, encoding="utf-8")
    assert len(df_fb) == 2
    assert not df_fb["verified"].any()
    # Point ML_DIR temporarily to tmp_path's parent structure to test isolation
    fb_dir = tmp_path / "data" / "feedback"
    fb_dir.mkdir(parents=True, exist_ok=True)
    df_fb.to_csv(fb_dir / "user_feedback.csv", index=False)
    monkeypatch.setattr(data_loader, "ML_DIR", tmp_path)
    assert data_loader.load_verified_feedback() == []
