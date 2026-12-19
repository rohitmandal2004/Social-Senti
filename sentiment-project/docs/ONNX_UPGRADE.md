# XLM-RoBERTa ONNX INT8 Upgrade Path

The current production champion (`v2.0.0`) is a calibrated ensemble (`65.11%` accuracy / `0.6510` macro F1, `ECE 0.0294`) trained on `44,900` unique conflict-free rows. PyTorch and Transformers cannot run inside the current 512 MB production container, so `DistilBERT` and `XLM-RoBERTa` are recorded as `not_evaluated_env_constraint` in `ml/artifacts/metrics.json`.

## Why ONNX INT8?
- **Better multilingual & Hinglish accuracy**: Pretrained `xlm-roberta-base` captures code-switched Hinglish, Devanagari Hindi, and subtle negation/sarcasm context far better than n-gram models.
- **No PyTorch at runtime**: `onnxruntime` CPU inference is lightweight, deterministic, and fast without shipping ~2 GB of CUDA/PyTorch wheels.
- **Dynamic INT8 quantization**: Shrinks weights roughly 4× while keeping minimal accuracy loss (must be verified on the held-out test split before promotion).

## Steps (Google Colab / Kaggle GPU)

1. Upload `sentiment-project/ml/data/processed/combined.csv` and `sentiment-project/ml/train_xlmr_onnx.py`.
2. Install GPU dependencies:
   ```bash
   pip install transformers datasets torch scikit-learn onnxruntime optimum[onnxruntime]
   ```
3. Train and export:
   ```bash
   python ml/train_xlmr_onnx.py \
     --data ml/data/processed/combined.csv \
     --model-name xlm-roberta-base \
     --output-dir ml/artifacts/xlmr_onnx \
     --epochs 3 \
     --batch-size 16
   ```
4. Compare `ml/artifacts/xlmr_onnx/xlmr_eval_report.json` against the current `v2.0.0` champion on:
   - Accuracy & Macro F1
   - Per-class F1 (especially `Neutral` and `Negative`)
   - Calibration ECE (apply temperature scaling on the validation set)
   - P95 CPU latency & container memory footprint
5. Only promote to production if real held-out metrics beat `v2.0.0` and memory fits your Cloud Run tier (recommend `1 GiB`–`2 GiB` RAM for XLM-R INT8).
