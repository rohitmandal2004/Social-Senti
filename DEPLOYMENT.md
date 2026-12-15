# VibeLens — Free Deployment Guide

All options below use **100% free tiers** (no paid plans required).

---

## Option 1: Hugging Face Spaces (Docker — Free `CPU basic`)

> **Note:** On Hugging Face Spaces, **Docker SDK** itself is free when you choose **CPU basic (2 vCPU, 16 GB RAM — Free)**. Only upgraded CPU/GPU hardware tiers are paid. Because TensorFlow CPU uses ~600–900 MB RAM, the 16 GB free tier is the most reliable free host for this model.

1. Go to [huggingface.co/new-space](https://huggingface.co/new-space).
2. Enter a Space name (e.g., `vibelens-sentiment`).
3. Select **Docker** → **Blank** template.
4. Under **Space hardware**, keep **CPU basic · 2 vCPU · 16 GB · FREE**.
5. Push the contents of `sentiment-project/` to your Space repository (or sync via GitHub Actions).
6. Hugging Face Spaces automatically builds `sentiment-project/Dockerfile` and serves both the React UI and FastAPI backend on port `7860`.

---

## Option 2: Render Free Tier (1-Click Blueprint)

This repository includes [render.yaml](./render.yaml) configured with `plan: free` and `rootDir: sentiment-project`.

1. Sign in to [render.com](https://render.com) with GitHub.
2. Click **New +** → **Blueprint**.
3. Select the `rohitmandal2004/Social-Senti` repository.
4. Render detects `render.yaml` (`plan: free`) and deploys the Docker image with health checks at `/health`.

> **Memory note:** Render's free tier is capped at **512 MB RAM**. If TensorFlow exceeds 512 MB during startup, use Option 1 (`CPU basic` 16 GB Free).

---

## Option 3: Split Free Hosting (Vercel Frontend + Free Docker Backend)

If you want the React UI hosted separately on **Vercel (Free Hobby Plan)**:

1. Deploy the backend (`sentiment-project/`) on **Hugging Face Spaces (Free CPU basic)** or **Koyeb (Free Web Service)** using `sentiment-project/Dockerfile`.
2. In **Vercel**, import `rohitmandal2004/Social-Senti`, set **Root Directory** to `sentiment-project/frontend`, and add the environment variable:
   ```env
   VITE_API_URL=https://your-backend-url.example.com
   ```
3. Optionally restrict `CORS_ORIGINS` on the backend to your Vercel domain (defaults to `*`).

---

## Option 4: Run Production Build Locally (Free)

### Using Docker
```bash
cd sentiment-project
docker build -t vibelens .
docker run -p 7860:7860 vibelens
```
Open `http://127.0.0.1:7860`.

### Without Docker (Single-Process Python + Built Frontend)
```bash
cd sentiment-project/frontend
npm ci && npm run build

cd ..
uvicorn backend.main:app --host 0.0.0.0 --port 8005
```
Open `http://127.0.0.1:8005`.
