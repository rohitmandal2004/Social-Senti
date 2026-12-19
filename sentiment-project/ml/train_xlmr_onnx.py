#!/usr/bin/env python3
"""
Off-box (GPU) training & ONNX INT8 export pipeline for XLM-RoBERTa sentiment.

This script is intentionally separate from ml/train.py because PyTorch and
Transformers exceed the 512 MB RAM budget of the production CPU container.
Run it on Google Colab / Kaggle GPU, then inspect the real evaluation metrics
before promoting the quantized ONNX artifact to production.

Dependencies (install on GPU box only):
    pip install transformers datasets torch scikit-learn onnxruntime optimum[onnxruntime]
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

LABELS = ["Negative", "Neutral", "Positive"]


def main() -> int:
    parser = argparse.ArgumentParser(description="Fine-tune XLM-RoBERTa and export INT8 ONNX.")
    parser.add_argument("--data", type=Path, default=Path("ml/data/processed/combined.csv"))
    parser.add_argument("--model-name", default="xlm-roberta-base")
    parser.add_argument("--output-dir", type=Path, default=Path("ml/artifacts/xlmr_onnx"))
    parser.add_argument("--epochs", type=int, default=3)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--max-length", type=int, default=96)
    parser.add_argument("--lr", type=float, default=2e-5)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    try:
        import numpy as np
        import pandas as pd
        from datasets import Dataset
        from sklearn.metrics import accuracy_score, f1_score
        from sklearn.model_selection import train_test_split
        from transformers import (
            AutoModelForSequenceClassification,
            AutoTokenizer,
            Trainer,
            TrainingArguments,
        )
    except ImportError as exc:
        raise SystemExit(
            f"Missing GPU training dependency: {exc}\n"
            "Install on Colab/Kaggle: pip install transformers datasets torch scikit-learn onnxruntime optimum[onnxruntime]"
        ) from exc

    if not args.data.is_file():
        raise SystemExit(f"Dataset not found: {args.data}")

    df = pd.read_csv(args.data, encoding="utf-8").dropna(subset=["text", "label"])
    df["label"] = df["label"].astype(int)
    train_df, temp_df = train_test_split(df, test_size=0.2, stratify=df["label"], random_state=args.seed)
    val_df, test_df = train_test_split(temp_df, test_size=0.5, stratify=temp_df["label"], random_state=args.seed)

    tokenizer = AutoTokenizer.from_pretrained(args.model_name)

    def tokenize(batch):
        return tokenizer(batch["text"], truncation=True, padding="max_length", max_length=args.max_length)

    train_ds = Dataset.from_pandas(train_df[["text", "label"]], preserve_index=False).map(tokenize, batched=True)
    val_ds = Dataset.from_pandas(val_df[["text", "label"]], preserve_index=False).map(tokenize, batched=True)
    test_ds = Dataset.from_pandas(test_df[["text", "label"]], preserve_index=False).map(tokenize, batched=True)

    model = AutoModelForSequenceClassification.from_pretrained(
        args.model_name,
        num_labels=len(LABELS),
        id2label={i: lbl for i, lbl in enumerate(LABELS)},
        label2id={lbl: i for i, lbl in enumerate(LABELS)},
    )

    def compute_metrics(eval_pred):
        logits, labels = eval_pred
        preds = np.argmax(logits, axis=-1)
        return {
            "accuracy": float(accuracy_score(labels, preds)),
            "macro_f1": float(f1_score(labels, preds, average="macro")),
        }

    ckpt_dir = args.output_dir / "fp32"
    train_args = TrainingArguments(
        output_dir=str(ckpt_dir),
        num_train_epochs=args.epochs,
        per_device_train_batch_size=args.batch_size,
        per_device_eval_batch_size=args.batch_size * 2,
        learning_rate=args.lr,
        weight_decay=0.01,
        eval_strategy="epoch",
        save_strategy="epoch",
        load_best_model_at_end=True,
        metric_for_best_model="macro_f1",
        seed=args.seed,
        fp16=True,
        report_to="none",
    )

    trainer = Trainer(
        model=model,
        args=train_args,
        train_dataset=train_ds,
        eval_dataset=val_ds,
        compute_metrics=compute_metrics,
    )
    trainer.train()

    test_metrics = trainer.evaluate(test_ds)
    trainer.save_model(str(ckpt_dir))
    tokenizer.save_pretrained(str(ckpt_dir))

    report = {
        "model_name": args.model_name,
        "dataset": str(args.data),
        "test_metrics": test_metrics,
    }

    # Export to ONNX & INT8 dynamic quantization when optimum is available
    try:
        from optimum.onnxruntime import ORTModelForSequenceClassification, ORTQuantizer
        from optimum.onnxruntime.configuration import AutoQuantizationConfig

        onnx_dir = args.output_dir / "onnx_fp32"
        int8_dir = args.output_dir / "onnx_int8"
        ort_model = ORTModelForSequenceClassification.from_pretrained(str(ckpt_dir), export=True)
        ort_model.save_pretrained(str(onnx_dir))
        tokenizer.save_pretrained(str(onnx_dir))

        quantizer = ORTQuantizer.from_pretrained(str(onnx_dir))
        qconfig = AutoQuantizationConfig.avx512_vnni(is_static=False, per_channel=False)
        quantizer.quantize(save_dir=str(int8_dir), quantization_config=qconfig)
        report["onnx_int8_dir"] = str(int8_dir)
    except ImportError:
        report["onnx_export"] = "skipped (install optimum[onnxruntime] to export)"

    args.output_dir.mkdir(parents=True, exist_ok=True)
    with open(args.output_dir / "xlmr_eval_report.json", "w", encoding="utf-8") as f:
        json.dump(report, f, indent=2)
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
