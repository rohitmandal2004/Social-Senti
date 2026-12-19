#!/usr/bin/env python3
"""
Human-in-the-loop review CLI for VibeLens user feedback submissions.

Reads ml/data/feedback/user_feedback.csv (where POST /feedback appends rows
with verified=False) so maintainers can audit, relabel, approve, or discard
entries before including them in future retraining via load_verified_feedback().

Usage:
    python ml/review_feedback.py --stats
    python ml/review_feedback.py --list
    python ml/review_feedback.py --approve 0 2
    python ml/review_feedback.py --reject 1
    python ml/review_feedback.py --interactive
"""

from __future__ import annotations

import argparse
import csv
import os
import tempfile
from collections import Counter
from pathlib import Path
from typing import List

ML_DIR = Path(__file__).resolve().parent
FEEDBACK_PATH = ML_DIR / "data" / "feedback" / "user_feedback.csv"
VALID_LABELS = {"positive": "Positive", "neutral": "Neutral", "negative": "Negative"}


def load_rows(path: Path) -> tuple[List[str], List[dict]]:
    if not path.is_file():
        return [], []
    with open(path, "r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        fieldnames = list(reader.fieldnames or [])
        rows = list(reader)
    return fieldnames, rows


def save_rows_atomic(path: Path, fieldnames: List[str], rows: List[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".feedback_", suffix=".csv", dir=str(path.parent))
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(rows)
        os.replace(tmp_name, path)
    except Exception:
        if os.path.exists(tmp_name):
            os.unlink(tmp_name)
        raise


def is_verified(row: dict) -> bool:
    return str(row.get("verified", "")).strip().lower() in {"true", "1"}


def print_stats(rows: List[dict]) -> None:
    total = len(rows)
    verified = sum(1 for r in rows if is_verified(r))
    pending = total - verified
    labels = Counter(str(r.get("corrected_label", "")).strip() for r in rows if r.get("corrected_label"))
    print(f"Feedback file : {FEEDBACK_PATH}")
    print(f"Total rows    : {total}")
    print(f"Verified      : {verified}")
    print(f"Pending       : {pending}")
    if labels:
        print("Label counts  :", dict(labels))


def print_rows(rows: List[dict], show_all: bool = False) -> None:
    shown = 0
    for idx, row in enumerate(rows):
        ver = is_verified(row)
        if not show_all and ver:
            continue
        status = "VERIFIED" if ver else "PENDING "
        pred = row.get("predicted_label", "?")
        corr = row.get("corrected_label", "?")
        text = str(row.get("text", "")).replace("\n", " ").strip()
        if len(text) > 90:
            text = text[:87] + "..."
        print(f"[{idx:03d}] {status} | pred={pred} -> corr={corr} | {text}")
        shown += 1
    if shown == 0:
        print("No matching feedback rows.")


def interactive_review(path: Path, fieldnames: List[str], rows: List[dict]) -> None:
    changed = False
    for idx, row in enumerate(rows):
        if is_verified(row):
            continue
        print("\n" + "-" * 72)
        print(f"Row [{idx}] | Predicted: {row.get('predicted_label', '?')} | Proposed: {row.get('corrected_label', '?')}")
        print(f"Text: {row.get('text', '')}")
        choice = input("[a]pprove / [r]eject / [p]ositive / [n]eutral / ne[g]ative / [s]kip / [q]uit > ").strip().lower()
        if choice == "q":
            break
        if choice == "s" or choice == "":
            continue
        if choice == "a":
            row["verified"] = "True"
            changed = True
            print("Marked verified=True.")
        elif choice == "r":
            row["__drop__"] = "1"
            changed = True
            print("Queued for removal.")
        elif choice in {"p", "n", "g"}:
            new_label = {"p": "Positive", "n": "Neutral", "g": "Negative"}[choice]
            row["corrected_label"] = new_label
            row["verified"] = "True"
            changed = True
            print(f"Relabeled to {new_label} and marked verified=True.")
        else:
            print("Unrecognized option; skipping.")

    if changed:
        kept = [{k: v for k, v in r.items() if k != "__drop__"} for r in rows if "__drop__" not in r]
        save_rows_atomic(path, fieldnames, kept)
        print(f"\nSaved {len(kept)} rows to {path}.")
    else:
        print("\nNo changes made.")


def main() -> int:
    parser = argparse.ArgumentParser(description="Review VibeLens user feedback CSV.")
    parser.add_argument("--path", type=Path, default=FEEDBACK_PATH, help="Path to user_feedback.csv")
    parser.add_argument("--stats", action="store_true", help="Show summary statistics")
    parser.add_argument("--list", action="store_true", help="List pending feedback rows")
    parser.add_argument("--all", action="store_true", help="Include verified rows with --list")
    parser.add_argument("--approve", type=int, nargs="+", help="Row indices to mark verified=True")
    parser.add_argument("--reject", type=int, nargs="+", help="Row indices to remove permanently")
    parser.add_argument("--interactive", action="store_true", help="Interactively review pending rows")
    args = parser.parse_args()

    fieldnames, rows = load_rows(args.path)
    if not rows:
        print(f"No feedback rows found at {args.path}.")
        return 0

    if "verified" not in fieldnames:
        fieldnames.append("verified")

    if args.stats:
        print_stats(rows)
        return 0

    if args.approve:
        updated = 0
        for i in args.approve:
            if 0 <= i < len(rows):
                rows[i]["verified"] = "True"
                updated += 1
        save_rows_atomic(args.path, fieldnames, rows)
        print(f"Approved {updated} row(s).")
        return 0

    if args.reject:
        drop_set = set(args.reject)
        kept = [r for i, r in enumerate(rows) if i not in drop_set]
        removed = len(rows) - len(kept)
        save_rows_atomic(args.path, fieldnames, kept)
        print(f"Removed {removed} row(s).")
        return 0

    if args.interactive:
        interactive_review(args.path, fieldnames, rows)
        return 0

    print_rows(rows, show_all=args.all)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
