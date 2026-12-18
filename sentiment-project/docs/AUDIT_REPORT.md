# VibeLens — Technical Audit Report & Prioritized Implementation Plan

## Phase 1: Technical Audit Findings

### CRITICAL
1. **Hardcoded Heuristic Post-Prediction Probability Overrides (`backend/main.py:245-322`)**
   - `_calibrate_probs()` multiplies model probabilities by arbitrary constants (`1.45`, `0.65`, `1.25`, `1.50`, `1.30`) based on hand-crafted token lists (`_NEG_BIGRAMS`, `_POS_EMOJIS`, `_SARCASM_SURFACE_POS`, etc.).
   - **Impact**: Live API predictions diverge from `metrics.json`, cannot be calibrated via ECE/reliability diagrams, and violate principled ML inference.
2. **Broken Keras 3 Padding Masking in Bi-LSTM (`ml/train.py:280-302`)**
   - Pytest output directly confirmed: `UserWarning: Layer 'bidirectional' (of type Bidirectional) was passed an input with a mask attached to it. However, this layer does not support masking and will therefore destroy the mask information.`
   - `SpatialDropout1D(0.3)` + `Bidirectional(LSTM(..., use_cudnn=False))` in Keras 3 / TF 2.22 drops the mask, causing the Bi-LSTM to attend over `<PAD>` zeros on short social comments (`maxlen=27`), degrading accuracy to `62.75%` (worse than the `63.50%` TF-IDF baseline).
3. **Production Runtime Silently Drops Primary Model (`Dockerfile`, `backend/requirements-lite.txt`, `backend/main.py:88-128`)**
   - `Dockerfile` installs `backend/requirements-lite.txt` (which excludes `tensorflow-cpu`), so production runs in `"tfidf-calibrated"` fallback mode while `/health` still reports `"service": "social-sentiment-lstm"` and `/metrics` still displays Bi-LSTM metrics.

### HIGH
4. **Data Quality & Label Conflicts (`ml/data/combined.csv`, `ml/train.py:349-355`)**
   - `combined.csv` (44,997 rows) contains `17` rows that become empty after `clean()`, `90` duplicate cleaned texts, and `9` conflicting labels for identical cleaned texts.
   - `drop_duplicates(subset=["clean"], keep="first")` silently keeps the first arbitrary label when conflicting labels exist instead of resolving/dropping ambiguous contradictions.
   - Severe platform imbalance: `Twitter` (20,000) and `YouTube` (19,319) dominate `Hinglish-YT` (3,181) and `Hindi` (2,497; only 351 Negative = 14.2%).
5. **No Probability Calibration or Uncertainty Evaluation**
   - Neither Bi-LSTM nor TF-IDF + LogisticRegression is calibrated via Temperature Scaling, Platt Scaling, or Isotonic Regression on the validation set. No Expected Calibration Error (ECE) or Brier score is computed or logged.
6. **Suboptimal Feature Representation & Hyperparameters (`ml/train.py`)**
   - `TfidfVectorizer` only uses word 1–2 grams (`token_pattern=r"[^\s]+"`) without character n-grams (`char_wb`), which are essential for noisy social media typos, Hinglish spelling variants (`nahi`/`nhi`/`nahii`, `bahut`/`bht`), and Devanagari subwords.
   - `metrics.json` line 720 inaccurately labels the baseline `"TF-IDF (1-2 grams, 30k)"` when `max_features=40000` was used.
7. **Backend Reliability, Security & Concurrency Gaps (`backend/main.py`)**
   - `await file.read()` reads the entire upload into memory with **no byte-size limit** (DoS/OOM risk).
   - No API rate limiting (`429 Too Many Requests`), no separate `/ready` readiness probe vs `/health` liveness probe, no structured request/inference logging, and `predict_single` / `predict_batch` run CPU-bound inference directly on the event loop / without inference latency tracking or drift monitoring.
   - `CORS_ORIGINS` defaults to `"*"`.
8. **Missing Transformer Runtime (`torch` / `transformers` not in `.venv`)**
   - Environment inspection confirmed installed packages are `tensorflow`, `sklearn`, `nltk`, `emoji`, `fastapi`, `uvicorn`, `pandas`, `numpy`, `scipy`. `torch` and `transformers` are absent, and free-tier container RAM (512 MB on Render) cannot host `DistilBERT` / `XLM-RoBERTa` in production.

### MEDIUM
9. **Preprocessing Loses Sentiment-Bearing Signals (`ml/preprocess.py`)**
   - `WordNetLemmatizer()` defaults to noun POS (`"n"`), failing to lemmatize verbs/adjectives (`"loved"`, `"broken"`, `"worse"`).
   - Exclamation marks (`!`), rating numbers (`10/10`, `0/10`, `5/5`), and Hinglish/Hindi sentiment particles are stripped or over-filtered (`"kya"`, `"koi"`, `"karo"`).
   - Negation binding only binds 1 immediate token (`"not very good"` -> `"not_very good"`), leaving `"good"` un-negated.
10. **No Model Versioning, Checksums, or Rollback Metadata**
    - Artifacts in `ml/artifacts/` have no manifest with `model_version`, `dataset_version`, SHA-256 checksums, hyperparameters, or rollback pointer.
11. **Limited Explainability**
    - No token-level attribution / feature importance returned by `/predict`, nor model-level comparison across TF-IDF LogReg, LinearSVC, and Bi-LSTM.

### LOW
12. **Minor Config & Test Coverage Gaps**
    - `DropletPageTransition` previously had `"/"` instead of `"/analyze"` (fixed).
    - `tests/test_pipeline.py` has 9 tests but lacks dataset integrity, calibration/ECE, OOD/mixed-sentiment, rate-limiting, CSV byte-limit, and latency tests.

---

## Prioritized Implementation Plan
1. **Phase 2A–B (Dataset Audit & Preprocessing Upgrade)**:
   - Update `ml/data_loader.py` to remove exact/normalized duplicates, detect & drop contradictory label conflicts, document dataset sources/licenses in `ml/DATA_SOURCES.md`, and compute dataset SHA-256 / version hash.
   - Upgrade `ml/preprocess.py` (preserve `!`, rating patterns, POS-aware lemmatization, negation scope up to 3 tokens / clause boundary, richer slang/abbreviation expansion, and lightweight language detection).
2. **Phase 2C–E & Phase 3 (Model Experimentation, Calibration & Evaluation)**:
   - Create `ml/train.py` multi-model benchmark & calibration pipeline comparing on identical stratified splits:
     1. `TF-IDF (Word + Char_wb) + LogisticRegression` (hyperparameter-tuned + Platt/Isotonic calibrated)
     2. `TF-IDF (Word + Char_wb) + LinearSVC` (calibrated via `CalibratedClassifierCV`)
     3. `Bi-LSTM` (fixed Keras 3 masking via explicit `Masking` / unmasked `Embedding` + `GlobalMaxPooling1D`/`GlobalAveragePooling1D` + `SpatialDropout1D` or `BiGRU/BiLSTM` without mask destruction, tuned dropout/LR/vocab/maxlen + Temperature Scaling calibration)
   - Document why `DistilBERT` / `XLM-RoBERTa` could not be trained/served in this environment (`torch`/`transformers` absent and 512 MB production RAM constraint) without fabricating metrics.
   - Select the best-performing calibrated model based on real held-out Test Macro F1, Accuracy, ECE, and latency; save reliability diagram (`calibration_curve.png`), confusion matrices, cross-platform eval, and `ml/artifacts/manifest.json` (version, checksums, rollback support).
3. **Phase 4–6 (Explainability, FastAPI Hardening & MLOps)**:
   - Remove hardcoded `_calibrate_probs()` overrides in `backend/main.py`; replace with real calibrated model inference + configurable uncertainty / OOD / mixed-sentiment detection + token-level attribution (`coef * tfidf` / gradient saliency).
   - Add `/ready` readiness endpoint, byte-size upload limit (2 MB), rate limiting, structured JSON logging, prediction latency & drift stats (`/ops/stats`), and additive Phase 3/4 response fields preserving 100% backward compatibility.
4. **Phase 7–10 (Tests, Frontend, Docker & Docs)**:
   - Expand `tests/test_pipeline.py` to cover all 10 test categories.
   - Update frontend (`AnalyzePage.jsx`, `PerformancePage.jsx`, `BatchPage.jsx`) to surface `language`, `model_version`, token attributions ("Why this result?"), calibration/ECE metrics, and uncertain/OOD states.
   - Verify `Dockerfile`, `render.yaml`, `pytest`, and `npm run build`, and update `DEPLOYMENT.md` & `README.md`.
