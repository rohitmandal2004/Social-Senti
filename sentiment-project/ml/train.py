"""
Train a 3-class Sentiment Analysis LSTM model (TensorFlow/Keras) alongside a
TF-IDF + Logistic Regression baseline on multi-platform social media comments.

Saves all trained models, tokenizers, metrics, plots, cleaning examples,
misclassified samples, and run summary to ml/artifacts/.
"""

import json
import os
from pathlib import Path
import pickle
import random
import sys
from typing import Any, Dict, List

SEED = 42
os.environ["PYTHONHASHSEED"] = str(SEED)
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_recall_fscore_support,
)
from sklearn.model_selection import train_test_split
from sklearn.utils.class_weight import compute_class_weight
import tensorflow as tf
from tensorflow.keras import Sequential
from tensorflow.keras.callbacks import EarlyStopping, ReduceLROnPlateau
from tensorflow.keras.layers import (
    Bidirectional,
    Dense,
    Dropout,
    Embedding,
    LSTM,
    SpatialDropout1D,
)
from tensorflow.keras.optimizers import Adam
from tensorflow.keras.preprocessing.sequence import pad_sequences
from tensorflow.keras.preprocessing.text import Tokenizer
from tensorflow.keras.regularizers import l2

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ML_DIR = Path(__file__).resolve().parent
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from preprocess import clean  # noqa: E402

COMBINED_PATH = ML_DIR / "data" / "combined.csv"
ARTIFACTS_DIR = ML_DIR / "artifacts"

VOCAB_LIMIT = 25000
OOV_TOKEN = "<OOV>"
BATCH_SIZE = 64
MAX_EPOCHS = 20
LABEL_NAMES = ["Negative", "Neutral", "Positive"]
LABEL_MAP = {0: "Negative", 1: "Neutral", 2: "Positive"}

SANITY_SENTENCES = [
    "this is good",
    "this is not good",
    "this is bad",
    "this is not bad",
    "worked first try, you're a legend",
    "what song is playing at the start?",
]


def set_all_seeds(seed: int = SEED) -> None:
    """Fix Python, NumPy, and TensorFlow random seeds for reproducibility."""
    random.seed(seed)
    np.random.seed(seed)
    tf.random.set_seed(seed)


def save_cleaning_examples(df: pd.DataFrame, out_path: Path) -> None:
    """Save 5 random raw/cleaned comment pairs per platform for reporting."""
    samples = []
    for platform, group in df.groupby("platform", sort=True):
        n_take = min(5, len(group))
        picked = group.sample(n=n_take, random_state=SEED)
        for _, row in picked.iterrows():
            samples.append(
                {
                    "platform": row["platform"],
                    "label": int(row["label"]),
                    "sentiment": LABEL_MAP[int(row["label"])],
                    "raw_text": row["text"],
                    "cleaned_text": row["clean"],
                }
            )
    pd.DataFrame(samples).to_csv(out_path, index=False, encoding="utf-8")
    print(f"Saved cleaning examples ({len(samples)} rows) to {out_path}")


def stratified_split_with_fallback(
    df: pd.DataFrame, test_size: float, seed: int = SEED
):
    """
    Stratified split on combined key platform + label.
    Falls back to label-only stratification if any rare user-added stratum has <2 rows.
    """
    strat_key = df["platform"].astype(str) + "__" + df["label"].astype(str)
    if int(strat_key.value_counts().min()) >= 2:
        return train_test_split(
            df, test_size=test_size, stratify=strat_key, random_state=seed
        )
    print(
        "NOTE: A platform+label stratum has fewer than 2 rows; falling back to label stratification."
    )
    return train_test_split(
        df, test_size=test_size, stratify=df["label"], random_state=seed
    )


def plot_confusion_matrix(
    cm: np.ndarray,
    labels: List[str],
    out_path: Path,
    normalized: bool = False,
) -> None:
    """Save a Blues confusion matrix plot (raw counts or row-normalized)."""
    fig, ax = plt.subplots(figsize=(6.4, 5.4))
    im = ax.imshow(cm, interpolation="nearest", cmap="Blues")
    cbar = fig.colorbar(im, ax=ax, fraction=0.046, pad=0.04)
    cbar.ax.set_ylabel("Row Proportion" if normalized else "Count", fontsize=10)

    ax.set(
        xticks=np.arange(len(labels)),
        yticks=np.arange(len(labels)),
        xticklabels=labels,
        yticklabels=labels,
        ylabel="True Sentiment",
        xlabel="Predicted Sentiment",
    )
    ax.set_title(
        "Normalized Confusion Matrix (Row %)"
        if normalized
        else "Confusion Matrix (Test Set Counts)",
        fontsize=12.5,
        fontweight="bold",
    )

    thresh = cm.max() / 2.0 if cm.size else 0.5
    for i in range(cm.shape[0]):
        for j in range(cm.shape[1]):
            val = cm[i, j]
            txt = f"{val * 100.0:.1f}%" if normalized else f"{int(val):,}"
            ax.text(
                j,
                i,
                txt,
                ha="center",
                va="center",
                color="white" if val > thresh else "#0f172a",
                fontsize=11,
                fontweight="bold",
            )

    fig.tight_layout()
    fig.savefig(out_path, dpi=200)
    plt.close(fig)
    print(f"Saved confusion matrix plot to {out_path}")


def plot_training_curves(history_rows: List[Dict[str, Any]], out_path: Path) -> None:
    """Save training vs validation loss and accuracy curves."""
    epochs = [row["epoch"] for row in history_rows]
    tr_loss = [row["loss"] for row in history_rows]
    va_loss = [row["val_loss"] for row in history_rows]
    tr_acc = [row["accuracy"] for row in history_rows]
    va_acc = [row["val_accuracy"] for row in history_rows]

    fig, axes = plt.subplots(1, 2, figsize=(11.5, 4.6))

    axes[0].plot(epochs, tr_loss, marker="o", linewidth=2, label="Train Loss", color="#2563eb")
    axes[0].plot(epochs, va_loss, marker="s", linewidth=2, label="Val Loss", color="#f97316")
    axes[0].set_title("Cross-Entropy Loss", fontsize=12, fontweight="bold")
    axes[0].set_xlabel("Epoch")
    axes[0].set_ylabel("Loss")
    axes[0].set_xticks(epochs)
    axes[0].grid(True, linestyle="--", alpha=0.35)
    axes[0].legend()

    axes[1].plot(epochs, tr_acc, marker="o", linewidth=2, label="Train Accuracy", color="#2563eb")
    axes[1].plot(epochs, va_acc, marker="s", linewidth=2, label="Val Accuracy", color="#10b981")
    axes[1].set_title("Classification Accuracy", fontsize=12, fontweight="bold")
    axes[1].set_xlabel("Epoch")
    axes[1].set_ylabel("Accuracy")
    axes[1].set_xticks(epochs)
    axes[1].grid(True, linestyle="--", alpha=0.35)
    axes[1].legend()

    fig.suptitle("LSTM Training Curves", fontsize=13.5, fontweight="bold")
    fig.tight_layout()
    fig.savefig(out_path, dpi=200)
    plt.close(fig)
    print(f"Saved training curves plot to {out_path}")


def load_pretrained_glove_matrix(
    tokenizer: Tokenizer,
    vocab_limit: int = VOCAB_LIMIT,
    embed_dim: int = 100,
):
    """
    Optionally load pretrained GloVe Twitter vectors if present at
    ml/data/glove.twitter.27B.100d.txt (or GLOVE_PATH env var).
    Returns (embedding_matrix, actual_dim) or (None, 128) when absent.
    """
    env_path = os.environ.get("GLOVE_PATH", "").strip()
    glove_path = (
        Path(env_path)
        if env_path
        else (ML_DIR / "data" / f"glove.twitter.27B.{embed_dim}d.txt")
    )
    if not glove_path.is_file():
        return None, 128

    print(f"Loading pretrained GloVe vectors from {glove_path} ...")
    vectors: Dict[str, np.ndarray] = {}
    with open(glove_path, "r", encoding="utf-8", errors="ignore") as f:
        for line in f:
            parts = line.rstrip().split(" ")
            if len(parts) != embed_dim + 1:
                continue
            word = parts[0]
            try:
                vectors[word] = np.asarray(parts[1:], dtype=np.float32)
            except ValueError:
                continue

    matrix = np.random.normal(scale=0.05, size=(vocab_limit, embed_dim)).astype(
        np.float32
    )
    matrix[0] = 0.0
    hits = 0
    for word, idx in tokenizer.word_index.items():
        if idx >= vocab_limit:
            continue
        vec = vectors.get(word)
        if vec is not None:
            matrix[idx] = vec
            hits += 1

    print(
        f"Initialized GloVe embedding matrix: {hits:,}/{min(vocab_limit, len(tokenizer.word_index)):,} vocab hits."
    )
    return matrix, embed_dim


def build_lstm_model(
    vocab_limit: int = VOCAB_LIMIT,
    embedding_matrix: Any = None,
    embed_dim: int = 128,
) -> Sequential:
    """
    Build the 3-class sentiment LSTM architecture with true padding masking
    (use_cudnn=False) and regularization to prevent single-epoch overfitting:
      Embedding(20000, embed_dim, mask_zero=True)
      -> SpatialDropout1D(0.3)
      -> Bidirectional(LSTM(48, dropout=0.3, recurrent_dropout=0.15, use_cudnn=False))
      -> Dense(64, relu, l2=1e-4) -> Dropout(0.4)
      -> Dense(3, softmax)
    """
    if embedding_matrix is not None:
        emb_layer = Embedding(
            vocab_limit,
            embed_dim,
            weights=[embedding_matrix],
            trainable=True,
            mask_zero=True,
        )
    else:
        emb_layer = Embedding(vocab_limit, embed_dim, mask_zero=True)

    model = Sequential(
        [
            emb_layer,
            SpatialDropout1D(0.3),
            Bidirectional(
                LSTM(48, dropout=0.3, recurrent_dropout=0.15, use_cudnn=False)
            ),
            Dense(64, activation="relu", kernel_regularizer=l2(1e-4)),
            Dropout(0.4),
            Dense(3, activation="softmax"),
        ]
    )
    model.compile(
        optimizer=Adam(learning_rate=1e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def compute_per_class_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> Dict[str, Any]:
    """Return precision, recall, F1, and support for Negative, Neutral, Positive."""
    prec, rec, f1, sup = precision_recall_fscore_support(
        y_true, y_pred, labels=[0, 1, 2], zero_division=0
    )
    out: Dict[str, Any] = {}
    for idx, name in enumerate(LABEL_NAMES):
        out[name] = {
            "precision": round(float(prec[idx]), 4),
            "recall": round(float(rec[idx]), 4),
            "f1": round(float(f1[idx]), 4),
            "support": int(sup[idx]),
        }
    return out


def main() -> None:
    set_all_seeds(SEED)

    if not COMBINED_PATH.exists():
        raise FileNotFoundError(
            f"Combined dataset not found at {COMBINED_PATH}. Run `python ml/data_loader.py` first."
        )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    summary_lines: List[str] = []

    def log(msg: str = "") -> None:
        print(msg)
        summary_lines.append(msg)

    log("=== Phase 1: Multi-Platform Sentiment LSTM Training ===")
    df = pd.read_csv(COMBINED_PATH, encoding="utf-8")
    rows_before_cleaning = len(df)
    raw_platform_counts = df["platform"].value_counts().sort_index().to_dict()

    log(f"Loaded {rows_before_cleaning:,} rows from {COMBINED_PATH}")
    log("Applying shared clean() preprocessing to all comments...")
    df["clean"] = df["text"].astype(str).apply(clean)

    # Drop empty cleaned texts, then drop duplicate cleaned texts
    df = df[df["clean"].str.strip() != ""].copy()
    rows_after_empty = len(df)
    df = df.drop_duplicates(subset=["clean"], keep="first").reset_index(drop=True)
    rows_after_cleaning = len(df)

    log(
        f"Cleaning summary: {rows_before_cleaning:,} before -> "
        f"{rows_after_empty:,} non-empty -> {rows_after_cleaning:,} unique cleaned rows."
    )

    # Save 5 random raw/cleaned pairs per platform
    save_cleaning_examples(df, ARTIFACTS_DIR / "cleaning_examples.csv")

    # Record sources used and platform x label counts after cleaning
    clean_platform_counts = df["platform"].value_counts().sort_index().to_dict()
    sources_used = []
    for platform in sorted(raw_platform_counts.keys()):
        sources_used.append(
            {
                "platform": platform,
                "rows_before_cleaning": int(raw_platform_counts.get(platform, 0)),
                "rows_after_cleaning": int(clean_platform_counts.get(platform, 0)),
            }
        )

    platform_label_counts: Dict[str, Dict[str, int]] = {}
    for platform, group in df.groupby("platform", sort=True):
        vc = group["label"].value_counts().to_dict()
        platform_label_counts[platform] = {
            "Negative": int(vc.get(0, 0)),
            "Neutral": int(vc.get(1, 0)),
            "Positive": int(vc.get(2, 0)),
            "total": int(len(group)),
        }

    # Step 4 & 5: Stratified 80/20 train_full/test, then 90/10 train/val on platform+label
    train_full_df, test_df = stratified_split_with_fallback(df, test_size=0.20, seed=SEED)
    train_df, val_df = stratified_split_with_fallback(train_full_df, test_size=0.10, seed=SEED)

    train_df = train_df.reset_index(drop=True)
    val_df = val_df.reset_index(drop=True)
    test_df = test_df.reset_index(drop=True)

    log(
        f"Dataset splits: train={len(train_df):,}, val={len(val_df):,}, test={len(test_df):,}"
    )

    # Step 6: Fit Keras Tokenizer on TRAIN ONLY
    tokenizer = Tokenizer(num_words=VOCAB_LIMIT, oov_token=OOV_TOKEN)
    tokenizer.fit_on_texts(train_df["clean"].tolist())

    unique_train_words = len(tokenizer.word_index)
    effective_vocab_size = min(VOCAB_LIMIT, unique_train_words + 1)

    with open(ARTIFACTS_DIR / "tokenizer.pkl", "wb") as f:
        pickle.dump(tokenizer, f)
    log(
        f"Fitted Keras Tokenizer on TRAIN only: unique_words={unique_train_words:,}, "
        f"vocab_size={effective_vocab_size:,} (limit={VOCAB_LIMIT:,})."
    )

    # Step 7: MAXLEN = 95th percentile of train token lengths, clipped to 20..100
    train_seqs = tokenizer.texts_to_sequences(train_df["clean"].tolist())
    val_seqs = tokenizer.texts_to_sequences(val_df["clean"].tolist())
    test_seqs = tokenizer.texts_to_sequences(test_df["clean"].tolist())

    train_lengths = [len(seq) for seq in train_seqs]
    p95_len = int(np.percentile(train_lengths, 95))
    maxlen = int(np.clip(p95_len, 20, 100))
    log(f"Train token length 95th percentile = {p95_len} -> MAXLEN = {maxlen} (clipped 20..100)")

    X_train = pad_sequences(train_seqs, maxlen=maxlen, padding="post", truncating="post")
    X_val = pad_sequences(val_seqs, maxlen=maxlen, padding="post", truncating="post")
    X_test = pad_sequences(test_seqs, maxlen=maxlen, padding="post", truncating="post")

    y_train = train_df["label"].to_numpy(dtype=np.int32)
    y_val = val_df["label"].to_numpy(dtype=np.int32)
    y_test = test_df["label"].to_numpy(dtype=np.int32)

    # Step 8: Balanced class weights from train labels
    classes = np.array([0, 1, 2], dtype=np.int32)
    weights = compute_class_weight(class_weight="balanced", classes=classes, y=y_train)
    class_weight_dict = {int(c): float(w) for c, w in zip(classes, weights)}
    log(
        "Balanced train class weights: "
        + ", ".join(f"{LABEL_MAP[k]}({k})={v:.3f}" for k, v in class_weight_dict.items())
    )

    # Step 9 & 10: Build and train LSTM model (uses pretrained GloVe if available)
    glove_matrix, embed_dim = load_pretrained_glove_matrix(
        tokenizer, vocab_limit=VOCAB_LIMIT
    )
    model = build_lstm_model(
        vocab_limit=VOCAB_LIMIT,
        embedding_matrix=glove_matrix,
        embed_dim=embed_dim,
    )
    callbacks = [
        EarlyStopping(
            monitor="val_loss",
            patience=3,
            restore_best_weights=True,
            verbose=1,
        ),
        ReduceLROnPlateau(
            monitor="val_loss",
            factor=0.5,
            patience=1,
            verbose=1,
        ),
    ]

    log("\nTraining TensorFlow LSTM model...")
    history = model.fit(
        X_train,
        y_train,
        validation_data=(X_val, y_val),
        epochs=MAX_EPOCHS,
        batch_size=BATCH_SIZE,
        class_weight=class_weight_dict,
        callbacks=callbacks,
        verbose=2,
    )

    model_path = ARTIFACTS_DIR / "sentiment_lstm.keras"
    model.save(model_path)
    log(f"Saved trained LSTM model to {model_path}")

    # Collect per-epoch history
    hist_dict = history.history
    n_epochs_ran = len(hist_dict.get("loss", []))
    lr_key = "learning_rate" if "learning_rate" in hist_dict else "lr"
    history_rows: List[Dict[str, Any]] = []
    for idx in range(n_epochs_ran):
        row_data: Dict[str, Any] = {
            "epoch": idx + 1,
            "loss": round(float(hist_dict["loss"][idx]), 4),
            "accuracy": round(float(hist_dict["accuracy"][idx]), 4),
            "val_loss": round(float(hist_dict["val_loss"][idx]), 4),
            "val_accuracy": round(float(hist_dict["val_accuracy"][idx]), 4),
        }
        if lr_key in hist_dict:
            row_data["learning_rate"] = float(hist_dict[lr_key][idx])
        history_rows.append(row_data)

    plot_training_curves(history_rows, ARTIFACTS_DIR / "training_curves.png")

    # Evaluate LSTM on test set
    lstm_probs = model.predict(X_test, batch_size=256, verbose=0)
    lstm_preds = np.argmax(lstm_probs, axis=1)
    lstm_conf = np.max(lstm_probs, axis=1)

    lstm_acc = float(accuracy_score(y_test, lstm_preds))
    lstm_macro_f1 = float(f1_score(y_test, lstm_preds, average="macro", zero_division=0))
    lstm_weighted_f1 = float(f1_score(y_test, lstm_preds, average="weighted", zero_division=0))
    lstm_per_class = compute_per_class_metrics(y_test, lstm_preds)

    cm_raw = confusion_matrix(y_test, lstm_preds, labels=[0, 1, 2])
    row_sums = cm_raw.sum(axis=1, keepdims=True)
    cm_norm = np.divide(
        cm_raw.astype(float),
        row_sums,
        out=np.zeros_like(cm_raw, dtype=float),
        where=row_sums != 0,
    )

    plot_confusion_matrix(
        cm_raw, LABEL_NAMES, ARTIFACTS_DIR / "confusion_matrix.png", normalized=False
    )
    plot_confusion_matrix(
        cm_norm, LABEL_NAMES, ARTIFACTS_DIR / "confusion_matrix_normalized.png", normalized=True
    )

    # Step 11: TF-IDF + LogisticRegression baseline on exact same split
    # Use token_pattern=r"[^\s]+" so Devanagari Unicode combining matras stay intact inside tokens
    log("\nTraining TF-IDF (1-2 grams, 40k) + LogisticRegression baseline on same split...")
    tfidf = TfidfVectorizer(
        ngram_range=(1, 2),
        max_features=40000,
        sublinear_tf=True,
        token_pattern=r"[^\s]+",
    )
    X_train_tfidf = tfidf.fit_transform(train_df["clean"].tolist())
    X_test_tfidf = tfidf.transform(test_df["clean"].tolist())

    baseline_clf = LogisticRegression(
        class_weight="balanced", max_iter=1000, random_state=SEED
    )
    baseline_clf.fit(X_train_tfidf, y_train)
    base_preds = baseline_clf.predict(X_test_tfidf)

    baseline_path = ARTIFACTS_DIR / "baseline.pkl"
    with open(baseline_path, "wb") as f:
        pickle.dump({"vectorizer": tfidf, "classifier": baseline_clf}, f)
    log(f"Saved TF-IDF + LogisticRegression baseline to {baseline_path}")

    base_acc = float(accuracy_score(y_test, base_preds))
    base_macro_f1 = float(f1_score(y_test, base_preds, average="macro", zero_division=0))
    base_weighted_f1 = float(f1_score(y_test, base_preds, average="weighted", zero_division=0))
    base_per_class = compute_per_class_metrics(y_test, base_preds)

    # Print classification reports
    lstm_report = classification_report(
        y_test, lstm_preds, labels=[0, 1, 2], target_names=LABEL_NAMES, digits=4, zero_division=0
    )
    base_report = classification_report(
        y_test, base_preds, labels=[0, 1, 2], target_names=LABEL_NAMES, digits=4, zero_division=0
    )

    log("\n=== LSTM Classification Report (Test Set) ===")
    log(lstm_report.rstrip())
    log(
        f"LSTM Overall Accuracy: {lstm_acc:.4f} | Macro F1: {lstm_macro_f1:.4f} | "
        f"Weighted F1: {lstm_weighted_f1:.4f}"
    )

    log("\n=== TF-IDF + Logistic Regression Baseline Report (Test Set) ===")
    log(base_report.rstrip())
    log(
        f"Baseline Overall Accuracy: {base_acc:.4f} | Macro F1: {base_macro_f1:.4f} | "
        f"Weighted F1: {base_weighted_f1:.4f}"
    )

    # Per-platform metrics block
    per_platform: Dict[str, Dict[str, Any]] = {}
    log("\n=== Per-Platform Test Performance ===")
    p_header = (
        f"{'Platform':<14} | {'Test N':>7} | {'LSTM Acc':>9} | {'LSTM Macro F1':>13} | "
        f"{'Base Acc':>9} | {'Base Macro F1':>13}"
    )
    log(p_header)
    log("-" * len(p_header))

    for platform in sorted(test_df["platform"].unique()):
        mask = (test_df["platform"] == platform).to_numpy()
        plat_n = int(mask.sum())
        p_y = y_test[mask]
        p_lstm = lstm_preds[mask]
        p_base = base_preds[mask]

        p_lstm_acc = float(accuracy_score(p_y, p_lstm))
        p_lstm_f1 = float(f1_score(p_y, p_lstm, average="macro", zero_division=0))
        p_base_acc = float(accuracy_score(p_y, p_base))
        p_base_f1 = float(f1_score(p_y, p_base, average="macro", zero_division=0))

        per_platform[platform] = {
            "test_size": plat_n,
            "lstm_accuracy": round(p_lstm_acc, 4),
            "lstm_macro_f1": round(p_lstm_f1, 4),
            "baseline_accuracy": round(p_base_acc, 4),
            "baseline_macro_f1": round(p_base_f1, 4),
        }

        log(
            f"{platform:<14} | {plat_n:>7,d} | {p_lstm_acc:>9.4f} | {p_lstm_f1:>13.4f} | "
            f"{p_base_acc:>9.4f} | {p_base_f1:>13.4f}"
        )

    # Save 40 wrong test predictions to misclassified.csv
    wrong_mask = lstm_preds != y_test
    wrong_df = pd.DataFrame(
        {
            "platform": test_df.loc[wrong_mask, "platform"].values,
            "text": test_df.loc[wrong_mask, "text"].values,
            "true": [LABEL_MAP[int(v)] for v in y_test[wrong_mask]],
            "predicted": [LABEL_MAP[int(v)] for v in lstm_preds[wrong_mask]],
            "confidence": [round(float(c), 4) for c in lstm_conf[wrong_mask]],
        }
    )
    if len(wrong_df) > 40:
        wrong_sample = wrong_df.sample(n=40, random_state=SEED).reset_index(drop=True)
    else:
        wrong_sample = wrong_df.reset_index(drop=True)
    misclassified_path = ARTIFACTS_DIR / "misclassified.csv"
    wrong_sample.to_csv(misclassified_path, index=False, encoding="utf-8")
    log(f"\nSaved {len(wrong_sample)} misclassified test predictions to {misclassified_path}")

    # Sanity check sentences
    log("\n=== Sanity Check Sentences (LSTM) ===")
    sanity_cleaned = [clean(s) for s in SANITY_SENTENCES]
    sanity_seqs = tokenizer.texts_to_sequences(sanity_cleaned)
    sanity_pad = pad_sequences(sanity_seqs, maxlen=maxlen, padding="post", truncating="post")
    sanity_probs = model.predict(sanity_pad, verbose=0)

    sanity_results = []
    for raw_sent, cln_sent, probs in zip(SANITY_SENTENCES, sanity_cleaned, sanity_probs):
        pred_idx = int(np.argmax(probs))
        conf = float(probs[pred_idx])
        pred_label = LABEL_MAP[pred_idx]
        sanity_results.append(
            {
                "text": raw_sent,
                "cleaned_text": cln_sent,
                "predicted": pred_label,
                "confidence": round(conf, 4),
                "probabilities": {
                    "Negative": round(float(probs[0]), 4),
                    "Neutral": round(float(probs[1]), 4),
                    "Positive": round(float(probs[2]), 4),
                },
            }
        )
        log(
            f"  '{raw_sent}'\n"
            f"    -> cleaned='{cln_sent}' | predicted={pred_label} ({conf * 100.0:.1f}%) "
            f"[Neg={probs[0]:.2f}, Neu={probs[1]:.2f}, Pos={probs[2]:.2f}]"
        )

    # Automated quality warnings
    majority_class_rate = float(pd.Series(y_test).value_counts(normalize=True).max())
    warnings_list: List[str] = []

    neutral_f1 = float(lstm_per_class["Neutral"]["f1"])
    if neutral_f1 < 0.20:
        warnings_list.append(
            f"WARNING: Neutral class F1 ({neutral_f1:.4f}) is below 0.20."
        )
    if lstm_acc <= majority_class_rate:
        warnings_list.append(
            f"WARNING: LSTM accuracy ({lstm_acc:.4f}) is <= majority-class rate ({majority_class_rate:.4f})."
        )
    for platform, p_stats in per_platform.items():
        gap = lstm_macro_f1 - float(p_stats["lstm_macro_f1"])
        if gap > 0.15:
            warnings_list.append(
                f"WARNING: Platform '{platform}' LSTM macro F1 ({p_stats['lstm_macro_f1']:.4f}) "
                f"is more than 0.15 below overall macro F1 ({lstm_macro_f1:.4f})."
            )

    log("\n=== Automated Quality Checks ===")
    if warnings_list:
        for w in warnings_list:
            log(w)
    else:
        log(
            f"All quality checks passed (majority-class rate={majority_class_rate:.4f}, "
            f"Neutral F1={neutral_f1:.4f})."
        )

    # Save comprehensive metrics.json
    metrics_payload: Dict[str, Any] = {
        "sources_used": sources_used,
        "rows_before_cleaning": rows_before_cleaning,
        "rows_after_cleaning": rows_after_cleaning,
        "splits": {
            "train": int(len(train_df)),
            "val": int(len(val_df)),
            "test": int(len(test_df)),
        },
        "train_size": int(len(train_df)),
        "val_size": int(len(val_df)),
        "test_size": int(len(test_df)),
        "platform_label_counts": platform_label_counts,
        "maxlen": maxlen,
        "vocab_size": effective_vocab_size,
        "vocab_limit": VOCAB_LIMIT,
        "unique_train_words": unique_train_words,
        "majority_class_rate": round(majority_class_rate, 4),
        "accuracy": round(lstm_acc, 4),
        "macro_f1": round(lstm_macro_f1, 4),
        "weighted_f1": round(lstm_weighted_f1, 4),
        "per_class": lstm_per_class,
        "confusion_matrix": {
            "labels": LABEL_NAMES,
            "raw": cm_raw.tolist(),
            "normalized": [[round(float(v), 4) for v in row] for row in cm_norm],
        },
        "baseline": {
            "model": "TF-IDF (1-2 grams, 30k) + LogisticRegression",
            "accuracy": round(base_acc, 4),
            "macro_f1": round(base_macro_f1, 4),
            "weighted_f1": round(base_weighted_f1, 4),
            "per_class": base_per_class,
        },
        "history": history_rows,
        "per_platform": per_platform,
        "sanity_checks": sanity_results,
        "warnings": warnings_list,
    }

    metrics_path = ARTIFACTS_DIR / "metrics.json"
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics_payload, f, indent=2)
    log(f"\nSaved metrics JSON to {metrics_path}")

    summary_path = ARTIFACTS_DIR / "run_summary.txt"
    summary_path.write_text("\n".join(summary_lines) + "\n", encoding="utf-8")
    print(f"Saved run summary to {summary_path}")


if __name__ == "__main__":
    main()
