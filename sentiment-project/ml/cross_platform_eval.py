"""
Leave-one-platform-out cross-platform generalization evaluation using the fast
TF-IDF (1-2 grams, max_features=30000) + Logistic Regression baseline.

For each platform with at least 500 cleaned rows:
  - Train on all OTHER eligible platforms
  - Evaluate on the held-out platform
Saves ml/artifacts/cross_platform.json and prints a summary table.
"""

import json
from pathlib import Path
import sys
from typing import Any, Dict, List
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ML_DIR = Path(__file__).resolve().parent
if str(ML_DIR) not in sys.path:
    sys.path.insert(0, str(ML_DIR))

from preprocess import clean  # noqa: E402

COMBINED_PATH = ML_DIR / "data" / "combined.csv"
ARTIFACTS_DIR = ML_DIR / "artifacts"
MIN_PLATFORM_ROWS = 500
SEED = 42
LABEL_NAMES = ["Negative", "Neutral", "Positive"]


def main() -> None:
    if not COMBINED_PATH.exists():
        raise FileNotFoundError(
            f"Combined dataset not found at {COMBINED_PATH}. Run `python ml/data_loader.py` first."
        )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    df = pd.read_csv(COMBINED_PATH, encoding="utf-8")
    print(f"Loaded {len(df):,} rows from {COMBINED_PATH}")

    df["clean"] = df["text"].astype(str).apply(clean)
    df = df[df["clean"].str.strip() != ""].copy()
    df = df.drop_duplicates(subset=["clean"], keep="first").reset_index(drop=True)

    platform_counts = df["platform"].value_counts().sort_index().to_dict()
    eligible_platforms: List[str] = []
    skipped_platforms: List[Dict[str, Any]] = []

    for platform, count in platform_counts.items():
        if count < MIN_PLATFORM_ROWS:
            print(
                f"Skipping platform '{platform}' ({count} rows < {MIN_PLATFORM_ROWS} minimum)."
            )
            skipped_platforms.append({"platform": platform, "rows": int(count)})
        else:
            eligible_platforms.append(platform)

    results: List[Dict[str, Any]] = []
    if len(eligible_platforms) < 2:
        print(
            "Need at least 2 platforms with >= 500 rows for leave-one-platform-out evaluation."
        )
    else:
        df_elig = df[df["platform"].isin(eligible_platforms)].reset_index(drop=True)
        print(
            f"\nRunning Leave-One-Platform-Out evaluation across: {eligible_platforms} ..."
        )

        for held_out in eligible_platforms:
            train_part = df_elig[df_elig["platform"] != held_out]
            test_part = df_elig[df_elig["platform"] == held_out]
            train_platforms = sorted(train_part["platform"].unique().tolist())

            vec = TfidfVectorizer(
                ngram_range=(1, 2),
                max_features=40000,
                sublinear_tf=True,
                token_pattern=r"[^\s]+",
            )
            X_train = vec.fit_transform(train_part["clean"].tolist())
            X_test = vec.transform(test_part["clean"].tolist())

            y_train = train_part["label"].to_numpy()
            y_test = test_part["label"].to_numpy()

            clf = LogisticRegression(
                class_weight="balanced", max_iter=1000, random_state=SEED
            )
            clf.fit(X_train, y_train)
            preds = clf.predict(X_test)

            acc = float(accuracy_score(y_test, preds))
            macro_f1 = float(f1_score(y_test, preds, average="macro", zero_division=0))
            weighted_f1 = float(
                f1_score(y_test, preds, average="weighted", zero_division=0)
            )
            per_class_f1_arr = f1_score(
                y_test, preds, labels=[0, 1, 2], average=None, zero_division=0
            )

            results.append(
                {
                    "held_out_platform": held_out,
                    "train_platforms": train_platforms,
                    "train_size": int(len(train_part)),
                    "test_size": int(len(test_part)),
                    "accuracy": round(acc, 4),
                    "macro_f1": round(macro_f1, 4),
                    "weighted_f1": round(weighted_f1, 4),
                    "per_class_f1": {
                        LABEL_NAMES[i]: round(float(per_class_f1_arr[i]), 4)
                        for i in range(3)
                    },
                }
            )

        print("\n=== Leave-One-Platform-Out Transfer Results (TF-IDF + LogReg) ===")
        header = (
            f"{'Held-Out Test':<14} | {'Trained On':<24} | {'Train N':>8} | "
            f"{'Test N':>8} | {'Accuracy':>9} | {'Macro F1':>9}"
        )
        print(header)
        print("-" * len(header))
        for row in results:
            trained_str = ", ".join(row["train_platforms"])
            print(
                f"{row['held_out_platform']:<14} | {trained_str:<24} | "
                f"{row['train_size']:>8,d} | {row['test_size']:>8,d} | "
                f"{row['accuracy']:>9.4f} | {row['macro_f1']:>9.4f}"
            )

    payload = {
        "model": "TF-IDF (1-2 grams, 30k) + LogisticRegression",
        "min_rows_threshold": MIN_PLATFORM_ROWS,
        "eligible_platforms": eligible_platforms,
        "skipped_platforms": skipped_platforms,
        "results": results,
    }
    out_path = ARTIFACTS_DIR / "cross_platform.json"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump(payload, f, indent=2)
    print(f"\nSaved cross-platform evaluation results to {out_path}")


if __name__ == "__main__":
    main()
