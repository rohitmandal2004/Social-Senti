"""
Download multi-platform sentiment datasets (English, Hindi, Hinglish) from
Hugging Face and save one CSV per source into ml/data/raw/ with unified
columns: text, label, platform.

Label encoding:
    0 = Negative
    1 = Neutral
    2 = Positive
"""

from pathlib import Path
import sys
import pandas as pd

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ML_DIR = Path(__file__).resolve().parent
RAW_DIR = ML_DIR / "data" / "raw"

STRING_LABEL_MAP = {
    "negative": 0,
    "neg": 0,
    "neutral": 1,
    "neu": 1,
    "positive": 2,
    "pos": 2,
}


def _save_standardized_csv(df_out: pd.DataFrame, output_path: Path, name: str) -> None:
    df_out = df_out.dropna(subset=["text", "label"]).copy()
    df_out["text"] = df_out["text"].astype(str).str.strip()
    df_out = df_out[df_out["text"] != ""].copy()
    df_out["label"] = df_out["label"].astype(int)

    RAW_DIR.mkdir(parents=True, exist_ok=True)
    df_out.to_csv(output_path, index=False, encoding="utf-8")
    print(f"  Saved {len(df_out):,} {name} rows to {output_path}")


def download_youtube() -> bool:
    """Download YouTube comments sentiment dataset from Hugging Face."""
    dataset_id = "aicabzlo/youtube_comments_sentiment_analysis"
    output_path = RAW_DIR / "youtube.csv"
    print(f"\n[1/5] Downloading YouTube dataset: {dataset_id} ...")

    try:
        from datasets import load_dataset

        ds = load_dataset(dataset_id)
        frames = []
        if hasattr(ds, "keys"):
            for split_name in ds.keys():
                split_ds = ds[split_name]
                df_split = split_ds.to_pandas()
                if "Sentiment" in split_ds.features and hasattr(
                    split_ds.features["Sentiment"], "int2str"
                ):
                    df_split["Sentiment"] = df_split["Sentiment"].apply(
                        lambda x: split_ds.features["Sentiment"].int2str(int(x))
                        if pd.notna(x)
                        else x
                    )
                frames.append(df_split)
        else:
            frames.append(ds.to_pandas())

        df = pd.concat(frames, ignore_index=True)

        col_lookup = {col.lower(): col for col in df.columns}
        text_col = "CommentText" if "CommentText" in df.columns else col_lookup.get("commenttext")
        label_col = "Sentiment" if "Sentiment" in df.columns else col_lookup.get("sentiment")

        if not text_col or not label_col:
            raise ValueError(
                f"Expected columns CommentText and Sentiment, but found: {list(df.columns)}"
            )

        raw_labels = df[label_col].astype(str).str.strip()
        print(f"  Raw YouTube Sentiment values found: {raw_labels.value_counts().to_dict()}")

        normalized_labels = raw_labels.str.lower().map(STRING_LABEL_MAP)
        unmapped_mask = normalized_labels.isna()
        if unmapped_mask.any():
            bad_vals = raw_labels[unmapped_mask].unique().tolist()
            print(
                f"  Dropping {int(unmapped_mask.sum())} rows with unmapped YouTube labels: {bad_vals}"
            )

        out_df = pd.DataFrame(
            {
                "text": df[text_col],
                "label": normalized_labels,
                "platform": "YouTube",
            }
        )
        _save_standardized_csv(out_df, output_path, "YouTube")
        return True

    except Exception as exc:
        print(f"\nERROR: Failed to download YouTube dataset ({dataset_id}): {exc}")
        print("Manual steps to supply YouTube data:")
        print(f"  1. Visit https://huggingface.co/datasets/{dataset_id}")
        print("  2. Download the dataset CSV/Parquet file(s) from the 'Files and versions' tab.")
        print("  3. Convert to columns: text,label,platform (0=Negative, 1=Neutral, 2=Positive, platform='YouTube').")
        print(f"  4. Save to: {output_path}")
        return False


def download_twitter() -> bool:
    """Download Twitter sentiment dataset (cardiffnlp/tweet_eval, sentiment) from Hugging Face."""
    dataset_id = "cardiffnlp/tweet_eval"
    config_name = "sentiment"
    output_path = RAW_DIR / "twitter.csv"
    print(f"\n[2/5] Downloading Twitter dataset: {dataset_id} (config='{config_name}') ...")

    try:
        from datasets import load_dataset

        ds = load_dataset(dataset_id, config_name)
        expected_splits = [s for s in ("train", "validation", "test") if s in ds]
        if not expected_splits:
            expected_splits = list(ds.keys())

        first_split = ds[expected_splits[0]]
        label_feature = first_split.features.get("label")
        if label_feature is None or not hasattr(label_feature, "names"):
            raise ValueError(
                f"Could not verify ClassLabel feature 'label' on {dataset_id}. Features: {first_split.features}"
            )

        feature_names = list(label_feature.names)
        verified_mapping = {idx: name for idx, name in enumerate(feature_names)}
        print(f"  Verified Twitter label names from dataset features: {verified_mapping}")

        index_to_target = {}
        for idx, name in verified_mapping.items():
            norm_name = str(name).strip().lower()
            if norm_name not in STRING_LABEL_MAP:
                raise ValueError(f"Unexpected Twitter label name in features: '{name}'")
            index_to_target[idx] = STRING_LABEL_MAP[norm_name]

        frames = []
        for split_name in expected_splits:
            split_df = ds[split_name].to_pandas()
            print(f"  Loaded split '{split_name}': {len(split_df):,} rows")
            frames.append(split_df)

        df = pd.concat(frames, ignore_index=True)
        out_df = pd.DataFrame(
            {
                "text": df["text"],
                "label": df["label"].map(index_to_target),
                "platform": "Twitter",
            }
        )
        _save_standardized_csv(out_df, output_path, f"Twitter (joined {expected_splits})")
        return True

    except Exception as exc:
        print(f"\nERROR: Failed to download Twitter dataset ({dataset_id} / {config_name}): {exc}")
        print("Manual steps to supply Twitter data:")
        print(f"  1. Visit https://huggingface.co/datasets/{dataset_id}/tree/main/sentiment")
        print("  2. Download train, validation, and test files for the 'sentiment' configuration.")
        print("  3. Combine into CSV with headers: text,label,platform (0=Negative, 1=Neutral, 2=Positive, platform='Twitter').")
        print(f"  4. Save to: {output_path}")
        return False


def download_hinglish_youtube() -> bool:
    """Download real Hinglish YouTube comments dataset from Hugging Face."""
    dataset_id = "shae2977/hinglish-youtube-sentiments-dataset"
    output_path = RAW_DIR / "hinglish_youtube.csv"
    print(f"\n[3/5] Downloading Hinglish YouTube dataset: {dataset_id} ...")

    try:
        from datasets import load_dataset

        ds = load_dataset(dataset_id)
        frames = [ds[sp].to_pandas() for sp in ds.keys()] if hasattr(ds, "keys") else [ds.to_pandas()]
        df = pd.concat(frames, ignore_index=True)

        raw_labels = df["sentiment"].astype(str).str.strip()
        print(f"  Raw Hinglish YouTube values: {raw_labels.value_counts().to_dict()}")
        mapped = raw_labels.str.lower().map(STRING_LABEL_MAP)

        out_df = pd.DataFrame(
            {
                "text": df["comment"],
                "label": mapped,
                "platform": "Hinglish-YT",
            }
        )
        _save_standardized_csv(out_df, output_path, "Hinglish-YT")
        return True
    except Exception as exc:
        print(f"\nERROR: Failed to download Hinglish YouTube dataset ({dataset_id}): {exc}")
        print(f"  Manual: Download from https://huggingface.co/datasets/{dataset_id} and save to {output_path}")
        return False


def download_hinglish_twitter() -> bool:
    """Download real Hindi-English code-mixed Tweets dataset from Hugging Face."""
    dataset_id = "Abhishek4896/hindi-english-code-mixed-tweets-sentiment"
    output_path = RAW_DIR / "hinglish_twitter.csv"
    print(f"\n[4/5] Downloading Hinglish Twitter dataset: {dataset_id} ...")

    try:
        from datasets import load_dataset

        ds = load_dataset(dataset_id)
        frames = [ds[sp].to_pandas() for sp in ds.keys()] if hasattr(ds, "keys") else [ds.to_pandas()]
        df = pd.concat(frames, ignore_index=True)

        raw_labels = df["sentiment"].astype(str).str.strip()
        print(f"  Raw Hinglish Twitter values: {raw_labels.value_counts().to_dict()}")
        mapped = raw_labels.str.lower().map(STRING_LABEL_MAP)

        out_df = pd.DataFrame(
            {
                "text": df["tweet"],
                "label": mapped,
                "platform": "Hinglish-TW",
            }
        )
        _save_standardized_csv(out_df, output_path, "Hinglish-TW")
        return True
    except Exception as exc:
        print(f"\nERROR: Failed to download Hinglish Twitter dataset ({dataset_id}): {exc}")
        print(f"  Manual: Download from https://huggingface.co/datasets/{dataset_id} and save to {output_path}")
        return False


def download_hindi() -> bool:
    """Download real Devanagari Hindi sentiment dataset from Hugging Face."""
    dataset_id = "mteb/sentiment_analysis_hindi"
    output_path = RAW_DIR / "hindi.csv"
    print(f"\n[5/5] Downloading Hindi dataset: {dataset_id} ...")

    try:
        from datasets import load_dataset

        ds = load_dataset(dataset_id)
        splits = list(ds.keys())
        first_split = ds[splits[0]]
        label_feature = first_split.features.get("label")
        if label_feature is None or not hasattr(label_feature, "names"):
            raise ValueError(f"Expected ClassLabel 'label' on {dataset_id}, got {first_split.features}")

        verified_mapping = {idx: name for idx, name in enumerate(label_feature.names)}
        print(f"  Verified Hindi label names from dataset features: {verified_mapping}")

        index_to_target = {}
        for idx, name in verified_mapping.items():
            norm_name = str(name).strip().lower()
            if norm_name not in STRING_LABEL_MAP:
                raise ValueError(f"Unexpected Hindi label name: '{name}'")
            index_to_target[idx] = STRING_LABEL_MAP[norm_name]

        frames = [ds[sp].to_pandas() for sp in splits]
        df = pd.concat(frames, ignore_index=True)

        out_df = pd.DataFrame(
            {
                "text": df["text"],
                "label": df["label"].map(index_to_target),
                "platform": "Hindi",
            }
        )
        _save_standardized_csv(out_df, output_path, f"Hindi (joined {splits})")
        return True
    except Exception as exc:
        print(f"\nERROR: Failed to download Hindi dataset ({dataset_id}): {exc}")
        print(f"  Manual: Download from https://huggingface.co/datasets/{dataset_id} and save to {output_path}")
        return False


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    (ML_DIR / "data" / "extra").mkdir(parents=True, exist_ok=True)
    stale_htw = RAW_DIR / "hinglish_twitter.csv"
    if stale_htw.exists():
        stale_htw.unlink()

    print("=== Starting Multi-Platform & Multilingual Dataset Download ===")
    results = {
        "YouTube": download_youtube(),
        "Twitter": download_twitter(),
        "Hinglish-YT": download_hinglish_youtube(),
        "Hindi": download_hindi(),
    }

    print("\n=== Download Summary ===")
    for name, ok in results.items():
        print(f"  {name:<14}: {'OK' if ok else 'FAILED (see manual steps above)'}")

    if not any(results.values()):
        print("\nWARNING: No datasets could be downloaded automatically.")
        sys.exit(1)


if __name__ == "__main__":
    main()
