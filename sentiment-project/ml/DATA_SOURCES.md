# VibeLens Dataset Sources, Schemas & Licenses

All datasets used to train and evaluate VibeLens are publicly hosted on Hugging Face and downloaded via `ml/download_data.py`. No synthetic or fabricated training samples are added.

| Platform | Hugging Face Dataset ID | Raw Rows | Label Mapping | Language(s) | License / Attribution |
| :--- | :--- | ---: | :--- | :--- | :--- |
| **YouTube** | `aicabzlo/youtube_comments_sentiment_analysis` | 19,319 | `Negative` -> 0, `Neutral` -> 1, `Positive` -> 2 | English | Public HF dataset (`aicabzlo`) |
| **Twitter** | `cardiffnlp/tweet_eval` (`sentiment` config, joined splits) | 20,000 (capped from full corpus) | `negative` -> 0, `neutral` -> 1, `positive` -> 2 | English | TweetEval benchmark (Barbieri et al., EMNLP 2020) |
| **Hinglish-YT** | `shae2977/hinglish-youtube-sentiments-dataset` | 3,181 | `negative` -> 0, `neutral` -> 1, `positive` -> 2 | Hinglish (Romanized Hindi + English) | Public HF dataset (`shae2977`) |
| **Hindi** | `mteb/sentiment_analysis_hindi` (joined splits) | 2,497 | `negative` -> 0, `neutral` -> 1, `positive` -> 2 | Hindi (Devanagari) | MTEB Hindi Sentiment (`mteb`) |

## Data Hygiene & Leakage Prevention (`ml/data_loader.py` & `ml/train.py`)
1. **Unicode NFC normalization & whitespace collapsing** across all raw sources.
2. **Ultra-short / pure-noise filtering**: drops rows `< 2` characters or empty after `clean()`.
3. **Cross-platform exact & normalized deduplication**: removes duplicate texts across all platforms.
4. **Conflicting-label resolution**: detects identical normalized texts (`lower(text)` and `clean(text)`) that carry contradictory labels across rows and **drops** ambiguous conflicting groups rather than silently keeping the first label.
5. **Leakage-free splitting**: `StratifiedShuffleSplit` / `train_test_split` on `platform + label` occurs **after** global deduplication and conflict removal; `TfidfVectorizer` and Keras `Tokenizer` are fit strictly on `train` only.
