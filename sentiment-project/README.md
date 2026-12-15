# Sentiment Analysis (Social Media Analytics)

A complete, end-to-end **3-class social media sentiment analysis system** (`Negative`, `Neutral`, `Positive`) built with **NLTK**, **TensorFlow / Keras (LSTM)**, **scikit-learn**, **FastAPI**, and **React + Vite + Tailwind CSS + Recharts**.

Both offline model training and live API inference import the exact same `clean()` preprocessing pipeline from `ml/preprocess.py` to guarantee zero training-serving skew.

---

## Folder Structure

```text
sentiment-project/
  ml/
    download_data.py        # Downloads real Hugging Face datasets into ml/data/raw/
    data_loader.py          # Multi-source loader, deduplication & 20k stratified cap
    audit_data.py           # Dataset composition plots, length stats, quality warnings
    preprocess.py           # Shared NLTK + emoji clean() used by training AND backend
    train.py                # TensorFlow LSTM + TF-IDF baseline training & diagnostics
    cross_platform_eval.py  # Leave-one-platform-out cross-platform transfer evaluation
    data/
      raw/                  # Downloaded standardized CSVs (youtube.csv, twitter.csv)
      extra/                # Optional user-supplied CSVs (Facebook, Instagram, Reddit...)
      combined.csv          # Unified multi-platform dataset (text, label, platform)
    artifacts/              # Saved .keras model, tokenizer.pkl, metrics.json, PNG plots, CSVs
  backend/
    main.py                 # FastAPI service loading model & artifacts once at startup
    requirements.txt        # Pinned Python package versions
  frontend/                 # React + Vite + Tailwind CSS + React Router + Recharts UI
  README.md
```

---

## Exact Commands to Run (In Order)

All project files live inside the `sentiment-project/` folder, so `cd sentiment-project` first.

### 1. Create Virtual Environment & Install Python Dependencies
```powershell
cd sentiment-project
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r backend/requirements.txt
```
*(On macOS/Linux, use `python3.11 -m venv .venv && source .venv/bin/activate`.)*

### 2. Download Multi-Platform Datasets
```powershell
python ml/download_data.py
```
Downloads YouTube (`aicabzlo/youtube_comments_sentiment_analysis`) and Twitter (`cardiffnlp/tweet_eval`, `sentiment` config), verifies Twitter's `ClassLabel` feature mapping (`{0: 'negative', 1: 'neutral', 2: 'positive'}`), and writes `ml/data/raw/youtube.csv` and `ml/data/raw/twitter.csv`.

### 3. (Optional) Add Extra Platform CSVs
Place any real CSV files (for example `facebook.csv`, `instagram.csv`, or `reddit.csv`) into `ml/data/extra/`.
- `data_loader.py` auto-detects text columns (`text`, `comment`, `CommentText`, `review`) and label columns (`label`, `sentiment`, `Sentiment`) with string values `negative`, `neutral`, `positive`.
- If `ml/data/extra/` is empty, the pipeline prints `"No extra Facebook/Instagram data found. Training on YouTube + Twitter only."` and never invents synthetic data.

### 4. Build Combined Stratified Dataset
```powershell
python ml/data_loader.py
```
Drops empty and duplicate texts across all sources, caps each platform at `MAX_PER_SOURCE = 20000` (stratified by label, `random_state=42`), saves `ml/data/combined.csv`, and prints `platform x label` counts and percentages.

### 5. Audit Dataset & Generate Distribution Plots
```powershell
python ml/audit_data.py
```
Saves `ml/artifacts/dataset_composition.png` and `ml/artifacts/class_distribution.png`, prints word-length stats and 5 random samples per platform per class, and checks for class imbalance (`< 10%`) or small platforms (`< 500` rows).

### 6. Train TensorFlow LSTM & TF-IDF Baseline
```powershell
python ml/train.py
```
Applies `clean()`, drops empty/duplicate cleaned rows, runs stratified `80/20` train/test and `90/10` train/val splits on `platform + label`, fits the Keras `Tokenizer` on **train only**, trains the class-weighted TensorFlow LSTM and TF-IDF + Logistic Regression baseline, runs sanity-check sentences, and saves `sentiment_lstm.keras`, `tokenizer.pkl`, `metrics.json`, `confusion_matrix.png`, `confusion_matrix_normalized.png`, `training_curves.png`, `cleaning_examples.csv`, `misclassified.csv`, and `run_summary.txt` into `ml/artifacts/`.

### 7. Run Cross-Platform Transfer Evaluation (Optional, Fast)
```powershell
python ml/cross_platform_eval.py
```
Runs leave-one-platform-out transfer using the TF-IDF + Logistic Regression baseline and saves `ml/artifacts/cross_platform.json`.

### 8. Start Backend & Frontend (One Command or Separate Terminals)

**Option A — One-command launcher (Windows PowerShell):**
```powershell
cd sentiment-project
.\start.ps1
```
Starts the FastAPI backend on `http://127.0.0.1:8005` and the React + Vite frontend on `http://localhost:5173`.

**Option B — Separate terminals:**
```powershell
cd sentiment-project
.\.venv\Scripts\Activate.ps1
uvicorn backend.main:app --host 127.0.0.1 --port 8005
```
API docs are available at `http://127.0.0.1:8005/docs` and health status at `http://127.0.0.1:8005/health` (port `8005` avoids conflicts with other local services on port `8000`).

### 9. Start the React + Vite Frontend (Manual)
Open a second terminal inside `sentiment-project/frontend/`:
```powershell
cd sentiment-project/frontend
npm install
# Optional: set custom backend URL via .env (defaults to http://127.0.0.1:8005)
# Copy-Item .env.example .env
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Requirement Traceability Table

| Project Requirement | Exact File | Exact Function / Object |
| :--- | :--- | :--- |
| **NLP Preprocessing Pipeline** | `ml/preprocess.py` | `clean(text: str) -> str` (shared by training and FastAPI backend) |
| **NLTK Integration** | `ml/preprocess.py` | `ensure_nltk_resources()`, `TweetTokenizer()`, `stopwords.words("english")`, `WordNetLemmatizer()` |
| **Stop Word Removal (Negation-Preserving)** | `ml/preprocess.py` | `_STOP_WORDS = set(stopwords.words("english")) - KEEP_STOPWORDS` inside `clean()` |
| **Tokenization (NLTK + Keras Sequence)** | `ml/preprocess.py` & `ml/train.py` | `_TOKENIZER.tokenize(s)` (`TweetTokenizer`) and `Tokenizer(num_words=20000, oov_token="<OOV>")` in `train.py::main()` |
| **LSTM in TensorFlow** | `ml/train.py` | `build_lstm_model()` (`Embedding(20000, 128, mask_zero=True) -> SpatialDropout1D(0.3) -> Bidirectional(LSTM(48, dropout=0.3, recurrent_dropout=0.15, use_cudnn=False)) -> Dense(64, relu, l2=1e-4) -> Dropout(0.4) -> Dense(3, softmax)`) |
| **3-Class Sentiment Output** | `ml/train.py` & `backend/main.py` | `Dense(3, activation="softmax")` mapping `0=Negative`, `1=Neutral`, `2=Positive`; served by `predict_single()` and `predict_batch()` |
| **Plotted Confusion Matrix** | `ml/train.py` | `plot_confusion_matrix()` -> saves `ml/artifacts/confusion_matrix.png` and `ml/artifacts/confusion_matrix_normalized.png` |
| **Trained Text-Classifier Model** | `ml/artifacts/sentiment_lstm.keras` | Produced by `ml/train.py::main()` and loaded once at startup in `backend/main.py::load_startup_artifacts()` |

---

## Datasets Included in This Build

**Included platforms & languages:** **YouTube** (English), **Twitter** (English), **Hinglish-YT** (Romanized Hindi + English), and **Hindi** (Devanagari).
`ml/data/extra/` was empty during this training run, so **this model does NOT include or claim Facebook, Instagram, or Reddit training data**. (To add extra platforms, drop real CSV files into `ml/data/extra/` and re-run `data_loader.py` and `train.py`.)

| Platform | Hugging Face Source | Raw Downloaded Rows | Combined Rows (Capped at 20k) | Unique Cleaned Rows | Who Labeled It |
| :--- | :--- | ---: | ---: | ---: | :--- |
| **Twitter** | `cardiffnlp/tweet_eval` (`sentiment`, joined `train` + `validation` + `test`) | 59,899 | 20,000 | 19,970 | Crowdsourced human annotators from SemEval-2017 Task 4A (Rosenthal et al., 2017; standardized in TweetEval by Barbieri et al., 2020) |
| **YouTube** | `aicabzlo/youtube_comments_sentiment_analysis` (`train` + `test`) | 19,319 | 19,319 | 19,265 | Public 3-class annotated YouTube comments sentiment dataset curated on Hugging Face (`Negative` / `Neutral` / `Positive`) |
| **Hinglish-YT** | `shae2977/hinglish-youtube-sentiments-dataset` | 3,190 | 3,181 | 3,175 | Public 3-class annotated Hinglish YouTube comments dataset (`Negative` / `Neutral` / `Positive`) |
| **Hindi** | `mteb/sentiment_analysis_hindi` (`train` + `test`) | 2,497 | 2,497 | 2,480 | Public 3-class Devanagari Hindi sentiment benchmark (`neg` / `neu` / `pos`, mapped via `ClassLabel` features) |
| **Total** | **4 real public sources** | **84,905** | **44,997** | **44,890** | — |

### Cleaned Class Distribution by Platform (`44,890` Unique Cleaned Rows)

| Platform | Negative (`0`) | Neutral (`1`) | Positive (`2`) | Total |
| :--- | ---: | ---: | ---: | ---: |
| **Hindi** | 349 (14.1%) | 994 (40.1%) | 1,137 (45.8%) | **2,480** |
| **Hinglish-YT** | 1,419 (44.7%) | 767 (24.2%) | 989 (31.1%) | **3,175** |
| **Twitter** | 3,796 (19.0%) | 9,155 (45.8%) | 7,019 (35.2%) | **19,970** |
| **YouTube** | 6,718 (34.9%) | 6,104 (31.7%) | 6,443 (33.4%) | **19,265** |
| **Overall** | **12,282 (27.4%)** | **17,020 (37.9%)** | **15,588 (34.7%)** | **44,890** |

- **Splits** (stratified on `platform + label`, `random_state=42`): `train = 32,320`, `val = 3,592`, `test = 8,978`
- **Tokenizer & Sequence Length**: `vocab_size = 25,000` (from `40,213` unique training tokens), `MAXLEN = 26` (95th percentile of training token lengths)

---

## Experimental Results (from `ml/artifacts/metrics.json`)

### Overall Held-Out Test Performance (`N = 8,978`, Majority-Class Rate = `37.91%`)

| Model | Accuracy | Macro F1 | Weighted F1 | Negative F1 | Neutral F1 | Positive F1 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| **TensorFlow Bidirectional LSTM** (`25k` vocab, `MAXLEN=26`) | **62.75%** | **0.6258** | **0.6277** | 0.5933 | 0.6095 | 0.6748 |
| **TF-IDF (1–2 grams, 40k) + Logistic Regression** | **63.50%** | **0.6351** | **0.6355** | 0.6190 | 0.6109 | 0.6754 |

### LSTM Per-Class Test Breakdown

| Class | Precision | Recall | F1-Score | Support |
| :--- | ---: | ---: | ---: | ---: |
| **Negative (`0`)** | 0.5974 | 0.5892 | 0.5933 | 2,456 |
| **Neutral (`1`)** | 0.6016 | 0.6175 | 0.6095 | 3,404 |
| **Positive (`2`)** | 0.6809 | 0.6687 | 0.6748 | 3,118 |

### Per-Platform Held-Out Test Performance

| Platform | Test Size | LSTM Accuracy | LSTM Macro F1 | Baseline Accuracy | Baseline Macro F1 |
| :--- | ---: | ---: | ---: | ---: | ---: |
| **Hindi** | 496 | **70.56%** | **0.6301** | 66.53% | 0.6198 |
| **Hinglish-YT** | 634 | 64.04% | 0.6085 | 66.56% | 0.6330 |
| **Twitter** | 3,994 | 62.14% | 0.5968 | 62.67% | 0.6063 |
| **YouTube** | 3,854 | 62.17% | 0.6196 | 63.47% | 0.6304 |

### Cross-Platform Zero-Shot Transfer (`ml/artifacts/cross_platform.json`)

Leave-one-platform-out evaluation using TF-IDF + Logistic Regression demonstrates why multi-platform & multilingual training outperforms single-platform training:

| Held-Out Test Platform | Trained Strictly On | Train Rows | Test Rows | Zero-Shot Accuracy | Zero-Shot Macro F1 |
| :--- | :--- | ---: | ---: | ---: | ---: |
| **Hindi** | Hinglish-YT, Twitter, YouTube | 42,410 | 2,480 | 38.95% | 0.1886 |
| **Hinglish-YT** | Hindi, Twitter, YouTube | 41,715 | 3,175 | 44.66% | 0.4518 |
| **Twitter** | Hindi, Hinglish-YT, YouTube | 24,920 | 19,970 | 51.37% | 0.4844 |
| **YouTube** | Hindi, Hinglish-YT, Twitter | 25,625 | 19,265 | 57.00% | 0.5685 |

### Real Preprocessing Examples (`ml/artifacts/cleaning_examples.csv`)

| Platform | Sentiment | Raw Comment | Cleaned Output (`clean()`) |
| :--- | :--- | :--- | :--- |
| **Twitter** | Positive | `@user Thanks brother. Honestly speaking saw you 1st time with Kamran Shahid and felt that IK has made so many IK’s like u. Keep gng` | `thanks brother honestly speaking saw st time kamran shahid felt ik made many ik u like u keep gng` |
| **YouTube** | Positive | `Your language very easy to learn I am pass the python.your video very support sir tks🙂` | `language easy learn pas python video support sir tks slightly_smiling_face` |
| **YouTube** | Negative | `Everything worked fine except one thing which is I can't find the folders... Need some help` | `everything worked fine except one thing not find folder need help` |
| **YouTube** | Negative | `I have never bought an Apple product and probably never will and WHY? ...` | `never bought apple product probably never apple sue try part supply chain ...` |

---

## Known Limitations

1. **Label definitions differ across sources:** Human annotators on SemEval Twitter (`TweetEval`) and YouTube apply slightly different thresholds between mild emotion and `Neutral`.
2. **Neutral is the hardest boundary class:** Questions, timestamps, news headlines, and mixed positive-plus-negative reviews overlap lexically with both `Positive` and `Negative`.
3. **Sarcasm and irony are not handled:** Comments that use positive surface words sarcastically (e.g., *"Oh fantastic, another crash right before my deadline"*) lack world/thread context and are frequently misclassified as `Positive`.
4. **English only:** NLTK English stop words and WordNet lemmatization assume English text; non-English comments map largely to `<OOV>` or empty strings.
5. **Platform slang changes over time:** Social media idioms, abbreviations, and memes drift quickly, requiring periodic retraining on fresh data.
6. **Small platforms give unreliable per-platform scores:** Any extra CSV with fewer than `500` rows produces high-variance held-out metrics (`audit_data.py` flags these explicitly and `cross_platform_eval.py` skips them).
7. **Fixed 20,000-word vocabulary:** Word-level Keras tokenization maps out-of-vocabulary words, typos, and rare compounds to `<OOV>`, unlike subword Transformer models.

---

## Deployment Notes

- **Recommended setup:** Run locally (`uvicorn` + `npm run dev`) for demos, grading, and interactive batch analysis.
- **Memory footprint warning:** Loading `tensorflow-cpu` (`~350–450 MB` resident memory) alongside `sentiment_lstm.keras`, pandas, and NLTK corpora often exceeds **512 MB RAM** limits on free cloud tiers (such as Render Free or Fly.io 256/512 MB instances), which can trigger `OOMKilled` crashes during startup or batch inference. Use at least **1 GB – 2 GB RAM** if deploying to a cloud container.
