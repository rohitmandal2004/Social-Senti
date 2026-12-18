"""
Multi-source social media sentiment data loader.

Loads downloaded datasets from ml/data/raw/ and any user-supplied CSV files from
ml/data/extra/ (Facebook, Instagram, Reddit, etc.), normalizes schemas and
labels, removes empty and duplicate texts across all platforms, caps each
platform at MAX_PER_SOURCE rows using stratified sampling, and saves
ml/data/combined.csv.
"""

from pathlib import Path
import re
import sys
from typing import List, Optional, Tuple
import unicodedata
import pandas as pd
from sklearn.model_selection import train_test_split

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

MAX_PER_SOURCE = 20000
RANDOM_STATE = 42

ML_DIR = Path(__file__).resolve().parent
RAW_DIR = ML_DIR / "data" / "raw"
EXTRA_DIR = ML_DIR / "data" / "extra"
COMBINED_PATH = ML_DIR / "data" / "combined.csv"

LABEL_NAMES = {0: "Negative", 1: "Neutral", 2: "Positive"}
TEXT_CANDIDATES = ["text", "comment", "CommentText", "review"]
LABEL_CANDIDATES = ["label", "sentiment", "Sentiment"]
TEXT_LABEL_MAP = {
    "negative": 0,
    "neutral": 1,
    "positive": 2,
}


def _detect_column(columns: List[str], candidates: List[str]) -> Optional[str]:
    """Detect a column name matching candidates (exact first, then case-insensitive)."""
    for candidate in candidates:
        if candidate in columns:
            return candidate
    lower_lookup = {col.lower().strip(): col for col in columns}
    for candidate in candidates:
        match = lower_lookup.get(candidate.lower())
        if match is not None:
            return match
    return None


def _check_sidecar_numeric_doc(csv_path: Path) -> Optional[str]:
    """
    Check if a companion documentation file (.txt, .md, .json) next to an extra CSV
    explicitly documents a numeric label scheme ('0/1/2' or '-1/0/1').
    Returns 'zero_one_two', 'minus_one_zero_one', or None.
    """
    for ext in (".txt", ".md", ".json"):
        doc_path = csv_path.with_suffix(ext)
        if doc_path.exists():
            content = doc_path.read_text(encoding="utf-8", errors="ignore").lower()
            if re.search(r"-1\s*=\s*negative", content) and re.search(
                r"1\s*=\s*positive", content
            ):
                return "minus_one_zero_one"
            if re.search(r"0\s*=\s*negative", content) and re.search(
                r"2\s*=\s*positive", content
            ):
                return "zero_one_two"
    return None


def _normalize_extra_labels(
    series: pd.Series, csv_path: Path
) -> Tuple[Optional[pd.Series], Optional[str]]:
    """
    Normalize labels from a user-supplied CSV in data/extra/.
    Accepts string labels negative/neutral/positive (case-insensitive, stripped).
    Only accepts -1/0/1 or 0/1/2 if companion documentation explicitly confirms the
    mapping; otherwise asks the user in console output and refuses to guess.
    """
    cleaned = series.dropna().astype(str).str.strip().str.lower()
    # Normalize float-formatted integers like '0.0' -> '0', '-1.0' -> '-1'
    cleaned = cleaned.str.replace(r"^(-?\d+)\.0+$", r"\1", regex=True)
    unique_vals = set(cleaned.unique())

    if not unique_vals:
        return None, f"Skipping '{csv_path.name}': label column contains no non-empty values."

    if unique_vals.issubset(set(TEXT_LABEL_MAP.keys())):
        full_norm = (
            series.astype(str)
            .str.strip()
            .str.lower()
            .map(TEXT_LABEL_MAP)
        )
        return full_norm, None

    doc_scheme = _check_sidecar_numeric_doc(csv_path)
    if unique_vals.issubset({"-1", "0", "1"}):
        if doc_scheme == "minus_one_zero_one":
            num_map = {"-1": 0, "0": 1, "1": 2}
            full_norm = (
                series.astype(str)
                .str.strip()
                .str.replace(r"^(-?\d+)\.0+$", r"\1", regex=True)
                .map(num_map)
            )
            return full_norm, None
        return (
            None,
            f"ACTION REQUIRED for '{csv_path.name}': Found numeric labels {sorted(unique_vals)}, "
            "which could be -1=negative, 0=neutral, 1=positive OR binary 0/1 labels. "
            f"Please either convert labels in '{csv_path.name}' to 'negative'/'neutral'/'positive', "
            f"or create '{csv_path.with_suffix('.txt').name}' containing "
            "'-1=negative, 0=neutral, 1=positive' to confirm the documentation.",
        )

    if unique_vals.issubset({"0", "1", "2"}):
        if doc_scheme == "zero_one_two":
            num_map = {"0": 0, "1": 1, "2": 2}
            full_norm = (
                series.astype(str)
                .str.strip()
                .str.replace(r"^(-?\d+)\.0+$", r"\1", regex=True)
                .map(num_map)
            )
            return full_norm, None
        return (
            None,
            f"ACTION REQUIRED for '{csv_path.name}': Found numeric labels {sorted(unique_vals)}, "
            "whose order varies across datasets (e.g. 0=negative vs 0=neutral). "
            f"Please either convert labels in '{csv_path.name}' to 'negative'/'neutral'/'positive', "
            f"or create '{csv_path.with_suffix('.txt').name}' containing "
            "'0=negative, 1=neutral, 2=positive' to confirm the documentation.",
        )

    unknown = sorted(unique_vals - set(TEXT_LABEL_MAP.keys()))
    return (
        None,
        f"Skipping '{csv_path.name}': Unknown label values found: {unknown}. "
        "Expected 'negative', 'neutral', 'positive'.",
    )


def load_raw_sources() -> List[pd.DataFrame]:
    """Load standardized CSVs produced by download_data.py in ml/data/raw/."""
    frames: List[pd.DataFrame] = []
    if not RAW_DIR.exists():
        return frames

    for csv_path in sorted(RAW_DIR.glob("*.csv")):
        try:
            df = pd.read_csv(csv_path, encoding="utf-8")
        except UnicodeDecodeError:
            df = pd.read_csv(csv_path, encoding="latin-1")

        required = {"text", "label", "platform"}
        if not required.issubset(set(df.columns)):
            print(
                f"Skipping raw file '{csv_path.name}': missing required columns {required - set(df.columns)}"
            )
            continue

        sub = df[["text", "label", "platform"]].copy()
        sub = sub.dropna(subset=["text", "label", "platform"])
        sub["label"] = pd.to_numeric(sub["label"], errors="coerce")
        sub = sub[sub["label"].isin([0, 1, 2])].copy()
        sub["label"] = sub["label"].astype(int)
        print(f"Loaded raw source '{csv_path.name}': {len(sub):,} rows")
        frames.append(sub)

    return frames


def load_verified_feedback() -> List[pd.DataFrame]:
    """
    Load ONLY human-verified rows from ml/data/feedback/user_feedback.csv.
    Unverified user submissions (verified != True) are strictly excluded.
    """
    feedback_path = ML_DIR / "data" / "feedback" / "user_feedback.csv"
    if not feedback_path.is_file():
        return []

    df = pd.read_csv(feedback_path, encoding="utf-8")
    if df.empty or "verified" not in df.columns or "corrected_label" not in df.columns:
        return []

    verified_mask = df["verified"].astype(str).str.strip().str.lower().isin({"true", "1"})
    verified_df = df[verified_mask].copy()
    skipped = len(df) - len(verified_df)
    if skipped > 0:
        print(f"Skipping {skipped:,} unverified user feedback rows (verified=False).")
    if verified_df.empty:
        return []

    mapped = verified_df["corrected_label"].astype(str).str.strip().str.lower().map(TEXT_LABEL_MAP)
    out = pd.DataFrame(
        {
            "text": verified_df["text"],
            "label": mapped,
            "platform": "UserFeedback",
        }
    ).dropna(subset=["text", "label"])
    out["label"] = out["label"].astype(int)
    print(f"Loaded {len(out):,} human-verified feedback rows.")
    return [out] if not out.empty else []


def load_extra_sources() -> List[pd.DataFrame]:
    """Load user-supplied CSV files from ml/data/extra/."""
    frames: List[pd.DataFrame] = []
    EXTRA_DIR.mkdir(parents=True, exist_ok=True)
    extra_files = sorted(EXTRA_DIR.glob("*.csv"))

    if not extra_files:
        print("No extra Facebook/Instagram data found. Training on YouTube + Twitter only.")
        return frames

    for csv_path in extra_files:
        try:
            df = pd.read_csv(csv_path, encoding="utf-8")
        except UnicodeDecodeError:
            try:
                df = pd.read_csv(csv_path, encoding="latin-1")
            except Exception as exc:
                print(f"Skipping '{csv_path.name}': failed to read CSV ({exc}).")
                continue
        except Exception as exc:
            print(f"Skipping '{csv_path.name}': failed to read CSV ({exc}).")
            continue

        if df.empty:
            print(f"Skipping '{csv_path.name}': CSV is empty.")
            continue

        cols = list(df.columns)
        text_col = _detect_column(cols, TEXT_CANDIDATES)
        label_col = _detect_column(cols, LABEL_CANDIDATES)

        if text_col is None:
            print(
                f"Skipping '{csv_path.name}': could not auto-detect text column. "
                f"Expected one of {TEXT_CANDIDATES}, found {cols}."
            )
            continue
        if label_col is None:
            print(
                f"Skipping '{csv_path.name}': could not auto-detect label column. "
                f"Expected one of {LABEL_CANDIDATES}, found {cols}."
            )
            continue

        mapped_labels, err_msg = _normalize_extra_labels(df[label_col], csv_path)
        if err_msg is not None or mapped_labels is None:
            print(err_msg)
            if err_msg and err_msg.startswith("ACTION REQUIRED"):
                sys.exit(1)
            continue

        platform_col = _detect_column(cols, ["platform"])
        default_platform = csv_path.stem.replace("_", " ").replace("-", " ").strip().title()
        if platform_col is not None:
            platforms = (
                df[platform_col]
                .fillna(default_platform)
                .astype(str)
                .str.strip()
                .replace("", default_platform)
            )
        else:
            platforms = default_platform

        sub = pd.DataFrame(
            {
                "text": df[text_col],
                "label": mapped_labels,
                "platform": platforms,
            }
        )
        sub = sub.dropna(subset=["text", "label"]).copy()
        sub["label"] = sub["label"].astype(int)
        print(
            f"Loaded extra source '{csv_path.name}' (text='{text_col}', label='{label_col}'): "
            f"{len(sub):,} rows"
        )
        frames.append(sub)

    return frames


def load_verified_feedback() -> List[pd.DataFrame]:
    """
    Load ONLY human-verified rows from ml/data/feedback/user_feedback.csv.
    Unverified user submissions (verified != True) are strictly excluded.
    """
    feedback_path = ML_DIR / "data" / "feedback" / "user_feedback.csv"
    if not feedback_path.is_file():
        return []

    df = pd.read_csv(feedback_path, encoding="utf-8")
    if df.empty or "verified" not in df.columns or "corrected_label" not in df.columns:
        return []

    verified_mask = df["verified"].astype(str).str.strip().str.lower().isin({"true", "1"})
    verified_df = df[verified_mask].copy()
    skipped = len(df) - len(verified_df)
    if skipped > 0:
        print(f"Skipping {skipped:,} unverified user feedback rows (verified=False).")
    if verified_df.empty:
        return []

    mapped = verified_df["corrected_label"].astype(str).str.strip().str.lower().map(TEXT_LABEL_MAP)
    out = pd.DataFrame(
        {
            "text": verified_df["text"],
            "label": mapped,
            "platform": "UserFeedback",
        }
    ).dropna(subset=["text", "label"])
    out["label"] = out["label"].astype(int)
    print(f"Loaded {len(out):,} human-verified feedback rows.")
    return [out] if not out.empty else []


def cap_per_source_stratified(df: pd.DataFrame, max_per_source: int = MAX_PER_SOURCE) -> pd.DataFrame:
    """Cap each platform at max_per_source rows using label-stratified sampling."""
    capped_parts: List[pd.DataFrame] = []
    for platform, group in df.groupby("platform", sort=True):
        if len(group) <= max_per_source:
            capped_parts.append(group)
            continue

        min_class_count = int(group["label"].value_counts().min())
        if min_class_count >= 2:
            sampled, _ = train_test_split(
                group,
                train_size=max_per_source,
                stratify=group["label"],
                random_state=RANDOM_STATE,
            )
        else:
            sampled = group.sample(n=max_per_source, random_state=RANDOM_STATE)

        print(
            f"Capped platform '{platform}' from {len(group):,} to {len(sampled):,} rows "
            f"(stratified by label, random_state={RANDOM_STATE})."
        )
        capped_parts.append(sampled)

    return pd.concat(capped_parts, ignore_index=True)


def print_distribution_table(df: pd.DataFrame) -> None:
    """Print platform x label count and percentage summary table."""
    print("\n=== Combined Dataset: Platform x Label Distribution ===")
    header = (
        f"{'Platform':<14} | {'Negative (0)':>18} | {'Neutral (1)':>18} | "
        f"{'Positive (2)':>18} | {'Total':>14}"
    )
    print(header)
    print("-" * len(header))

    grand_total = len(df)
    for platform, group in df.groupby("platform", sort=True):
        plat_total = len(group)
        counts = group["label"].value_counts().to_dict()
        neg = counts.get(0, 0)
        neu = counts.get(1, 0)
        pos = counts.get(2, 0)

        neg_pct = (neg / plat_total * 100.0) if plat_total else 0.0
        neu_pct = (neu / plat_total * 100.0) if plat_total else 0.0
        pos_pct = (pos / plat_total * 100.0) if plat_total else 0.0
        share_pct = (plat_total / grand_total * 100.0) if grand_total else 0.0

        print(
            f"{platform:<14} | "
            f"{neg:>8,d} ({neg_pct:5.1f}%) | "
            f"{neu:>8,d} ({neu_pct:5.1f}%) | "
            f"{pos:>8,d} ({pos_pct:5.1f}%) | "
            f"{plat_total:>6,d} ({share_pct:5.1f}%)"
        )

    print("-" * len(header))
    overall_counts = df["label"].value_counts().to_dict()
    neg_all = overall_counts.get(0, 0)
    neu_all = overall_counts.get(1, 0)
    pos_all = overall_counts.get(2, 0)
    print(
        f"{'OVERALL':<14} | "
        f"{neg_all:>8,d} ({neg_all / grand_total * 100.0:5.1f}%) | "
        f"{neu_all:>8,d} ({neu_all / grand_total * 100.0:5.1f}%) | "
        f"{pos_all:>8,d} ({pos_all / grand_total * 100.0:5.1f}%) | "
        f"{grand_total:>6,d} (100.0%)"
    )


def build_combined_dataset() -> pd.DataFrame:
    """Load all raw and extra sources, deduplicate, cap per platform, and save combined.csv."""
    raw_frames = load_raw_sources()
    extra_frames = load_extra_sources()
    feedback_frames = load_verified_feedback()
    all_frames = raw_frames + extra_frames + feedback_frames

    if not all_frames:
        raise RuntimeError(
            "No valid dataset CSVs found in ml/data/raw/ or ml/data/extra/. "
            "Run `python ml/download_data.py` first."
        )

    combined = pd.concat(all_frames, ignore_index=True)
    initial_rows = len(combined)

    # Normalize Unicode (NFC) and drop null/whitespace/ultra-short noise (< 2 chars)
    combined = combined.dropna(subset=["text", "label", "platform"]).copy()
    combined["text"] = (
        combined["text"]
        .astype(str)
        .apply(lambda s: unicodedata.normalize("NFC", " ".join(s.split())))
    )
    combined["platform"] = combined["platform"].astype(str).str.strip()
    combined = combined[
        (combined["text"].str.len() >= 2) & (combined["platform"] != "")
    ].copy()
    after_empty_rows = len(combined)

    # Drop exact duplicate texts and conflicting-label texts across ALL sources
    combined["_dedup_key"] = combined["text"].str.lower()
    conflict_counts = combined.groupby("_dedup_key")["label"].nunique()
    conflicting_keys = set(conflict_counts[conflict_counts > 1].index)
    if conflicting_keys:
        before_conflict = len(combined)
        combined = combined[~combined["_dedup_key"].isin(conflicting_keys)].copy()
        print(
            f"Dropped {before_conflict - len(combined):,} rows across "
            f"{len(conflicting_keys):,} conflicting-label texts."
        )

    combined = combined.drop_duplicates(subset=["_dedup_key"], keep="first").drop(
        columns=["_dedup_key"]
    ).copy()
    after_dedup_rows = len(combined)

    print(
        f"\nRow filtering across all sources: {initial_rows:,} loaded -> "
        f"{after_empty_rows:,} non-empty -> {after_dedup_rows:,} unique conflict-free texts "
        f"(dropped {after_empty_rows - after_dedup_rows:,} duplicates/conflicts)."
    )

    # Cap each platform at MAX_PER_SOURCE stratified by label
    combined = cap_per_source_stratified(combined, max_per_source=MAX_PER_SOURCE)
    combined["label"] = combined["label"].astype(int)
    combined = combined[["text", "label", "platform"]].reset_index(drop=True)

    COMBINED_PATH.parent.mkdir(parents=True, exist_ok=True)
    combined.to_csv(COMBINED_PATH, index=False, encoding="utf-8")
    print(f"Saved combined dataset ({len(combined):,} rows) to {COMBINED_PATH}")

    print_distribution_table(combined)
    return combined


if __name__ == "__main__":
    build_combined_dataset()
