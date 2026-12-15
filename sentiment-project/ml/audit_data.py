"""
Exploratory audit of ml/data/combined.csv.

Generates:
  - ml/artifacts/dataset_composition.png (stacked bar: platform x label)
  - ml/artifacts/class_distribution.png (overall class counts & percentages)
Prints:
  - Word-length statistics per platform
  - 5 random text samples per platform per class
  - Explicit WARNINGs for class imbalance (<10%) or small platforms (<500 rows)
"""

from pathlib import Path
import sys
import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ML_DIR = Path(__file__).resolve().parent
COMBINED_PATH = ML_DIR / "data" / "combined.csv"
ARTIFACTS_DIR = ML_DIR / "artifacts"

LABEL_NAMES = {0: "Negative", 1: "Neutral", 2: "Positive"}
LABEL_COLORS = {0: "#ef4444", 1: "#64748b", 2: "#10b981"}


def plot_dataset_composition(df: pd.DataFrame, out_path: Path) -> None:
    """Save a stacked bar chart of platform x sentiment label."""
    ctab = pd.crosstab(df["platform"], df["label"])
    for lbl in (0, 1, 2):
        if lbl not in ctab.columns:
            ctab[lbl] = 0
    ctab = ctab[[0, 1, 2]]

    platforms = ctab.index.tolist()
    x = np.arange(len(platforms))
    bottom = np.zeros(len(platforms), dtype=float)

    fig, ax = plt.subplots(figsize=(8, 5.2))
    for lbl in (0, 1, 2):
        vals = ctab[lbl].values.astype(float)
        bars = ax.bar(
            x,
            vals,
            width=0.52,
            bottom=bottom,
            label=LABEL_NAMES[lbl],
            color=LABEL_COLORS[lbl],
            edgecolor="white",
            linewidth=0.8,
        )
        for idx, (bar, val) in enumerate(zip(bars, vals)):
            if val > 0:
                ax.text(
                    bar.get_x() + bar.get_width() / 2.0,
                    bottom[idx] + val / 2.0,
                    f"{int(val):,}",
                    ha="center",
                    va="center",
                    color="white",
                    fontsize=9,
                    fontweight="bold",
                )
        bottom += vals

    ax.set_xticks(x)
    ax.set_xticklabels(platforms, fontsize=11)
    ax.set_ylabel("Number of Comments", fontsize=11)
    ax.set_title("Dataset Composition by Platform and Sentiment", fontsize=13, fontweight="bold")
    ax.legend(frameon=True, title="Sentiment")
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    ax.set_axisbelow(True)
    fig.tight_layout()
    fig.savefig(out_path, dpi=200)
    plt.close(fig)
    print(f"Saved stacked platform composition chart to {out_path}")


def plot_class_distribution(df: pd.DataFrame, out_path: Path) -> None:
    """Save an overall class distribution bar chart."""
    total = len(df)
    counts = [int((df["label"] == lbl).sum()) for lbl in (0, 1, 2)]
    names = [LABEL_NAMES[lbl] for lbl in (0, 1, 2)]
    colors = [LABEL_COLORS[lbl] for lbl in (0, 1, 2)]

    fig, ax = plt.subplots(figsize=(7.2, 4.8))
    bars = ax.bar(names, counts, width=0.52, color=colors, edgecolor="white", linewidth=0.8)

    max_count = max(counts) if counts else 1
    ax.set_ylim(0, max_count * 1.16)

    for bar, count in zip(bars, counts):
        pct = (count / total * 100.0) if total else 0.0
        ax.text(
            bar.get_x() + bar.get_width() / 2.0,
            count + max_count * 0.02,
            f"{count:,}\n({pct:.1f}%)",
            ha="center",
            va="bottom",
            fontsize=10,
            fontweight="bold",
        )

    ax.set_ylabel("Number of Comments", fontsize=11)
    ax.set_title(f"Overall Class Distribution (N = {total:,})", fontsize=13, fontweight="bold")
    ax.grid(axis="y", linestyle="--", alpha=0.35)
    ax.set_axisbelow(True)
    fig.tight_layout()
    fig.savefig(out_path, dpi=200)
    plt.close(fig)
    print(f"Saved overall class distribution chart to {out_path}")


def print_word_length_stats(df: pd.DataFrame) -> None:
    """Print word count summary statistics per platform."""
    temp = df.copy()
    temp["word_len"] = temp["text"].astype(str).apply(lambda s: len(s.split()))

    print("\n=== Word-Length Statistics per Platform ===")
    header = (
        f"{'Platform':<14} | {'Rows':>8} | {'Mean':>7} | {'Std':>7} | "
        f"{'Median':>7} | {'P95':>6} | {'Min':>5} | {'Max':>6}"
    )
    print(header)
    print("-" * len(header))

    for platform, group in temp.groupby("platform", sort=True):
        wl = group["word_len"]
        print(
            f"{platform:<14} | {len(wl):>8,d} | {wl.mean():>7.1f} | {wl.std():>7.1f} | "
            f"{wl.median():>7.1f} | {np.percentile(wl, 95):>6.1f} | "
            f"{int(wl.min()):>5d} | {int(wl.max()):>6d}"
        )


def print_random_samples(df: pd.DataFrame) -> None:
    """Print 5 random text samples per platform per class."""
    print("\n=== Random Samples (5 per Platform per Class) ===")
    for platform in sorted(df["platform"].unique()):
        print(f"\n--- Platform: {platform} ---")
        plat_df = df[df["platform"] == platform]
        for lbl in (0, 1, 2):
            cls_df = plat_df[plat_df["label"] == lbl]
            n_take = min(5, len(cls_df))
            print(f"  [{LABEL_NAMES[lbl]} ({lbl})] (total={len(cls_df):,}):")
            if n_take == 0:
                print("    (no rows)")
                continue
            sampled = cls_df.sample(n=n_take, random_state=42)
            for idx, txt in enumerate(sampled["text"], start=1):
                one_line = " ".join(str(txt).split())
                preview = one_line if len(one_line) <= 160 else one_line[:157] + "..."
                print(f"    {idx}. {preview}")


def check_data_warnings(df: pd.DataFrame) -> None:
    """Print explicit warnings for rare classes (<10%) or tiny platforms (<500 rows)."""
    print("\n=== Audit Checks ===")
    total = len(df)
    warnings_found = False

    for lbl in (0, 1, 2):
        count = int((df["label"] == lbl).sum())
        share = (count / total) if total else 0.0
        if share < 0.10:
            warnings_found = True
            print(
                f"WARNING: Class '{LABEL_NAMES[lbl]}' ({lbl}) is only {share * 100.0:.2f}% "
                f"of the overall dataset ({count:,}/{total:,} rows), which is under 10%."
            )

    for platform, group in df.groupby("platform", sort=True):
        if len(group) < 500:
            warnings_found = True
            print(
                f"WARNING: Platform '{platform}' has only {len(group):,} rows (< 500) - "
                "too small to evaluate reliably."
            )

    if not warnings_found:
        print("All audit checks passed: every class >= 10% overall and every platform >= 500 rows.")


def main() -> None:
    if not COMBINED_PATH.exists():
        raise FileNotFoundError(
            f"Combined dataset not found at {COMBINED_PATH}. Run `python ml/data_loader.py` first."
        )

    ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
    df = pd.read_csv(COMBINED_PATH, encoding="utf-8")
    print(f"Loaded {len(df):,} rows from {COMBINED_PATH}")

    plot_dataset_composition(df, ARTIFACTS_DIR / "dataset_composition.png")
    plot_class_distribution(df, ARTIFACTS_DIR / "class_distribution.png")
    print_word_length_stats(df)
    print_random_samples(df)
    check_data_warnings(df)


if __name__ == "__main__":
    main()
