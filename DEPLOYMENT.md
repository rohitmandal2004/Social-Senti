# VibeLens — 100% Free Deployment Guide

All options below cost **$0** (no paid plans).  
> **Important:** Hugging Face Spaces **Docker SDK** is a **Paid** feature. Use **Render (Free)**, **Koyeb (Free)**, or **Vercel + Free Backend** below to deploy the existing **React + FastAPI + TensorFlow** Docker app for free.

---

## Option 1: Render Free Tier (Recommended — 1-Click Blueprint)

Render supports Docker deployments on its **Free Plan (`plan: free`)** directly from GitHub. This repo already includes [render.yaml](./render.yaml) configured for free tier.

### Step-by-Step
1. Go to [dashboard.render.com](https://dashboard.render.com) and sign in with **GitHub**.
2. Click **New +** → **Blueprint**.
3. Select your repository: **`rohitmandal2004/Social-Senti`**.
4. Render automatically reads [render.yaml](./render.yaml) (`plan: free`, `rootDir: sentiment-project`, `healthCheckPath: /health`).
5. Click **Apply** / **Create New Resources**.
6. Wait 4–8 minutes for the multi-stage Docker build (Node builds `frontend/dist`, Python installs backend dependencies and bundles `ml/artifacts`).
7. Once status shows **Live**, open your `https://<service-name>.onrender.com` URL.

> **Note:** Render Free sleeps after 15 minutes of inactivity (first request after sleep takes ~30–50s to cold-start TensorFlow).

---

## Option 2: Koyeb Free Tier (Free Docker Hosting)

Koyeb offers a **Free Web Service** tier that builds directly from your GitHub `Dockerfile`.

### Step-by-Step
1. Sign in to [app.koyeb.com](https://app.koyeb.com) using **GitHub**.
2. Click **Create Web Service** → **GitHub**.
3. Select **`rohitmandal2004/Social-Senti`** (`main` branch).
4. Under **Builder**, choose **Dockerfile** and set:
   - **Work directory / Root directory:** `sentiment-project`
   - **Dockerfile location:** `Dockerfile`
5. Under **Instance**, select **Free** (`$0/month`).
6. Under **Ports & Health checks**:
   - **Port:** `7860` (Protocol: `HTTP`)
   - **Health check path:** `/health`
7. Click **Deploy**. Once healthy, open your `https://<app-name>.koyeb.app` URL.

---

## Option 3: Split Free Hosting (Vercel Frontend + Free Backend)

If you want ultra-fast global CDN loading for the React UI:

### Step 1 — Deploy Backend (Free)
Deploy the API using **Option 1 (Render Free)** or **Option 2 (Koyeb Free)** and copy its public URL (e.g. `https://vibelens-sentiment.onrender.com`).

### Step 2 — Deploy Frontend on Vercel (Free Hobby Plan)
1. Sign in to [vercel.com](https://vercel.com) with **GitHub**.
2. Click **Add New...** → **Project** and import **`rohitmandal2004/Social-Senti`**.
3. Set **Root Directory** to `sentiment-project/frontend`.
4. Set **Framework Preset** to `Vite`.
5. Under **Environment Variables**, add:
   - **Name:** `VITE_API_URL`
   - **Value:** `https://your-backend-url.onrender.com` *(no trailing slash)*
6. Click **Deploy**.

---

## Option 4: Run Production Build Locally (Free)

### Using Docker
```bash
cd sentiment-project
docker build -t vibelens .
docker run -p 7860:7860 vibelens
```
Open `http://127.0.0.1:7860`.

### Without Docker (Single-Process FastAPI + Built React UI)
```bash
cd sentiment-project/frontend
npm ci && npm run build

cd ..
uvicorn backend.main:app --host 0.0.0.0 --port 8005
```
Open `http://127.0.0.1:8005`.
