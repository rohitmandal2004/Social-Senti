import { Link, useNavigate } from "react-router-dom";
import FlipCard from "../components/FlipCard";
import HoldButton from "../components/HoldButton";
import { SentimentBadge } from "../components/SentimentBadge";

function downloadHistory(history, format) {
  if (!history.length) return;
  let content = "";
  let mime = "text/plain;charset=utf-8";
  let ext = format;
  if (format === "csv") {
    const header = "timestamp,comment,platform_hint,label,confidence,positive,neutral,negative";
    const rows = history.map((h) =>
      [
        h.createdAt ? new Date(h.createdAt).toISOString() : "",
        `"${String(h.text || "").replace(/"/g, '""')}"`,
        `"${h.hint?.platform || ""}"`,
        h.result?.label || "",
        (h.result?.confidence ?? 0).toFixed(4),
        (h.result?.probabilities?.Positive ?? 0).toFixed(4),
        (h.result?.probabilities?.Neutral ?? 0).toFixed(4),
        (h.result?.probabilities?.Negative ?? 0).toFixed(4),
      ].join(",")
    );
    content = [header, ...rows].join("\n");
    mime = "text/csv;charset=utf-8";
  } else {
    content = JSON.stringify(
      history.map((h) => ({
        timestamp: h.createdAt ? new Date(h.createdAt).toISOString() : null,
        text: h.text,
        platform_hint: h.hint?.platform || null,
        ...h.result,
      })),
      null,
      2
    );
    mime = "application/json;charset=utf-8";
  }
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `vibelens-history-${Date.now()}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

function formatTime(ts) {
  if (!ts) return "";
  try {
    return new Date(ts).toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export default function HistoryPage({
  history = [],
  onRemoveItem,
  onClearHistory,
}) {
  const navigate = useNavigate();

  function handleLoadInAnalyzer(item) {
    navigate("/", { state: { preloadHistoryItem: item } });
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <section className="glass-hero p-6 sm:p-8 lg:p-10">
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-2.5">
            <span className="glass-pill inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-[0.08em] text-[#CBD5E1]">
              <span className="w-2 h-2 rounded-full bg-[#FF1244]" />
              Saved Locally ({history.length})
            </span>
            <h1 className="text-3xl sm:text-5xl text-[#F1F5F9]">
              Analysis History
            </h1>
            <p className="text-sm sm:text-base text-[#CBD5E1] max-w-2xl leading-relaxed">
              Your previous sentiment checks are stored locally in this browser.
              Click or drag any card to flip for full class probabilities.
            </p>
          </div>

          {history.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <HoldButton
                size="sm"
                radius={14}
                holdTime={700}
                fillColor="#2563eb"
                doneLabel="Exported"
                onHold={() => downloadHistory(history, "csv")}
                onTap={() => downloadHistory(history, "csv")}
              >
                Export CSV
              </HoldButton>
              <HoldButton
                size="sm"
                radius={14}
                holdTime={700}
                fillColor="#2563eb"
                doneLabel="Exported"
                onHold={() => downloadHistory(history, "json")}
                onTap={() => downloadHistory(history, "json")}
              >
                Export JSON
              </HoldButton>
              <HoldButton
                size="sm"
                radius={14}
                holdTime={1000}
                fillColor="#dc3745"
                doneLabel="Cleared"
                onHold={() => onClearHistory?.()}
              >
                Hold to clear
              </HoldButton>
            </div>
          )}
        </div>
      </section>

      {history.length === 0 ? (
        <section className="editorial-card p-8 sm:p-12 text-center space-y-4">
          <p className="text-base sm:text-lg font-semibold text-[#F1F5F9]">
            No saved analyses yet
          </p>
          <p className="text-xs sm:text-sm text-[#94A3B8] max-w-md mx-auto">
            Analyze any comment on the main page and it will appear here
            automatically, even after refreshing the page.
          </p>
          <div className="pt-1">
            <Link
              to="/"
              className="inline-flex items-center justify-center px-5 min-h-[44px] rounded-full bg-[#FF1244] hover:bg-[#e00f3c] text-white text-sm font-medium transition-colors"
            >
              Go to Analyzer
            </Link>
          </div>
        </section>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
          {history.map((item) => {
            const probs = item.result?.probabilities || {};
            const posPct = Math.round((probs.Positive ?? probs.positive ?? 0) * 100);
            const neuPct = Math.round((probs.Neutral ?? probs.neutral ?? 0) * 100);
            const negPct = Math.round((probs.Negative ?? probs.negative ?? 0) * 100);
            const hintLabel =
              typeof item.hint === "string"
                ? item.hint
                : item.hint?.platform || item.hint?.group || "General";

            return (
              <div key={item.id} className="flex flex-col gap-2">
                <FlipCard
                  width={480}
                  height={210}
                  radius={16}
                  background="#121722"
                  color="#F1F5F9"
                  glareOpacity={0.18}
                  tiltMax={10}
                  hoverScale={1.02}
                  shadowOpacity={0.35}
                  className="w-full"
                  ariaLabel={`Saved check: ${item.result?.label || "Unknown"} ${(
                    (item.result?.confidence ?? 0) * 100
                  ).toFixed(0)}%. Click or drag to flip for breakdown.`}
                  front={
                    <div className="h-full p-4 flex flex-col justify-between border border-white/10 rounded-[16px]">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <SentimentBadge label={item.result?.label} />
                          <span className="font-mono text-xs text-[#94A3B8]">
                            {((item.result?.confidence ?? 0) * 100).toFixed(0)}%
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-[#E2E8F0] line-clamp-3 leading-relaxed">
                          {item.text}
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#64748B] pt-2 border-t border-white/5">
                        <span className="truncate">
                          {hintLabel}
                          {item.createdAt ? ` · ${formatTime(item.createdAt)}` : ""}
                        </span>
                        <span className="text-[#94A3B8] shrink-0">Flip ↻</span>
                      </div>
                    </div>
                  }
                  back={
                    <div className="h-full p-4 flex flex-col justify-between border border-white/15 rounded-[16px] bg-[#161D2B]">
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8]">
                          <span>PROBABILITIES</span>
                          <span>{item.latencyMs ?? "—"} ms</span>
                        </div>
                        <div className="space-y-2 text-[11px] font-mono">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#4ADE80]">POS</span>
                            <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full bg-[#22C55E]"
                                style={{ width: `${posPct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right text-[#E2E8F0]">
                              {posPct}%
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#FBBF24]">NEU</span>
                            <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full bg-[#F59E0B]"
                                style={{ width: `${neuPct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right text-[#E2E8F0]">
                              {neuPct}%
                            </span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#FB7185]">NEG</span>
                            <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                              <div
                                className="h-full bg-[#FF1244]"
                                style={{ width: `${negPct}%` }}
                              />
                            </div>
                            <span className="w-8 text-right text-[#E2E8F0]">
                              {negPct}%
                            </span>
                          </div>
                        </div>
                      </div>
                      <p className="text-[11px] font-mono text-[#94A3B8] truncate pt-2 border-t border-white/10">
                        {item.result?.baseline
                          ? `TF-IDF: ${item.result.baseline.label} (${(
                              item.result.baseline.confidence * 100
                            ).toFixed(0)}%)`
                          : "Click to flip back"}
                      </p>
                    </div>
                  }
                />
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleLoadInAnalyzer(item)}
                    className="flex-1 min-h-[38px] px-3 rounded-xl bg-white/[0.06] hover:bg-[#FF1244] border border-white/10 hover:border-[#FF1244] text-xs font-medium text-[#F1F5F9] transition-colors"
                  >
                    Load in analyzer
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveItem?.(item.id)}
                    aria-label="Delete saved analysis"
                    className="min-h-[38px] px-3 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs font-mono text-[#94A3B8] hover:text-[#FB7185] transition-colors"
                  >
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
}
