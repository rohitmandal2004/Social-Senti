"""
Regression test suite for the shared NLP preprocessing pipeline and FastAPI backend.

Run from sentiment-project/:
    pytest tests/test_pipeline.py -v
"""

from pathlib import Path
import sys
from fastapi.testclient import TestClient
import pytest

PROJECT_ROOT = Path(__file__).resolve().parent.parent
ML_DIR = PROJECT_ROOT / "ml"
BACKEND_DIR = PROJECT_ROOT / "backend"

for p in (str(ML_DIR), str(BACKEND_DIR)):
    if p not in sys.path:
        sys.path.insert(0, p)

from preprocess import clean  # noqa: E402
import main as backend_main  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(backend_main.app) as c:
        yield c


# ---------------------------------------------------------------------------
# 1. Shared NLP clean() tests
# ---------------------------------------------------------------------------

def test_clean_negation_bigrams_and_contractions():
    assert clean("this is not good") == "not_good"
    assert clean("I can't stand this") == "not_stand"
    assert clean("this is not bad") == "not_bad"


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


def test_clean_supports_hindi_and_hinglish():
    hi = clean("बैटरी लाइफ बहुत बढ़िया है।")
    assert "बैटरी" in hi and "बढ़िया" in hi
    assert "है" not in hi  # filler auxiliary removed
    assert "।" not in hi  # danda stripped

    hi_neg = clean("क्वालिटी अच्छी नहीं है")
    assert "अच्छी" in hi_neg and "नहीं" in hi_neg

    hg = clean("Bhai video bahut mast hai aur kuch kaam nahi karta 😡")
    assert "mast" in hg and "nahi_karta" in hg and "enraged_face" in hg


# ---------------------------------------------------------------------------
# 2. FastAPI backend endpoint tests
# ---------------------------------------------------------------------------

def test_backend_health_predict_and_baseline(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["service"] == "social-sentiment-lstm"
    assert body["status"] == "ok"
    assert body["model_loaded"] is True

    p = client.post("/predict", json={"text": "this is not good"})
    assert p.status_code == 200
    pdata = p.json()
    assert pdata["label"] in {"Negative", "Neutral", "Positive"}
    assert pdata["cleaned_text"] == "not_good"
    assert set(pdata["probabilities"].keys()) == {"Negative", "Neutral", "Positive"}
    assert pdata["baseline"] is not None
    assert pdata["baseline"]["label"] == "Negative"

    # Hindi & Hinglish live inference checks
    p_hi = client.post("/predict", json={"text": "बैटरी लाइफ बहुत बढ़िया है"})
    assert p_hi.status_code == 200
    assert p_hi.json()["label"] == "Positive"

    p_hg = client.post("/predict", json={"text": "Ye update bilkul bekar hai, kaam nahi kar raha"})
    assert p_hg.status_code == 200
    assert p_hg.json()["label"] in {"Negative", "Neutral", "Positive"}


def test_backend_predict_validation_errors(client):
    # Unanalyzable noise-only input -> 422 exact detail
    r_noise = client.post("/predict", json={"text": "https://t.co/xyz @user 5:14"})
    assert r_noise.status_code == 422
    assert r_noise.json()["detail"] == "No analyzable words found. Try a longer comment."

    # Over 1000 chars -> 422
    r_long = client.post("/predict", json={"text": "a" * 1001})
    assert r_long.status_code == 422


def test_backend_batch_csv_and_error_handling(client):
    csv_bytes = (
        "text,platform\n"
        "Worked first try legend!,YouTube\n"
        "Terrible update broke everything,Twitter\n"
    ).encode("utf-8")
    r = client.post(
        "/predict-batch",
        files={"file": ("test.csv", csv_bytes, "text/csv")},
    )
    assert r.status_code == 200
    data = r.json()
    assert data["analyzed_rows"] == 2
    assert data["has_platform"] is True
    assert "YouTube" in data["counts_per_platform"]

    # Missing 'text' column -> 400
    bad_csv = b"comment,platform\nhello,YouTube\n"
    r_bad = client.post(
        "/predict-batch",
        files={"file": ("bad.csv", bad_csv, "text/csv")},
    )
    assert r_bad.status_code == 400


def test_backend_metrics_misclassified_and_artifact_security(client):
    m = client.get("/metrics")
    assert m.status_code == 200
    assert "accuracy" in m.json() and "per_platform" in m.json()

    mis = client.get("/misclassified")
    assert mis.status_code == 200
    assert mis.json()["count"] == 40

    # Allowed artifact extension
    ok_art = client.get("/artifacts/metrics.json")
    assert ok_art.status_code == 200

    # Disallowed artifact extension (.keras) -> 400
    blocked = client.get("/artifacts/sentiment_lstm.keras")
    assert blocked.status_code == 400

    # Path traversal attempt -> 400 or 404 (never 200)
    trav = client.get("/artifacts/..%2Ftrain.py")
    assert trav.status_code in (400, 404)

    trav_bs = client.get("/artifacts/..%5Ctrain.py")
    assert trav_bs.status_code in (400, 404)
