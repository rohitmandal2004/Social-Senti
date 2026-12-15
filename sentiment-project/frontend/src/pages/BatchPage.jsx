import { useRef, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { predictBatchCsv } from "../api";
import ActionButton from "../components/ActionButton";
import BackendErrorBanner from "../components/BackendErrorBanner";
import PillButton from "../components/PillButton";
import { PlatformLogo } from "../components/PlatformLogo";
import { SENTIMENT_STYLES, SentimentBadge } from "../components/SentimentBadge";

const SAMPLE_CSV_ROWS = [
  "text,platform",
  '"Worked first try, clearest walkthrough on this topic!",YouTube',
  '"What song is playing during the intro montage at 0:42?",YouTube',
  '"@user Your latest patch wiped my saved presets and keeps crashing",Twitter',
  '"Conference livestream starts at 10am UTC tomorrow.",Twitter',
  '"The build quality on our replacement unit was honestly not good.",Facebook',
  '"Love the color palette and framing in this shot 😍",Instagram',
  '"Solid benchmark comparison, matched our local numbers on Linux.",Reddit',
].join("\n");

const UPLOAD_LOGO_PLATFORMS = [
  "YouTube",
  "Twitter",
  "Facebook",
  "Instagram",
  "Reddit",
];

function escapeCsvCell(value) {
  const str = value == null ? "" : String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export default function BatchPage({ onApiStatusChange }) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [backendDownMsg, setBackendDownMsg] = useState("");
  const [batchResult, setBatchResult] = useState(null);
  const [sentimentFilter, setSentimentFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  async function processFile(file) {
    if (!file) return;
    setSelectedFile(file);
    setLoading(true);
    setErrorMsg("");
    setBackendDownMsg("");

    try {
      const res = await predictBatchCsv(file);
      setBatchResult(res);
      onApiStatusChange?.(true);
    } catch (err) {
      if (err.isBackendDown) {
        setBackendDownMsg(err.message);
        setErrorMsg("");
        onApiStatusChange?.(false);
      } else {
        setErrorMsg(err.message || "Failed to score CSV file.");
        setBatchResult(null);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) processFile(file);
  }

  function handleDownloadSampleCsv() {
    const blob = new Blob([SAMPLE_CSV_ROWS], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sample_social_comments.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  function handleDownloadResultsCsv() {
    if (!batchResult) return;
    const headers = [
      "row",
      ...(batchResult.has_platform ? ["platform"] : []),
      "text",
      "cleaned_text",
      "predicted_sentiment",
      "confidence",
      "low_confidence",
      "prob_negative",
      "prob_neutral",
      "prob_positive",
    ];
    const lines = [headers.join(",")];

    for (const item of batchResult.predictions) {
      const rowCells = [
        item.row,
        ...(batchResult.has_platform ? [item.platform || ""] : []),
        item.text,
        item.cleaned_text,
        item.label || "SKIPPED",
        item.confidence != null ? item.confidence : "",
        item.low_confidence,
        item.probabilities?.Negative ?? "",
        item.probabilities?.Neutral ?? "",
        item.probabilities?.Positive ?? "",
      ];
      lines.push(rowCells.map(escapeCsvCell).join(","));
    }

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sentiment_batch_predictions.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const classChartData = batchResult
    ? ["Negative", "Neutral", "Positive"].map((cls) => ({
        sentiment: cls,
        count: batchResult.counts_per_class?.[cls] ?? 0,
        fill: SENTIMENT_STYLES[cls].chartColor,
        stroke: SENTIMENT_STYLES[cls].chartStroke,
      }))
    : [];

  const platformChartData =
    batchResult?.has_platform && batchResult.counts_per_platform
      ? Object.entries(batchResult.counts_per_platform).map(
          ([platform, counts]) => ({
            platform,
            Negative: counts.Negative || 0,
            Neutral: counts.Neutral || 0,
            Positive: counts.Positive || 0,
            total: counts.total || 0,
          })
        )
      : [];

  const axisColor = "#94A3B8";
  const gridColor = "rgba(148, 163, 184, 0.14)";
  const chartTooltipStyle = {
    backgroundColor: "rgba(15, 23, 42, 0.95)",
    borderColor: "rgba(148, 163, 184, 0.28)",
    borderRadius: "12px",
    fontSize: "12px",
    color: "#F1F5F9",
    boxShadow: "0 12px 28px -8px rgba(0, 0, 0, 0.72)",
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredPredictions = batchResult
    ? batchResult.predictions.filter((item) => {
        if (sentimentFilter === "LOW_CONF" && !item.low_confidence) {
          return false;
        }
        if (
          sentimentFilter !== "ALL" &&
          sentimentFilter !== "LOW_CONF" &&
          item.label !== sentimentFilter
        ) {
          return false;
        }
        if (normalizedQuery) {
          const haystack = `${item.text || ""} ${item.cleaned_text || ""} ${
            item.platform || ""
          }`.toLowerCase();
          if (!haystack.includes(normalizedQuery)) return false;
        }
        return true;
      })
    : [];

  return (
    <div className="space-y-6 sm:space-y-8 lg:space-y-10">
      {/* Floating Rounded Glassmorphic Hero */}
      <section className="glass-hero p-6 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="hero-dot-grid absolute inset-0 pointer-events-none opacity-65"
        />
        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-5">
          <div className="space-y-3">
            <span className="glass-pill inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-[0.08em] text-[#CBD5E1]">
              <span className="w-2 h-2 rounded-full bg-[#9FED72] ring-2 ring-[#54B81E]/50" />
              Bulk Scoring (Up to 500 Rows)
            </span>
            <h1 className="text-3xl sm:text-5xl lg:text-[52px] text-[#F1F5F9]">
              Batch CSV Analysis
            </h1>
            <p className="text-sm sm:text-base text-[#CBD5E1] max-w-2xl leading-relaxed">
              Upload any UTF-8 CSV containing a{" "}
              <code className="glass-well font-mono text-xs px-1.5 py-0.5 rounded text-[#F1F5F9]">
                text
              </code>{" "}
              column and an optional{" "}
              <code className="glass-well font-mono text-xs px-1.5 py-0.5 rounded text-[#F1F5F9]">
                platform
              </code>{" "}
              column for cross-platform breakdowns.
            </p>
          </div>

          <PillButton
            size="sm"
            onClick={handleDownloadSampleCsv}
            className="w-full sm:w-auto shrink-0"
          >
            Download Sample CSV
          </PillButton>
        </div>
      </section>

      {backendDownMsg && (
        <BackendErrorBanner
          message={backendDownMsg}
          onRetry={() => selectedFile && processFile(selectedFile)}
        />
      )}

      {/* Drag & Drop CSV Upload Box */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
        className={`editorial-card p-6 sm:p-10 text-center cursor-pointer transition-colors ${
          dragActive
            ? "border-[#E00000] bg-[#FFA97B]/25"
            : "hover:border-[#E00000]/45"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,text/csv"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) processFile(f);
            e.target.value = "";
          }}
        />
        <div className="max-w-md mx-auto space-y-3">
          <div className="glass-pill w-11 h-11 mx-auto rounded-2xl flex items-center justify-center">
            <svg
              className="w-5 h-5 text-[#E00000]"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 14.5v1a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
          <p className="text-sm font-semibold text-[#F1F5F9]">
            {loading
              ? `Scoring ${selectedFile?.name || "CSV"}...`
              : "Drop a CSV file here, or tap to browse"}
          </p>
          <p className="text-xs text-[#94A3B8]">
            UTF-8 CSV · Required: <span className="font-mono">text</span> ·
            Optional: <span className="font-mono">platform</span> · Max 500 rows
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            {UPLOAD_LOGO_PLATFORMS.map((plat) => (
              <span
                key={plat}
                className="glass-pill inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] text-[#CBD5E1]"
              >
                <PlatformLogo
                  platform={plat}
                  className="w-4 h-4 shrink-0"
                  idSuffix={`batch-hint-${plat}`}
                />
                <span>{plat}</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#E00000]/35 bg-[#EF4444]/15 px-4 py-3 text-sm font-medium text-[#F87171]">
          {errorMsg}
        </div>
      )}

      {batchResult && (
        <div className="space-y-6 sm:space-y-8 animate-fade-up">
          {/* Responsive KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            <div className="editorial-card p-4">
              <p className="text-[11px] font-mono uppercase text-[#94A3B8]">
                Total Rows
              </p>
              <p className="text-xl font-mono font-semibold mt-1 text-[#F1F5F9]">
                {batchResult.total_rows}
              </p>
            </div>
            <div className="editorial-card p-4">
              <p className="text-[11px] font-mono uppercase text-[#94A3B8]">
                Analyzed
              </p>
              <p className="text-xl font-mono font-semibold mt-1 text-[#F1F5F9]">
                {batchResult.analyzed_rows}
              </p>
            </div>
            {["Positive", "Neutral", "Negative"].map((cls) => {
              const accent =
                cls === "Positive"
                  ? "card-sage border-t-[3px] border-t-[#58B922]"
                  : cls === "Neutral"
                  ? "card-peach border-t-[3px] border-t-[#E6824C]"
                  : "card-crimson border-t-[3px] border-t-[#E00000]";
              return (
                <div key={cls} className={`editorial-card p-4 ${accent}`}>
                  <p className="text-[11px] font-mono uppercase text-[#94A3B8]">
                    {cls}
                  </p>
                  <p className="text-xl font-mono font-semibold mt-1 text-[#F1F5F9]">
                    {batchResult.counts_per_class?.[cls] ?? 0}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Charts */}
          <div
            className={`grid grid-cols-1 ${
              platformChartData.length > 0 ? "md:grid-cols-2" : ""
            } gap-5 sm:gap-6`}
          >
            <div className="editorial-card p-4 sm:p-6 space-y-4">
              <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
                Predicted Class Counts
              </h2>
              <div className="h-60 sm:h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={classChartData}>
                    <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                    <XAxis
                      dataKey="sentiment"
                      tick={{ fill: axisColor, fontSize: 12 }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: axisColor, fontSize: 12 }}
                    />
                    <Tooltip
                      contentStyle={chartTooltipStyle}
                      labelStyle={{ color: "#CBD5E1", fontWeight: 600 }}
                      cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                    />
                    <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                      {classChartData.map((entry) => (
                        <Cell
                          key={entry.sentiment}
                          fill={entry.fill}
                          stroke={entry.stroke}
                          strokeWidth={1}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {platformChartData.length > 0 && (
              <div className="editorial-card p-4 sm:p-6 space-y-4">
                <div className="space-y-2">
                  <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
                    Sentiment by Platform Column
                  </h2>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {platformChartData.map((p) => (
                      <span
                        key={p.platform}
                        className="glass-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono text-[#F1F5F9]"
                      >
                        <PlatformLogo
                          platform={p.platform}
                          className="w-4 h-4 shrink-0"
                          idSuffix={`chart-plat-${p.platform}`}
                        />
                        <span>
                          {p.platform} ({p.total})
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
                <div className="h-60 sm:h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={platformChartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                      <XAxis
                        dataKey="platform"
                        tick={{ fill: axisColor, fontSize: 11 }}
                      />
                      <YAxis
                        allowDecimals={false}
                        tick={{ fill: axisColor, fontSize: 12 }}
                      />
                      <Tooltip
                        contentStyle={chartTooltipStyle}
                        labelStyle={{ color: "#CBD5E1", fontWeight: 600 }}
                        cursor={{ fill: "rgba(148, 163, 184, 0.08)" }}
                      />
                      <Legend wrapperStyle={{ fontSize: "12px" }} />
                      <Bar
                        dataKey="Negative"
                        stackId="a"
                        fill={SENTIMENT_STYLES.Negative.chartColor}
                      />
                      <Bar
                        dataKey="Neutral"
                        stackId="a"
                        fill={SENTIMENT_STYLES.Neutral.chartColor}
                      />
                      <Bar
                        dataKey="Positive"
                        stackId="a"
                        fill={SENTIMENT_STYLES.Positive.chartColor}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}
          </div>

          {/* Row-Level Results */}
          <div className="editorial-card overflow-hidden">
            <div className="p-4 sm:p-5 sm:px-6 border-b border-slate-700/60 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
                    Row-Level Predictions
                  </h2>
                  <p className="text-xs text-[#94A3B8]">
                    Showing {filteredPredictions.length} of{" "}
                    {batchResult.predictions.length} uploaded rows
                  </p>
                </div>
                <ActionButton
                  type="button"
                  label="Download Results CSV"
                  activeLabel="Downloading..."
                  onClick={handleDownloadResultsCsv}
                  className="w-full sm:w-auto"
                />
              </div>

              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { key: "ALL", label: "All" },
                    { key: "Positive", label: "Positive" },
                    { key: "Neutral", label: "Neutral" },
                    { key: "Negative", label: "Negative" },
                    { key: "LOW_CONF", label: "Unsure (<50%)" },
                  ].map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setSentimentFilter(f.key)}
                      className={`px-3 py-1 rounded-full text-xs font-mono transition-colors ${
                        sentimentFilter === f.key
                          ? "glass-droplet-pill text-white font-semibold"
                          : "glass-pill text-[#CBD5E1] hover:text-white"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>

                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search comments or platform..."
                  className="glass-well w-full md:w-64 rounded-full px-3.5 py-1.5 text-xs text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#E00000]/30"
                />
              </div>
            </div>

            {/* Mobile Card View (< 768px) */}
            <div className="md:hidden divide-y divide-[#FFA97B]/35 max-h-[560px] overflow-y-auto">
              {filteredPredictions.map((item) => (
                <div key={item.row} className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs text-[#94A3B8]">
                        #{item.row}
                      </span>
                      {batchResult.has_platform && item.platform && (
                        <span className="glass-pill inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-medium text-[#F1F5F9]">
                          <PlatformLogo
                            platform={item.platform}
                            className="w-[18px] h-[18px] shrink-0"
                            idSuffix={`mob-row-${item.row}`}
                          />
                          <span>{item.platform}</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <SentimentBadge label={item.label} />
                      <span className="font-mono text-xs text-[#94A3B8]">
                        {item.confidence != null
                          ? `${(item.confidence * 100).toFixed(1)}%`
                          : item.note || "Skipped"}
                      </span>
                    </div>
                  </div>
                  <p className="text-xs sm:text-sm text-[#F1F5F9] leading-relaxed">
                    {item.text}
                  </p>
                  {item.cleaned_text && (
                    <p className="glass-well font-mono text-[11px] text-[#CBD5E1] px-2.5 py-1.5 rounded-lg break-words">
                      {item.cleaned_text}
                    </p>
                  )}
                </div>
              ))}
            </div>

            {/* Tablet & Desktop Table View (768px+) */}
            <div className="hidden md:block overflow-x-auto max-h-[540px]">
              <table className="w-full text-left border-collapse text-xs lg:text-sm">
                <thead className="sticky top-0 bg-[#1E293B]/90 backdrop-blur-md border-b border-slate-700/70 font-mono text-[11px] uppercase tracking-[0.05em] text-[#94A3B8]">
                  <tr>
                    <th className="py-3 px-4">#</th>
                    {batchResult.has_platform && (
                      <th className="py-3 px-4">Platform</th>
                    )}
                    <th className="py-3 px-4">Comment Text</th>
                    <th className="py-3 px-4">Cleaned Tokens</th>
                    <th className="py-3 px-4">Sentiment</th>
                    <th className="py-3 px-4 text-right">Confidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFA97B]/30">
                  {filteredPredictions.map((item) => (
                    <tr key={item.row} className="hover:bg-[#FFA97B]/15">
                      <td className="py-3 px-4 font-mono text-xs text-[#94A3B8]">
                        {item.row}
                      </td>
                      {batchResult.has_platform && (
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1.5 font-mono text-xs text-[#F1F5F9]">
                            <PlatformLogo
                              platform={item.platform}
                              className="w-[18px] h-[18px] shrink-0"
                              idSuffix={`tbl-row-${item.row}`}
                            />
                            <span>{item.platform}</span>
                          </span>
                        </td>
                      )}
                      <td className="py-3 px-4 max-w-sm lg:max-w-md text-[#F1F5F9]">
                        {item.text}
                      </td>
                      <td className="py-3 px-4 max-w-xs font-mono text-xs text-[#94A3B8] break-words">
                        {item.cleaned_text || "—"}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <SentimentBadge label={item.label} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs text-[#F1F5F9] whitespace-nowrap">
                        {item.confidence != null
                          ? `${(item.confidence * 100).toFixed(1)}%`
                          : item.note || "Skipped"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
