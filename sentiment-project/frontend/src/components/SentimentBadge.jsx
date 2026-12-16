/**
 * Semantic sentiment styling with accessible icons + labels (never color alone).
 */
export const SENTIMENT_STYLES = {
  Positive: {
    badge: "bg-[#22C55E]/20 text-[#4ADE80] border-[#22C55E]/45",
    bar: "bg-[#22C55E]",
    chartColor: "#22C55E",
    chartStroke: "#4ADE80",
  },
  Neutral: {
    badge: "bg-[#F59E0B]/20 text-[#FBBF24] border-[#F59E0B]/45",
    bar: "bg-[#F59E0B]",
    chartColor: "#F59E0B",
    chartStroke: "#FBBF24",
  },
  Negative: {
    badge: "bg-[#FF1244]/20 text-[#FB7185] border-[#FF1244]/45",
    bar: "bg-[#FF1244]",
    chartColor: "#FF1244",
    chartStroke: "#FB7185",
  },
};

function SentimentIcon({ label }) {
  if (label === "Positive") {
    return (
      <svg
        className="w-3.5 h-3.5 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M3 8.5 6.5 12 13 4.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (label === "Negative") {
    return (
      <svg
        className="w-3.5 h-3.5 shrink-0"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        aria-hidden="true"
      >
        <path d="M8 4.5v4.5M8 11.5h.01" strokeLinecap="round" />
        <circle cx="8" cy="8" r="6.25" strokeWidth="1.5" />
      </svg>
    );
  }
  return (
    <svg
      className="w-3.5 h-3.5 shrink-0"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
    >
      <path d="M4 8h8" strokeLinecap="round" />
    </svg>
  );
}

export function SentimentBadge({ label, size = "sm" }) {
  const style = SENTIMENT_STYLES[label] || SENTIMENT_STYLES.Neutral;
  const sizeClass =
    size === "lg"
      ? "px-3.5 py-1.5 text-xs font-semibold tracking-[0.06em]"
      : "px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.05em]";

  return (
    <span
      className={`inline-flex items-center gap-1.5 uppercase rounded-full border ${sizeClass} ${style.badge}`}
    >
      <SentimentIcon label={label} />
      <span>{label || "Skipped"}</span>
    </span>
  );
}
