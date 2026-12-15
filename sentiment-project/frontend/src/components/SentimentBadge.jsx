/**
 * Semantic sentiment styling built around ColorHunt palette:
 *   Positive -> #9FED72 (Lime Green)
 *   Neutral  -> #FFA97B (Warm Peach)
 *   Negative -> #E00000 (Crimson Red)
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
    badge: "bg-[#EF4444]/20 text-[#F87171] border-[#EF4444]/45",
    bar: "bg-[#EF4444]",
    chartColor: "#EF4444",
    chartStroke: "#F87171",
  },
};

export function SentimentBadge({ label, size = "sm" }) {
  const style = SENTIMENT_STYLES[label] || SENTIMENT_STYLES.Neutral;
  const sizeClass =
    size === "lg"
      ? "px-3.5 py-1 text-xs font-semibold tracking-[0.06em]"
      : "px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.05em]";

  return (
    <span
      className={`inline-flex items-center uppercase rounded-full border ${sizeClass} ${style.badge}`}
    >
      {label || "Skipped"}
    </span>
  );
}
