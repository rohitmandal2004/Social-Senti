import { API_BASE_URL } from "../api";

import ActionButton from "./ActionButton";

export default function BackendErrorBanner({ message, onRetry }) {
  return (
    <div
      role="alert"
      className="editorial-card card-crimson p-5 sm:p-6 animate-fade-up"
    >
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-[#E00000]">
            <svg
              className="w-4 h-4 shrink-0"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="10" cy="10" r="8" />
              <path d="M10 6v4.5M10 14h.01" strokeLinecap="round" />
            </svg>
            <p className="text-xs font-semibold uppercase tracking-[0.06em]">
              Backend API Unreachable
            </p>
          </div>

          <p className="text-sm text-[#F1F5F9]">
            {message ||
              `Could not connect to the FastAPI server at ${API_BASE_URL}.`}
          </p>

          <div className="pt-1 text-xs text-[#94A3B8] space-y-1">
            <p>Start the backend server from the project root:</p>
            <code className="glass-well block font-mono rounded-xl px-3 py-1.5 text-[#F1F5F9]">
              uvicorn backend.main:app --host 127.0.0.1 --port 8005
            </code>
          </div>
        </div>

        {onRetry && (
          <ActionButton
            type="button"
            label="Retry Connection"
            activeLabel="Retrying..."
            onClick={onRetry}
            className="shrink-0 self-start"
          />
        )}
      </div>
    </div>
  );
}
