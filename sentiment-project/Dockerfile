# Multi-stage production Dockerfile for VibeLens (React + FastAPI + TensorFlow)

FROM node:20-alpine AS frontend-builder
WORKDIR /app/frontend
COPY frontend/package*.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.11-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TF_CPP_MIN_LOG_LEVEL=2 \
    TF_ENABLE_ONEDNN_OPTS=0 \
    OMP_NUM_THREADS=1 \
    MALLOC_ARENA_MAX=2 \
    PORT=7860

WORKDIR /app

COPY backend/requirements-lite.txt ./backend/requirements-lite.txt
RUN pip install --no-cache-dir -r backend/requirements-lite.txt

COPY backend/ ./backend/
COPY ml/preprocess.py ./ml/preprocess.py
COPY ml/.nltk_data ./ml/.nltk_data
COPY ml/artifacts ./ml/artifacts
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

EXPOSE 7860

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://127.0.0.1:{os.getenv(\"PORT\", \"7860\")}/health')" || exit 1

CMD ["sh", "-c", "uvicorn backend.main:app --host 0.0.0.0 --port ${PORT:-7860}"]
