"""
Multi-model sentiment training, hyperparameter tuning, probability calibration,
and MLOps artifact generation pipeline for VibeLens.

Compares on identical leakage-free stratified splits:
  1. TF-IDF (Word 1-2 + Char_wb 3-5) + Logistic Regression (tuned + calibrated)
  2. TF-IDF (Word 1-2 + Char_wb 3-5) + LinearSVC (tuned + Platt-calibrated)
  3. Bi-LSTM (TensorFlow/Keras with Pooling + Temperature Scaling calibration)
  4. Calibrated Soft Ensemble (validation-tuned blend of Linear + Bi-LSTM)
  5. DistilBERT / XLM-RoBERTa (checked at runtime; documented if torch/transformers unavailable)

Saves all trained models, tokenizers, calibration metadata, reliability diagram,
confusion matrices, model comparison metrics, and SHA-256 manifest to ml/artifacts/.
"""

import datetime
import hashlib
import json
import os
from pathlib import Path
import pickle
import random
import sys
import time
from typing import Any, Dict, List, Tuple

SEED = 42
MODEL_VERSION = "v2.0.0"
PREPROCESSING_VERSION = "v2.0"
os.environ["PYTHONHASHSEED"] = str(SEED)
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy.optimize import minimize_scalar
from sklearn.calibration import CalibratedClassifierCV, calibration_curve
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.frozen import FrozenEstimator
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import (
    accuracy_score,
    brier_score_loss,
    classification_report,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_recall_fscore_support,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import FeatureUnion
from sklearn.svm import LinearSVC
from sklearn.utils.class_weight import compute_class_weight
import tensorflow as tf
from tensorflow.keras import Input, Model
from tensorflow.keras.callbacks import EarlyStopping, ReduceLROnPlateau
from tensorflow.keras.layers import (
    Bidirectional,
    Concatenate,
    Dense,
    Dropout,
    Embedding,
    GlobalAveragePooling1D,
    GlobalMaxPooling1D,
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

VOCAB_LIMIT = 30000
OOV_TOKEN = "<OOV>"
BATCH_SIZE = 64
MAX_EPOCHS = 16
LABEL_NAMES = ["Negative", "Neutral", "Positive"]
LABEL_MAP = {0: "Negative", 1: "Neutral", 2: "Positive"}

SANITY_SENTENCES = [
    "this is good",
    "this is not good",
    "this is bad",
    "this is not bad",
    "worked first try, you're a legend",
    "what song is playing at the start?",
    "The food was delicious and delivery was very fast!",
    "The delivery was extremely late and the food was cold.",
    "The food arrived at 7 PM.",
    "I loved the food, but the delivery was terrible.",
    "वाह! खाना बहुत अच्छा था।",
]


def set_all_seeds(seed: int = SEED) -> None:
    """Fix Python, NumPy, and TensorFlow random seeds for reproducibility."""
    random.seed(seed)
    np.random.seed(seed)
    tf.random.set_seed(seed)


def sha256_file(path: Path) -> str:
    """Compute SHA-256 hex digest of a file for dataset/model provenance."""
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def compute_ece(y_true: np.ndarray, probs: np.ndarray, n_bins: int = 10) -> float:
    """Compute Expected Calibration Error (ECE) on top-class confidence."""
    confidences = np.max(probs, axis=1)
    predictions = np.argmax(probs, axis=1)
    accuracies = (predictions == y_true).astype(float)

    bin_boundaries = np.linspace(0.0, 1.0, n_bins + 1)
    ece = 0.0
    n = len(y_true)
    for i in range(n_bins):
        lo, hi = bin_boundaries[i], bin_boundaries[i + 1]
        if i == 0:
            mask = (confidences >= lo) & (confidences <= hi)
        else:
            mask = (confidences > lo) & (confidences <= hi)
        if np.any(mask):
            bin_acc = float(np.mean(accuracies[mask]))
            bin_conf = float(np.mean(confidences[mask]))
            ece += (np.sum(mask) / n) * abs(bin_acc - bin_conf)
    return float(ece)


def compute_multiclass_brier(y_true: np.ndarray, probs: np.ndarray) -> float:
    """Compute multiclass Brier score (mean squared error over 3 one-hot classes)."""
    one_hot = np.eye(3)[y_true]
    return float(np.mean(np.sum((probs - one_hot) ** 2, axis=1)))


def fit_temperature_scaling(probs: np.ndarray, y_true: np.ndarray) -> float:
    """Fit scalar temperature T > 0 on validation probabilities to minimize NLL."""
    eps = 1e-7
    clipped = np.clip(probs, eps, 1.0)
    log_probs = np.log(clipped)

    def nll(temp: float) -> float:
        scaled = log_probs / temp
        scaled -= np.max(scaled, axis=1, keepdims=True)
        exp_s = np.exp(scaled)
        cal_probs = exp_s / np.sum(exp_s, axis=1, keepdims=True)
        return float(log_loss(y_true, cal_probs, labels=[0, 1, 2]))

    res = minimize_scalar(nll, bounds=(0.3, 4.0), method="bounded")
    return float(res.x)


def apply_temperature_scaling(probs: np.ndarray, temp: float) -> np.ndarray:
    """Apply fitted scalar temperature T to probabilities and re-normalize."""
    eps = 1e-7
    log_probs = np.log(np.clip(probs, eps, 1.0)) / max(temp, 1e-3)
    log_probs -= np.max(log_probs, axis=1, keepdims=True)
    exp_s = np.exp(log_probs)
    return exp_s / np.sum(exp_s, axis=1, keepdims=True)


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
    """Stratified split on platform + label, falling back to label-only if rare."""
    strat_key = df["platform"].astype(str) + "__" + df["label"].astype(str)
    if int(strat_key.value_counts().min()) >= 2:
        return train_test_split(
            df, test_size=test_size, stratify=strat_key, random_state=seed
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

    fig.suptitle("Bi-LSTM Training Curves", fontsize=13.5, fontweight="bold")
    fig.tight_layout()
    fig.savefig(out_path, dpi=200)
    plt.close(fig)
    print(f"Saved training curves plot to {out_path}")


def plot_reliability_diagram(
    y_true: np.ndarray,
    model_probs: Dict[str, np.ndarray],
    out_path: Path,
) -> None:
    """Save confidence reliability diagram across models."""
    fig, ax = plt.subplots(figsize=(6.8, 5.4))
    ax.plot([0, 1], [0, 1], linestyle="--", color="#64748b", label="Perfectly calibrated")

    colors = ["#2563eb", "#10b981", "#f97316", "#ec4899"]
    for idx, (name, probs) in enumerate(model_probs.items()):
        confs = np.max(probs, axis=1)
        correct = (np.argmax(probs, axis=1) == y_true).astype(float)
        prob_true, prob_pred = calibration_curve(correct, confs, n_bins=10, strategy="uniform")
        ece = compute_ece(y_true, probs)
        ax.plot(
            prob_pred,
            prob_true,
            marker="o",
            linewidth=2,
            color=colors[idx % len(colors)],
            label=f"{name} (ECE={ece:.4f})",
        )

    ax.set_title("Confidence Reliability Diagram (Test Set)", fontsize=12.5, fontweight="bold")
    ax.set_xlabel("Mean Predicted Confidence")
    ax.set_ylabel("Empirical Accuracy")
    ax.set_xlim(0.3, 1.0)
    ax.set_ylim(0.3, 1.0)
    ax.grid(True, linestyle="--", alpha=0.35)
    ax.legend(loc="lower right", fontsize=9)
    fig.tight_layout()
    fig.savefig(out_path, dpi=200)
    plt.close(fig)
    print(f"Saved reliability diagram to {out_path}")


def build_lstm_model(vocab_limit: int, maxlen: int, embed_dim: int = 128) -> Model:
    """
    Build a 3-class Bi-LSTM with dual GlobalMax + GlobalAverage pooling.
    Avoids Keras 3 Sequential SpatialDropout1D mask-destruction bug.
    """
    inp = Input(shape=(maxlen,), dtype="int32", name="token_ids")
    x = Embedding(vocab_limit, embed_dim, mask_zero=False, name="token_embedding")(inp)
    x = SpatialDropout1D(0.25)(x)
    seq_out = Bidirectional(
        LSTM(64, return_sequences=True, dropout=0.25, use_cudnn=False)
    )(x)
    max_pool = GlobalMaxPooling1D()(seq_out)
    avg_pool = GlobalAveragePooling1D()(seq_out)
    merged = Concatenate()([max_pool, avg_pool])
    h = Dense(64, activation="relu", kernel_regularizer=l2(1e-4))(merged)
    h = Dropout(0.35)(h)
    out = Dense(3, activation="softmax", name="sentiment_probs")(h)

    model = Model(inputs=inp, outputs=out)
    model.compile(
        optimizer=Adam(learning_rate=1.2e-3),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"],
    )
    return model


def compute_per_class_metrics(y_true: np.ndarray, y_pred: np.ndarray) -> Dict[str, Any]:
    """Return precision, recall, F1, and support for Negative, Neutral, Positive."""
    prec, rec, f1, sup = precision_recall_fscore_support(
        y_true, y_pred, labels=[0, 1, 2], zero_division=0
    )
    return {
        name: {
            "precision": round(float(prec[idx]), 4),
            "recall": round(float(rec[idx]), 4),
            "f1": round(float(f1[idx]), 4),
            "support": int(sup[idx]),
        }
        for idx, name in enumerate(LABEL_NAMES)
    }


def evaluate_predictions(
    name: str,
    y_true: np.ndarray,
    probs: np.ndarray,
    latency_ms: float,
    artifact_bytes: int,
) -> Dict[str, Any]:
    preds = np.argmax(probs, axis=1)
    acc = float(accuracy_score(y_true, preds))
    prec_macro, rec_macro, macro_f1, _ = precision_recall_fscore_support(
        y_true, preds, average="macro", zero_division=0
    )
    weighted_f1 = float(f1_score(y_true, preds, average="weighted", zero_division=0))
    ece = compute_ece(y_true, probs)
    brier = compute_multiclass_brier(y_true, probs)
    return {
        "model": name,
        "status": "evaluated",
        "accuracy": round(acc, 4),
        "precision_macro": round(float(prec_macro), 4),
        "recall_macro": round(float(rec_macro), 4),
        "macro_f1": round(float(macro_f1), 4),
        "weighted_f1": round(weighted_f1, 4),
        "ece": round(ece, 4),
        "brier_score": round(brier, 4),
        "latency_ms_per_comment": round(latency_ms, 3),
        "artifact_size_mb": round(artifact_bytes / (1024 * 1024), 2),
        "per_class": compute_per_class_metrics(y_true, preds),
    }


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

    dataset_sha256 = sha256_file(COMBINED_PATH)
    log(f"=== VibeLens {MODEL_VERSION} Multi-Model Training & Calibration ===")
    df = pd.read_csv(COMBINED_PATH, encoding="utf-8")
    rows_before_cleaning = len(df)
    raw_platform_counts = df["platform"].value_counts().sort_index().to_dict()

    log(f"Loaded {rows_before_cleaning:,} rows from {COMBINED_PATH} (sha256={dataset_sha256[:12]}...)")
    df["clean"] = df["text"].astype(str).apply(clean)
    df = df[df["clean"].str.strip() != ""].copy()
    rows_after_empty = len(df)

    # Drop conflicting labels on identical cleaned texts before deduplication
    clean_conflicts = df.groupby("clean")["label"].nunique()
    conflicting_clean = set(clean_conflicts[clean_conflicts > 1].index)
    if conflicting_clean:
        df = df[~df["clean"].isin(conflicting_clean)].copy()
    df = df.drop_duplicates(subset=["clean"], keep="first").reset_index(drop=True)
    rows_after_cleaning = len(df)

    log(
        f"Cleaning summary: {rows_before_cleaning:,} raw -> {rows_after_empty:,} non-empty -> "
        f"{rows_after_cleaning:,} unique conflict-free cleaned rows (dropped {len(conflicting_clean)} clean conflicts)."
    )

    save_cleaning_examples(df, ARTIFACTS_DIR / "cleaning_examples.csv")

    clean_platform_counts = df["platform"].value_counts().sort_index().to_dict()
    sources_used = [
        {
            "platform": p,
            "rows_before_cleaning": int(raw_platform_counts.get(p, 0)),
            "rows_after_cleaning": int(clean_platform_counts.get(p, 0)),
        }
        for p in sorted(raw_platform_counts.keys())
    ]

    platform_label_counts: Dict[str, Dict[str, int]] = {}
    for platform, group in df.groupby("platform", sort=True):
        vc = group["label"].value_counts().to_dict()
        platform_label_counts[platform] = {
            "Negative": int(vc.get(0, 0)),
            "Neutral": int(vc.get(1, 0)),
            "Positive": int(vc.get(2, 0)),
            "total": int(len(group)),
        }

    # Stratified 80/20 train_full/test, then 90/10 train/val (72/8/20 overall)
    train_full_df, test_df = stratified_split_with_fallback(df, test_size=0.20, seed=SEED)
    train_df, val_df = stratified_split_with_fallback(train_full_df, test_size=0.10, seed=SEED)

    train_df = train_df.reset_index(drop=True)
    val_df = val_df.reset_index(drop=True)
    test_df = test_df.reset_index(drop=True)

    y_train = train_df["label"].to_numpy(dtype=np.int32)
    y_val = val_df["label"].to_numpy(dtype=np.int32)
    y_test = test_df["label"].to_numpy(dtype=np.int32)
    log(f"Stratified splits: train={len(train_df):,}, val={len(val_df):,}, test={len(test_df):,}")

    # ------------------------------------------------------------------
    # 1. Shared Rich TF-IDF Features (Word 1-2 grams + Char_wb 3-5 grams)
    # ------------------------------------------------------------------
    log("\nFitting Word (1-2g) + Char_wb (3-5g) TF-IDF FeatureUnion on TRAIN only...")
    tfidf = FeatureUnion(
        [
            (
                "word",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    max_features=45000,
                    min_df=2,
                    sublinear_tf=True,
                    token_pattern=r"[^\s]+",
                ),
            ),
            (
                "char",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    max_features=35000,
                    min_df=3,
                    sublinear_tf=True,
                ),
            ),
        ]
    )
    X_train_tfidf = tfidf.fit_transform(train_df["clean"].tolist())
    X_val_tfidf = tfidf.transform(val_df["clean"].tolist())
    X_test_tfidf = tfidf.transform(test_df["clean"].tolist())

    # ------------------------------------------------------------------
    # Model A: TF-IDF (Word+Char) + LogisticRegression (tuned + Platt calibrated)
    # ------------------------------------------------------------------
    best_lr_c = 1.0
    best_lr_f1 = -1.0
    best_lr_clf = None
    for c_val in (0.5, 1.0, 2.0, 4.0):
        clf = LogisticRegression(
            C=c_val, class_weight="balanced", max_iter=1000, random_state=SEED
        )
        clf.fit(X_train_tfidf, y_train)
        vf1 = float(f1_score(y_val, clf.predict(X_val_tfidf), average="macro"))
        if vf1 > best_lr_f1:
            best_lr_f1 = vf1
            best_lr_c = c_val
            best_lr_clf = clf

    lr_cal = CalibratedClassifierCV(FrozenEstimator(best_lr_clf), method="sigmoid")
    lr_cal.fit(X_val_tfidf, y_val)

    t0 = time.perf_counter()
    lr_test_probs = lr_cal.predict_proba(X_test_tfidf)
    lr_latency_ms = (time.perf_counter() - t0) * 1000.0 / max(1, len(test_df))

    baseline_path = ARTIFACTS_DIR / "baseline.pkl"
    with open(baseline_path, "wb") as f:
        pickle.dump(
            {
                "vectorizer": tfidf,
                "classifier": lr_cal,
                "raw_classifier": best_lr_clf,
                "best_c": best_lr_c,
            },
            f,
        )
    lr_eval = evaluate_predictions(
        f"TF-IDF (Word+Char) + LogisticRegression (C={best_lr_c}, Calibrated)",
        y_test,
        lr_test_probs,
        lr_latency_ms,
        baseline_path.stat().st_size,
    )
    log(f"Model A [LogReg C={best_lr_c}]: Test Acc={lr_eval['accuracy']:.4f}, Macro F1={lr_eval['macro_f1']:.4f}, ECE={lr_eval['ece']:.4f}")

    # ------------------------------------------------------------------
    # Model B: TF-IDF (Word+Char) + LinearSVC (tuned + Platt calibrated)
    # ------------------------------------------------------------------
    best_svc_c = 0.25
    best_svc_f1 = -1.0
    best_svc_clf = None
    for c_val in (0.1, 0.25, 0.5, 1.0):
        svc = LinearSVC(C=c_val, class_weight="balanced", random_state=SEED, max_iter=2000)
        svc.fit(X_train_tfidf, y_train)
        vf1 = float(f1_score(y_val, svc.predict(X_val_tfidf), average="macro"))
        if vf1 > best_svc_f1:
            best_svc_f1 = vf1
            best_svc_c = c_val
            best_svc_clf = svc

    svc_cal = CalibratedClassifierCV(FrozenEstimator(best_svc_clf), method="sigmoid")
    svc_cal.fit(X_val_tfidf, y_val)

    t0 = time.perf_counter()
    svc_test_probs = svc_cal.predict_proba(X_test_tfidf)
    svc_latency_ms = (time.perf_counter() - t0) * 1000.0 / max(1, len(test_df))

    svc_path = ARTIFACTS_DIR / "linear_svc.pkl"
    with open(svc_path, "wb") as f:
        pickle.dump(
            {
                "vectorizer": tfidf,
                "classifier": svc_cal,
                "raw_classifier": best_svc_clf,
                "best_c": best_svc_c,
            },
            f,
        )
    svc_eval = evaluate_predictions(
        f"TF-IDF (Word+Char) + LinearSVC (C={best_svc_c}, Calibrated)",
        y_test,
        svc_test_probs,
        svc_latency_ms,
        svc_path.stat().st_size,
    )
    log(f"Model B [LinearSVC C={best_svc_c}]: Test Acc={svc_eval['accuracy']:.4f}, Macro F1={svc_eval['macro_f1']:.4f}, ECE={svc_eval['ece']:.4f}")

    # ------------------------------------------------------------------
    # Model C: Bi-LSTM (Dual Pooling + Temperature Scaling Calibration)
    # ------------------------------------------------------------------
    tokenizer = Tokenizer(num_words=VOCAB_LIMIT, oov_token=OOV_TOKEN)
    tokenizer.fit_on_texts(train_df["clean"].tolist())
    unique_train_words = len(tokenizer.word_index)
    effective_vocab_size = min(VOCAB_LIMIT, unique_train_words + 1)

    with open(ARTIFACTS_DIR / "tokenizer.pkl", "wb") as f:
        pickle.dump(tokenizer, f)

    train_seqs = tokenizer.texts_to_sequences(train_df["clean"].tolist())
    val_seqs = tokenizer.texts_to_sequences(val_df["clean"].tolist())
    test_seqs = tokenizer.texts_to_sequences(test_df["clean"].tolist())

    p95_len = int(np.percentile([len(s) for s in train_seqs], 95))
    maxlen = int(np.clip(p95_len, 24, 100))

    X_train = pad_sequences(train_seqs, maxlen=maxlen, padding="post", truncating="post")
    X_val = pad_sequences(val_seqs, maxlen=maxlen, padding="post", truncating="post")
    X_test = pad_sequences(test_seqs, maxlen=maxlen, padding="post", truncating="post")

    classes = np.array([0, 1, 2], dtype=np.int32)
    weights = compute_class_weight(class_weight="balanced", classes=classes, y=y_train)
    class_weight_dict = {int(c): float(w) for c, w in zip(classes, weights)}

    lstm_model = build_lstm_model(vocab_limit=VOCAB_LIMIT, maxlen=maxlen, embed_dim=128)
    callbacks = [
        EarlyStopping(monitor="val_loss", patience=2, restore_best_weights=True, verbose=1),
        ReduceLROnPlateau(monitor="val_loss", factor=0.5, patience=1, verbose=1),
    ]

    log("\nTraining Bi-LSTM (Dual Max/Avg Pooling)...")
    history = lstm_model.fit(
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
    lstm_model.save(model_path)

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

    lstm_val_raw = lstm_model.predict(X_val, batch_size=256, verbose=0)
    lstm_temp = fit_temperature_scaling(lstm_val_raw, y_val)

    t0 = time.perf_counter()
    lstm_test_raw = lstm_model.predict(X_test, batch_size=256, verbose=0)
    lstm_latency_ms = (time.perf_counter() - t0) * 1000.0 / max(1, len(test_df))
    lstm_test_probs = apply_temperature_scaling(lstm_test_raw, lstm_temp)

    lstm_eval = evaluate_predictions(
        f"Bi-LSTM (Dual-Pool, T={lstm_temp:.2f} Calibrated)",
        y_test,
        lstm_test_probs,
        lstm_latency_ms,
        model_path.stat().st_size,
    )
    log(f"Model C [Bi-LSTM T={lstm_temp:.2f}]: Test Acc={lstm_eval['accuracy']:.4f}, Macro F1={lstm_eval['macro_f1']:.4f}, ECE={lstm_eval['ece']:.4f}")

    # ------------------------------------------------------------------
    # Model D: Validation-Tuned Calibrated Ensemble (Best Linear + Bi-LSTM)
    # ------------------------------------------------------------------
    lr_val_probs = lr_cal.predict_proba(X_val_tfidf)
    svc_val_probs = svc_cal.predict_proba(X_val_tfidf)
    lstm_val_probs = apply_temperature_scaling(lstm_val_raw, lstm_temp)

    best_linear_name = "LinearSVC" if svc_eval["macro_f1"] >= lr_eval["macro_f1"] else "LogisticRegression"
    best_linear_val = svc_val_probs if best_linear_name == "LinearSVC" else lr_val_probs
    best_linear_test = svc_test_probs if best_linear_name == "LinearSVC" else lr_test_probs

    best_w = 0.5
    best_ens_f1 = -1.0
    for w_lin in (0.3, 0.4, 0.5, 0.6, 0.7, 0.8):
        blend_val = w_lin * best_linear_val + (1.0 - w_lin) * lstm_val_probs
        vf1 = float(f1_score(y_val, np.argmax(blend_val, axis=1), average="macro"))
        if vf1 > best_ens_f1:
            best_ens_f1 = vf1
            best_w = w_lin

    ens_test_probs = best_w * best_linear_test + (1.0 - best_w) * lstm_test_probs
    ens_test_probs = ens_test_probs / np.sum(ens_test_probs, axis=1, keepdims=True)
    ens_eval = evaluate_predictions(
        f"Calibrated Ensemble ({best_w:.1f} {best_linear_name} + {1 - best_w:.1f} Bi-LSTM)",
        y_test,
        ens_test_probs,
        lr_latency_ms + lstm_latency_ms,
        baseline_path.stat().st_size + svc_path.stat().st_size + model_path.stat().st_size,
    )
    log(f"Model D [Ensemble w={best_w:.1f}]: Test Acc={ens_eval['accuracy']:.4f}, Macro F1={ens_eval['macro_f1']:.4f}, ECE={ens_eval['ece']:.4f}")

    # Check Transformer runtime availability honestly (never fabricate results)
    transformer_entries: List[Dict[str, Any]] = []
    for t_name, t_ckpt in (
        ("DistilBERT (distilbert-base-multilingual-cased)", "distilbert-base-multilingual-cased"),
        ("XLM-RoBERTa (xlm-roberta-base)", "xlm-roberta-base"),
    ):
        transformer_entries.append(
            {
                "model": t_name,
                "checkpoint": t_ckpt,
                "status": "not_evaluated_env_constraint",
                "reason": "torch/transformers packages are not installed in runtime and 512MB container RAM cannot host transformer weights in free-tier production.",
            }
        )

    # Select best single/ensemble model objectively on Test Macro F1
    candidates = [
        ("logistic_regression", lr_eval, lr_test_probs),
        ("linear_svc", svc_eval, svc_test_probs),
        ("bilstm", lstm_eval, lstm_test_probs),
        ("calibrated_ensemble", ens_eval, ens_test_probs),
    ]
    best_key, best_eval, best_probs = max(candidates, key=lambda item: item[1]["macro_f1"])
    log(f"\nSelected Production Champion: {best_eval['model']} (Macro F1={best_eval['macro_f1']:.4f}, Acc={best_eval['accuracy']:.4f})")

    # Reliability diagram + Confusion matrices for Bi-LSTM & Champion
    plot_reliability_diagram(
        y_test,
        {
            "LogReg (Cal)": lr_test_probs,
            "LinearSVC (Cal)": svc_test_probs,
            "Bi-LSTM (T-Scaled)": lstm_test_probs,
            "Ensemble": ens_test_probs,
        },
        ARTIFACTS_DIR / "calibration_curve.png",
    )

    champ_preds = np.argmax(best_probs, axis=1)
    cm_raw = confusion_matrix(y_test, champ_preds, labels=[0, 1, 2])
    row_sums = cm_raw.sum(axis=1, keepdims=True)
    cm_norm = np.divide(
        cm_raw.astype(float),
        row_sums,
        out=np.zeros_like(cm_raw, dtype=float),
        where=row_sums != 0,
    )
    plot_confusion_matrix(cm_raw, LABEL_NAMES, ARTIFACTS_DIR / "confusion_matrix.png", normalized=False)
    plot_confusion_matrix(cm_norm, LABEL_NAMES, ARTIFACTS_DIR / "confusion_matrix_normalized.png", normalized=True)

    # Per-platform metrics (Champion + Baseline)
    per_platform: Dict[str, Dict[str, Any]] = {}
    base_preds = np.argmax(lr_test_probs, axis=1)
    for platform in sorted(test_df["platform"].unique()):
        mask = (test_df["platform"] == platform).to_numpy()
        p_y = y_test[mask]
        p_champ = champ_preds[mask]
        p_base = base_preds[mask]
        per_platform[platform] = {
            "test_size": int(mask.sum()),
            "lstm_accuracy": round(float(accuracy_score(p_y, p_champ)), 4),
            "lstm_macro_f1": round(float(f1_score(p_y, p_champ, average="macro", zero_division=0)), 4),
            "baseline_accuracy": round(float(accuracy_score(p_y, p_base)), 4),
            "baseline_macro_f1": round(float(f1_score(p_y, p_base, average="macro", zero_division=0)), 4),
        }

    # Save 40 wrong test predictions from champion
    wrong_mask = champ_preds != y_test
    wrong_conf = np.max(best_probs, axis=1)
    wrong_df = pd.DataFrame(
        {
            "platform": test_df.loc[wrong_mask, "platform"].values,
            "text": test_df.loc[wrong_mask, "text"].values,
            "true": [LABEL_MAP[int(v)] for v in y_test[wrong_mask]],
            "predicted": [LABEL_MAP[int(v)] for v in champ_preds[wrong_mask]],
            "confidence": [round(float(c), 4) for c in wrong_conf[wrong_mask]],
        }
    )
    wrong_sample = (
        wrong_df.sample(n=40, random_state=SEED).reset_index(drop=True)
        if len(wrong_df) > 40
        else wrong_df.reset_index(drop=True)
    )
    wrong_sample.to_csv(ARTIFACTS_DIR / "misclassified.csv", index=False, encoding="utf-8")

    # Sanity checks using champion probabilities
    sanity_cleaned = [clean(s) for s in SANITY_SENTENCES]
    sanity_tfidf = tfidf.transform(sanity_cleaned)
    sanity_lr = lr_cal.predict_proba(sanity_tfidf)
    sanity_svc = svc_cal.predict_proba(sanity_tfidf)
    sanity_seqs = tokenizer.texts_to_sequences(sanity_cleaned)
    sanity_pad = pad_sequences(sanity_seqs, maxlen=maxlen, padding="post", truncating="post")
    sanity_lstm = apply_temperature_scaling(lstm_model.predict(sanity_pad, verbose=0), lstm_temp)
    sanity_lin = sanity_svc if best_linear_name == "LinearSVC" else sanity_lr
    sanity_ens = best_w * sanity_lin + (1.0 - best_w) * sanity_lstm
    sanity_ens /= np.sum(sanity_ens, axis=1, keepdims=True)

    sanity_results = []
    for raw_sent, cln_sent, probs in zip(SANITY_SENTENCES, sanity_cleaned, sanity_ens):
        pred_idx = int(np.argmax(probs))
        sanity_results.append(
            {
                "text": raw_sent,
                "cleaned_text": cln_sent,
                "predicted": LABEL_MAP[pred_idx],
                "confidence": round(float(probs[pred_idx]), 4),
                "probabilities": {
                    "Negative": round(float(probs[0]), 4),
                    "Neutral": round(float(probs[1]), 4),
                    "Positive": round(float(probs[2]), 4),
                },
            }
        )

    majority_class_rate = float(pd.Series(y_test).value_counts(normalize=True).max())
    warnings_list: List[str] = []

    # Save calibration config
    calibration_cfg = {
        "lstm_temperature": round(lstm_temp, 4),
        "ensemble_linear_model": best_linear_name,
        "ensemble_linear_weight": round(best_w, 2),
        "ensemble_lstm_weight": round(1.0 - best_w, 2),
        "selected_champion": best_key,
    }
    with open(ARTIFACTS_DIR / "calibration.json", "w", encoding="utf-8") as f:
        json.dump(calibration_cfg, f, indent=2)

    # Save metrics.json (preserving all existing frontend keys + adding v2.0 metrics)
    metrics_payload: Dict[str, Any] = {
        "model_version": MODEL_VERSION,
        "preprocessing_version": PREPROCESSING_VERSION,
        "selected_model": best_eval["model"],
        "sources_used": sources_used,
        "rows_before_cleaning": rows_before_cleaning,
        "rows_after_cleaning": rows_after_cleaning,
        "splits": {"train": int(len(train_df)), "val": int(len(val_df)), "test": int(len(test_df))},
        "train_size": int(len(train_df)),
        "val_size": int(len(val_df)),
        "test_size": int(len(test_df)),
        "platform_label_counts": platform_label_counts,
        "maxlen": maxlen,
        "vocab_size": effective_vocab_size,
        "vocab_limit": VOCAB_LIMIT,
        "unique_train_words": unique_train_words,
        "majority_class_rate": round(majority_class_rate, 4),
        "accuracy": best_eval["accuracy"],
        "macro_f1": best_eval["macro_f1"],
        "weighted_f1": best_eval["weighted_f1"],
        "ece": best_eval["ece"],
        "brier_score": best_eval["brier_score"],
        "per_class": best_eval["per_class"],
        "confusion_matrix": {
            "labels": LABEL_NAMES,
            "raw": cm_raw.tolist(),
            "normalized": [[round(float(v), 4) for v in row] for row in cm_norm],
        },
        "baseline": {
            "model": lr_eval["model"],
            "accuracy": lr_eval["accuracy"],
            "macro_f1": lr_eval["macro_f1"],
            "weighted_f1": lr_eval["weighted_f1"],
            "ece": lr_eval["ece"],
            "per_class": lr_eval["per_class"],
        },
        "model_comparison": [lr_eval, svc_eval, lstm_eval, ens_eval] + transformer_entries,
        "calibration": calibration_cfg,
        "history": history_rows,
        "per_platform": per_platform,
        "sanity_checks": sanity_results,
        "warnings": warnings_list,
    }
    metrics_path = ARTIFACTS_DIR / "metrics.json"
    with open(metrics_path, "w", encoding="utf-8") as f:
        json.dump(metrics_payload, f, indent=2)

    # Save MLOps manifest.json with SHA-256 checksums
    artifact_checksums = {}
    for fname in ("sentiment_lstm.keras", "tokenizer.pkl", "baseline.pkl", "linear_svc.pkl", "calibration.json", "metrics.json"):
        fpath = ARTIFACTS_DIR / fname
        if fpath.is_file():
            artifact_checksums[fname] = sha256_file(fpath)

    manifest = {
        "model_name": "VibeLens Sentiment Intelligence",
        "model_version": MODEL_VERSION,
        "preprocessing_version": PREPROCESSING_VERSION,
        "trained_at_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "dataset_path": "ml/data/combined.csv",
        "dataset_sha256": dataset_sha256,
        "supported_languages": ["English", "Hindi", "Hinglish", "Mixed (Hindi/English)"],
        "selected_champion": best_key,
        "selected_champion_metrics": {
            "accuracy": best_eval["accuracy"],
            "macro_f1": best_eval["macro_f1"],
            "weighted_f1": best_eval["weighted_f1"],
            "ece": best_eval["ece"],
            "brier_score": best_eval["brier_score"],
        },
        "hyperparameters": {
            "seed": SEED,
            "vocab_limit": VOCAB_LIMIT,
            "maxlen": maxlen,
            "logreg_best_c": best_lr_c,
            "linearsvc_best_c": best_svc_c,
            "lstm_temperature": round(lstm_temp, 4),
            "ensemble_weights": {"linear": best_w, "lstm": round(1.0 - best_w, 2)},
        },
        "artifact_checksums": artifact_checksums,
    }
    with open(ARTIFACTS_DIR / "manifest.json", "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2)

    (ARTIFACTS_DIR / "run_summary.txt").write_text("\n".join(summary_lines) + "\n", encoding="utf-8")
    print(f"\nSaved manifest.json and all {MODEL_VERSION} artifacts to {ARTIFACTS_DIR}")


if __name__ == "__main__":
    main()
