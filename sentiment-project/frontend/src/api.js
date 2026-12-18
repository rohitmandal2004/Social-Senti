const RAW_API_URL =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? window.location.origin : "http://127.0.0.1:8005");
export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, "");
export const EXPECTED_SERVICE_ID = "social-sentiment-lstm";

export class BackendUnavailableError extends Error {
  constructor(message) {
    super(message);
    this.name = "BackendUnavailableError";
    this.isBackendDown = true;
  }
}

async function requestJson(path, options = {}) {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch (_networkErr) {
    throw new BackendUnavailableError(
      `Cannot reach the Social Sentiment FastAPI backend at ${API_BASE_URL}. Make sure the backend server is running on port 8005.`
    );
  }

  let data = null;
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    data = await response.json();
  } else {
    const txt = await response.text();
    data = { detail: txt || `HTTP ${response.status}` };
  }

  if (response.status === 405 && path === "/feedback") {
    throw new Error(
      "Feedback endpoint is unavailable on the running backend. Restart uvicorn or redeploy the API server to pick up the latest backend code."
    );
  }

  if (response.status === 405 || (response.status === 404 && !path.startsWith("/artifacts/"))) {
    throw new BackendUnavailableError(
      `Another service responded with HTTP ${response.status} at ${API_BASE_URL}${path}. Start the Social Sentiment backend on port 8005 (uvicorn backend.main:app --host 127.0.0.1 --port 8005).`
    );
  }

  if (!response.ok) {
    const err = new Error(
      data?.detail || `Request failed with status ${response.status}`
    );
    err.status = response.status;
    throw err;
  }

  return data;
}

export async function fetchHealth() {
  const data = await requestJson("/health");
  if (data?.service !== EXPECTED_SERVICE_ID) {
    throw new BackendUnavailableError(
      `A different API is running on ${API_BASE_URL}. Expected '${EXPECTED_SERVICE_ID}'.`
    );
  }
  return data;
}

export function predictSingleComment(text) {
  return requestJson("/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}

export function submitPredictionFeedback(payload) {
  return requestJson("/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
}

export function predictBatchCsv(file) {
  const formData = new FormData();
  formData.append("file", file);
  return requestJson("/predict-batch", {
    method: "POST",
    body: formData,
  });
}

export function fetchMetrics() {
  return requestJson("/metrics");
}

export function fetchMisclassified() {
  return requestJson("/misclassified");
}

export async function fetchCrossPlatformOptional() {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/artifacts/cross_platform.json`);
  } catch (_networkErr) {
    throw new BackendUnavailableError(
      `Cannot reach the FastAPI backend at ${API_BASE_URL}.`
    );
  }

  if (response.status === 404 || !response.ok) {
    return null;
  }

  return response.json();
}

export function getArtifactUrl(filename) {
  return `${API_BASE_URL}/artifacts/${encodeURIComponent(filename)}`;
}
