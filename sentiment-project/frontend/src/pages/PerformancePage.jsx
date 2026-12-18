import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  fetchCrossPlatformOptional,
  fetchMetrics,
  fetchMisclassified,
  getArtifactUrl,
} from "../api";
import BackendErrorBanner from "../components/BackendErrorBanner";
import HoldButton from "../components/HoldButton";
import InfoTooltip from "../components/InfoTooltip";
import {
  PlatformChip,
  PlatformLogo,
  PythonLogo,
  TensorFlowLogo,
} from "../components/PlatformLogo";
import { SENTIMENT_STYLES, SentimentBadge } from "../components/SentimentBadge";

/**
 * Interpolate confusion matrix cells across the ColorHunt palette:
 *   Low  -> #FFECCB (Cream)
 *   Mid  -> #FFA97B (Peach)
 *   High -> #E00000 (Crimson)
 */
function getHeatmapCellStyle(ratio) {
  const t = Math.max(0, Math.min(1, ratio));
  if (t < 0.45) {
    const k = t / 0.45;
    const r = Math.round(17 + (146 - 17) * k);
    const g = Math.round(24 + (64 - 24) * k);
    const b = Math.round(39 + (14 - 39) * k);
    return {
      backgroundColor: `rgba(${r}, ${g}, ${b}, 0.92)`,
      color: "#E2E8F0",
    };
  }
  const k = (t - 0.45) / 0.55;
  const r = Math.round(146 + (220 - 146) * k);
  const g = Math.round(64 + (38 - 64) * k);
  const b = Math.round(14 + (38 - 14) * k);
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.94)`,
    color: "#FFFFFF",
  };
}

export default function PerformancePage({ onApiStatusChange }) {
  const [metrics, setMetrics] = useState(null);
  const [misclassified, setMisclassified] = useState([]);
  const [crossPlatform, setCrossPlatform] = useState(null);
  const [cmMode, setCmMode] = useState("counts");
  const [cmPairFilter, setCmPairFilter] = useState(null);
  const [platformFilter, setPlatformFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [timedOut, setTimedOut] = useState(false);
  const [backendDownMsg, setBackendDownMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const loadAll = useCallback(async () => {
    setLoading(true);
    setTimedOut(false);
    setBackendDownMsg("");
    setErrorMsg("");

    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error("TIMEOUT")), 15000)
    );

    try {
      const [metricsRes, misRes, crossRes] = await Promise.race([
        Promise.all([
          fetchMetrics(),
          fetchMisclassified(),
          fetchCrossPlatformOptional(),
        ]),
        timeoutPromise,
      ]);
      setMetrics(metricsRes);
      setMisclassified(misRes?.items || []);
      setCrossPlatform(crossRes);
      onApiStatusChange?.(true);
    } catch (err) {
      if (err?.message === "TIMEOUT") {
        setTimedOut(true);
        setErrorMsg(
          "The analytics service is taking longer than expected to wake up. Please try again in a moment."
        );
      } else if (err.isBackendDown) {
        setBackendDownMsg(err.message);
        onApiStatusChange?.(false);
      } else {
        setErrorMsg(
          "Unable to load evaluation metrics right now. Please try again."
        );
      }
    } finally {
      setLoading(false);
    }
  }, [onApiStatusChange]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loading) {
    return (
      <div
        className="space-y-6 sm:space-y-8"
        aria-busy="true"
        aria-label="Loading model performance"
      >
        <div className="editorial-card p-4 sm:p-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] animate-pulse shrink-0" />
            <p className="text-sm text-[#E2E8F0]">
              Starting analytics service. This can take a few seconds.
            </p>
          </div>
          <span className="text-xs font-mono text-[#A3B3C6] hidden sm:inline">
            Fetching metrics
          </span>
        </div>

        {/* Hero Skeleton */}
        <div className="glass-hero p-6 sm:p-8 lg:p-10 space-y-4">
          <div className="h-6 w-52 rounded-full skeleton-pulse" />
          <div className="h-10 sm:h-12 w-2/3 rounded-xl skeleton-pulse" />
          <div className="h-4 w-full max-w-xl rounded-full skeleton-pulse" />
          <div className="flex flex-wrap gap-2 pt-2">
            <div className="h-7 w-28 rounded-full skeleton-pulse" />
            <div className="h-7 w-28 rounded-full skeleton-pulse" />
            <div className="h-7 w-28 rounded-full skeleton-pulse" />
            <div className="h-7 w-28 rounded-full skeleton-pulse" />
          </div>
        </div>

        {/* 4 KPI Skeleton Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
          {[0, 1, 2, 3].map((k) => (
            <div key={k} className="editorial-card p-4 sm:p-5 space-y-3">
              <div className="h-3.5 w-28 rounded-full skeleton-pulse" />
              <div className="h-8 w-24 rounded-lg skeleton-pulse" />
              <div className="h-3 w-36 rounded-full skeleton-pulse" />
            </div>
          ))}
        </div>

        {/* 2 Chart Skeleton Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
          <div className="lg:col-span-6 editorial-card p-5 sm:p-6 space-y-4">
            <div className="h-6 w-44 rounded-lg skeleton-pulse" />
            <div className="h-64 w-full rounded-xl skeleton-pulse" />
          </div>
          <div className="lg:col-span-6 editorial-card p-5 sm:p-6 space-y-4">
            <div className="h-6 w-48 rounded-lg skeleton-pulse" />
            <div className="h-64 w-full rounded-xl skeleton-pulse" />
          </div>
        </div>
      </div>
    );
  }

  if (backendDownMsg) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl sm:text-4xl lg:text-5xl text-[#F1F5F9]">
          Model Performance
        </h1>
        <BackendErrorBanner message={backendDownMsg} onRetry={loadAll} />
      </div>
    );
  }

  if (errorMsg || !metrics) {
    return (
      <div className="space-y-6">
        <h1 className="text-3xl sm:text-4xl lg:text-5xl text-[#F1F5F9]">
          Model Performance
        </h1>
        <div className="editorial-card p-6 space-y-4">
          <p className="text-sm text-[#FB7185]">
            {errorMsg || "Evaluation metrics are currently unavailable."}
          </p>
          {timedOut && (
            <p className="text-xs text-[#A3B3C6]">
              Cold starts on free hosting can take up to 30 seconds on the first request.
            </p>
          )}
          <HoldButton
            size="sm"
            radius={14}
            holdTime={700}
            fillColor="#2563eb"
            doneLabel="Retrying..."
            onHold={loadAll}
            onTap={loadAll}
          >
            Retry
          </HoldButton>
        </div>
      </div>
    );
  }

  const compositionData = Object.entries(
    metrics.platform_label_counts || {}
  ).map(([platform, counts]) => ({
    platform,
    Negative: counts.Negative || 0,
    Neutral: counts.Neutral || 0,
    Positive: counts.Positive || 0,
    total: counts.total || 0,
  }));

  const cmLabels = metrics.confusion_matrix?.labels || [
    "Negative",
    "Neutral",
    "Positive",
  ];
  const cmRaw = metrics.confusion_matrix?.raw || [];
  const cmNorm = metrics.confusion_matrix?.normalized || [];
  const maxRawCell = Math.max(1, ...cmRaw.flat());

  const misPlatforms = [
    "ALL",
    ...Array.from(new Set(misclassified.map((m) => m.platform).filter(Boolean))),
  ];
  const filteredMisclassified = misclassified.filter((m) => {
    const platOk = platformFilter === "ALL" || m.platform === platformFilter;
    const pairOk =
      !cmPairFilter ||
      (m.true === cmPairFilter.trueLabel &&
        m.predicted === cmPairFilter.predLabel);
    return platOk && pairOk;
  });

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
  const baseline = metrics.baseline || {};
  const baselineWins =
    typeof baseline.macro_f1 === "number" && baseline.macro_f1 > metrics.macro_f1;

  const modelComparisonRows = [
    {
      key: "lstm",
      name: `TensorFlow LSTM (20k unigram vocab, MAXLEN=${metrics.maxlen})`,
      logo: <TensorFlowLogo className="w-5 h-5 shrink-0" />,
      accuracy: metrics.accuracy,
      macro_f1: metrics.macro_f1,
      weighted_f1: metrics.weighted_f1,
      per_class: metrics.per_class,
    },
    {
      key: "baseline",
      name: baseline.model || "TF-IDF (1-2 grams, 30k) + LogisticRegression",
      logo: <PythonLogo className="w-5 h-5 shrink-0" />,
      accuracy: baseline.accuracy || 0,
      macro_f1: baseline.macro_f1 || 0,
      weighted_f1: baseline.weighted_f1 || 0,
      per_class: baseline.per_class || {},
    },
  ];

  return (
    <div className="space-y-6 sm:space-y-8 lg:space-y-10">
      {/* Floating Rounded Glassmorphic Hero */}
      <section className="glass-hero p-6 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="hero-dot-grid absolute inset-0 pointer-events-none opacity-65"
        />
        <div className="relative z-10 space-y-3.5 sm:space-y-4">
          <span className="glass-pill inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-[0.08em] text-[#CBD5E1]">
            <span className="w-2 h-2 rounded-full bg-[#FFA97B] ring-2 ring-[#E00000]/45" />
            Held-Out Evaluation ({metrics.splits?.test?.toLocaleString()} Test Rows)
          </span>
          <h1 className="text-3xl sm:text-5xl lg:text-[52px] text-[#F1F5F9]">
            Model Performance &amp; Diagnostics
          </h1>
          <p className="text-sm sm:text-base text-[#CBD5E1] max-w-2xl leading-relaxed">
            Every figure below is served directly from{" "}
            <code className="glass-well font-mono text-xs px-1.5 py-0.5 rounded text-[#F1F5F9]">
              ml/artifacts/metrics.json
            </code>{" "}
            and held-out evaluation splits stratified on{" "}
            <span className="font-mono text-xs">platform + label</span>.
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-2">
            {(metrics.sources_used || []).map((src) => (
              <span
                key={src.platform}
                className="glass-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-[#F1F5F9]"
              >
                <PlatformLogo
                  platform={src.platform}
                  className="w-[18px] h-[18px] shrink-0"
                  idSuffix={`perf-src-${src.platform}`}
                />
                <span className="font-semibold">{src.platform}</span>
                <span className="font-mono text-[11px] text-[#94A3B8]">
                  {src.rows_after_cleaning?.toLocaleString()} cleaned
                </span>
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Top KPI Cards with Accessible Tooltips */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        <div className="editorial-card card-crimson p-4 sm:p-5 border-t-[3px] border-t-[#FF1244]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#A3B3C6]">
              LSTM Test Accuracy
            </p>
            <InfoTooltip
              label="Accuracy"
              text="Share of held-out test comments where the predicted label exactly matches the human ground-truth label."
            />
          </div>
          <p className="text-2xl sm:text-3xl font-mono font-semibold mt-1.5 text-[#F1F5F9]">
            {(metrics.accuracy * 100).toFixed(2)}%
          </p>
          <p className="text-xs text-[#A3B3C6] mt-1">
            Majority class: {(metrics.majority_class_rate * 100).toFixed(1)}%
          </p>
        </div>

        <div className="editorial-card card-sage p-4 sm:p-5 border-t-[3px] border-t-[#58B922]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#A3B3C6]">
              LSTM Macro F1
            </p>
            <InfoTooltip
              label="Macro F1"
              text="Unweighted average of F1 scores across Negative, Neutral, and Positive classes so minority classes count equally."
            />
          </div>
          <p className="text-2xl sm:text-3xl font-mono font-semibold mt-1.5 text-[#F1F5F9]">
            {metrics.macro_f1.toFixed(4)}
          </p>
          <p className="text-xs text-[#A3B3C6] mt-1">
            Weighted F1: {metrics.weighted_f1.toFixed(4)}
          </p>
        </div>

        <div className="editorial-card card-peach p-4 sm:p-5 border-t-[3px] border-t-[#E6824C]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#A3B3C6]">
              Cleaned Dataset
            </p>
            <InfoTooltip
              label="Corpus Size"
              text="Total deduplicated comments remaining after NLTK cleaning across all trained platforms."
            />
          </div>
          <p className="text-2xl sm:text-3xl font-mono font-semibold mt-1.5 text-[#F1F5F9]">
            {metrics.rows_after_cleaning?.toLocaleString()}
          </p>
          <p className="text-xs text-[#A3B3C6] mt-1">
            From {metrics.rows_before_cleaning?.toLocaleString()} combined rows
          </p>
        </div>

        <div className="editorial-card card-amber p-4 sm:p-5 border-t-[3px] border-t-[#38BDF8]">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#A3B3C6]">
              Train / Val / Test
            </p>
            <InfoTooltip
              label="Data Split"
              text="Stratified 80/20 train-test split with 10% of training held out for validation and early stopping."
            />
          </div>
          <p className="text-base sm:text-lg font-mono font-semibold mt-2 text-[#F1F5F9]">
            {metrics.splits?.train?.toLocaleString()} /{" "}
            {metrics.splits?.val?.toLocaleString()} /{" "}
            {metrics.splits?.test?.toLocaleString()}
          </p>
          <p className="text-xs text-[#A3B3C6] mt-1">
            MAXLEN={metrics.maxlen} · Vocab={metrics.vocab_size?.toLocaleString()}
          </p>
        </div>
      </section>

      {/* Benchmark Comparison Context Note */}
      <div className="editorial-card px-4 sm:px-5 py-3.5 flex items-start gap-3 text-xs sm:text-sm text-[#E2E8F0]">
        <span className="w-2 h-2 rounded-full bg-[#38BDF8] mt-1.5 shrink-0" />
        <p className="leading-relaxed">
          <span className="font-semibold text-white">Benchmark note:</span>{" "}
          Accuracy varies by dataset and language. The sequence model is retained for multilingual and contextual analysis; TF-IDF is shown as a benchmark.
        </p>
      </div>

      {/* Dataset Composition + Confusion Matrix Heatmap */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6">
        <section className="lg:col-span-6 editorial-card p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
                Dataset Composition (Platform &times; Label)
              </h2>
              <p className="text-xs text-[#94A3B8]">
                Cleaned comment distribution across included platforms
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {compositionData.map((d) => (
                <PlatformChip
                  key={d.platform}
                  platform={d.platform}
                  idSuffix={`comp-${d.platform}`}
                  className="!py-0.5 !px-2 !text-[11px]"
                />
              ))}
            </div>
          </div>

          <div className="h-64 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={compositionData}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                <XAxis
                  dataKey="platform"
                  tick={{ fill: axisColor, fontSize: 12 }}
                />
                <YAxis tick={{ fill: axisColor, fontSize: 12 }} />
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
        </section>

        <section className="lg:col-span-6 editorial-card p-4 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
                  Confusion Matrix Heatmap
                </h2>
                <InfoTooltip
                  label="Confusion Matrix"
                  text="Rows show true human labels and columns show predicted labels. Off-diagonal cells are misclassifications; click any off-diagonal cell to filter examples below."
                />
              </div>
              <p className="text-xs text-[#94A3B8]">
                Rows = True sentiment · Columns = LSTM predicted
              </p>
            </div>

            <div className="glass-well inline-flex rounded-full p-0.5">
              <button
                type="button"
                onClick={() => setCmMode("counts")}
                className={`px-3 py-1 rounded-full text-xs font-mono transition-colors ${
                  cmMode === "counts"
                    ? "glass-droplet-pill text-white font-semibold"
                    : "text-[#CBD5E1]"
                }`}
              >
                Counts
              </button>
              <button
                type="button"
                onClick={() => setCmMode("percent")}
                className={`px-3 py-1 rounded-full text-xs font-mono transition-colors ${
                  cmMode === "percent"
                    ? "glass-droplet-pill text-white font-semibold"
                    : "text-[#CBD5E1]"
                }`}
              >
                Percent
              </button>
            </div>
          </div>

          <div className="pt-1">
            <table className="w-full border-collapse table-fixed text-xs">
              <thead>
                <tr>
                  <th className="w-20 sm:w-24 p-1 sm:p-2 text-left font-mono text-[10px] sm:text-[11px] text-[#94A3B8]">
                    True \ Pred
                  </th>
                  {cmLabels.map((lbl) => (
                    <th
                      key={lbl}
                      className="p-1 sm:p-2 text-center font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.04em] text-[#CBD5E1] truncate"
                    >
                      {lbl}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cmLabels.map((rowLabel, i) => (
                  <tr key={rowLabel}>
                    <th className="p-1 sm:p-2 text-left font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.04em] text-[#CBD5E1] truncate">
                      {rowLabel}
                    </th>
                    {cmLabels.map((colLabel, j) => {
                      const countVal = cmRaw[i]?.[j] ?? 0;
                      const normVal = cmNorm[i]?.[j] ?? 0;
                      const ratio =
                        cmMode === "percent" ? normVal : countVal / maxRawCell;
                      const cellStyle = getHeatmapCellStyle(ratio);

                      const isOffDiagonal = rowLabel !== colLabel;
                      const isSelectedPair =
                        cmPairFilter?.trueLabel === rowLabel &&
                        cmPairFilter?.predLabel === colLabel;

                      return (
                        <td key={colLabel} className="p-1 sm:p-1.5">
                          <button
                            type="button"
                            disabled={!isOffDiagonal}
                            title={
                              isOffDiagonal
                                ? `Filter misclassified samples: True ${rowLabel} → Pred ${colLabel}`
                                : "Correct predictions (diagonal)"
                            }
                            onClick={() => {
                              if (!isOffDiagonal) return;
                              setCmPairFilter((prev) =>
                                prev?.trueLabel === rowLabel &&
                                prev?.predLabel === colLabel
                                  ? null
                                  : { trueLabel: rowLabel, predLabel: colLabel }
                              );
                              document
                                .getElementById("misclassified-section")
                                ?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }}
                            style={cellStyle}
                            className={`w-full rounded-xl py-2.5 px-1.5 sm:p-4 text-center font-mono transition-all border shadow-sm ${
                              isSelectedPair
                                ? "border-[#38BDF8] ring-2 ring-[#38BDF8]/50 scale-[0.98]"
                                : "border-slate-700/60"
                            } ${
                              isOffDiagonal
                                ? "cursor-pointer hover:border-slate-400/70"
                                : "cursor-default"
                            }`}
                          >
                            <div className="text-xs sm:text-base font-semibold">
                              {cmMode === "percent"
                                ? `${(normVal * 100).toFixed(1)}%`
                                : countVal.toLocaleString()}
                            </div>
                            <div className="text-[9px] sm:text-[10px] opacity-85 mt-0.5">
                              {cmMode === "percent"
                                ? `${countVal.toLocaleString()}`
                                : `${(normVal * 100).toFixed(1)}%`}
                            </div>
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* LSTM vs TF-IDF Baseline */}
      <section className="editorial-card overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-700/60 space-y-1">
          <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
            LSTM vs. TF-IDF + Logistic Regression Baseline
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Evaluated on the exact same stratified train/test split (
            {metrics.splits?.test?.toLocaleString()} test comments).
            {baselineWins
              ? " Notice that the 30k-feature 1–2 gram TF-IDF linear baseline slightly edges out the 20k-unigram single-layer LSTM on short social posts."
              : ""}
          </p>
        </div>

        {/* Mobile Stack (< 768px) */}
        <div className="md:hidden divide-y divide-[#FFA97B]/35">
          {modelComparisonRows.map((m) => (
            <div key={m.key} className="p-4 space-y-3">
              <div className="flex items-center gap-2 font-medium text-sm text-[#F1F5F9]">
                {m.logo}
                <span>{m.name}</span>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="glass-well rounded-xl p-2.5">
                  <span className="block text-[10px] uppercase text-[#94A3B8]">
                    Accuracy
                  </span>
                  <span className="font-semibold text-[#F1F5F9]">
                    {(m.accuracy * 100).toFixed(2)}%
                  </span>
                </div>
                <div className="glass-well rounded-xl p-2.5">
                  <span className="block text-[10px] uppercase text-[#94A3B8]">
                    Macro F1
                  </span>
                  <span className="font-semibold text-[#F1F5F9]">
                    {m.macro_f1.toFixed(4)}
                  </span>
                </div>
                <div className="glass-well rounded-xl p-2.5">
                  <span className="block text-[10px] uppercase text-[#94A3B8]">
                    Weighted F1
                  </span>
                  <span className="font-semibold text-[#F1F5F9]">
                    {m.weighted_f1.toFixed(4)}
                  </span>
                </div>
              </div>
              <div className="flex items-center justify-between text-xs font-mono text-[#94A3B8]">
                <span>Neg F1: {m.per_class?.Negative?.f1?.toFixed(4)}</span>
                <span>Neu F1: {m.per_class?.Neutral?.f1?.toFixed(4)}</span>
                <span>Pos F1: {m.per_class?.Positive?.f1?.toFixed(4)}</span>
              </div>
            </div>
          ))}
        </div>

        {/* Tablet & Desktop Table (768px+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs lg:text-sm">
            <thead className="bg-[#1E293B]/75 border-b border-slate-700/60 font-mono text-[11px] uppercase tracking-[0.05em] text-[#94A3B8]">
              <tr>
                <th className="py-3 px-5">Model</th>
                <th className="py-3 px-4 text-right">Accuracy</th>
                <th className="py-3 px-4 text-right">Macro F1</th>
                <th className="py-3 px-4 text-right">Weighted F1</th>
                <th className="py-3 px-4 text-right">Neg F1</th>
                <th className="py-3 px-4 text-right">Neu F1</th>
                <th className="py-3 px-5 text-right">Pos F1</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFA97B]/30 font-mono text-xs text-[#F1F5F9]">
              {modelComparisonRows.map((m) => (
                <tr key={m.key}>
                  <td className="py-3.5 px-5 font-sans font-medium text-sm">
                    <div className="flex items-center gap-2">
                      {m.logo}
                      <span>{m.name}</span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {(m.accuracy * 100).toFixed(2)}%
                  </td>
                  <td className="py-3.5 px-4 text-right font-semibold">
                    {m.macro_f1.toFixed(4)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {m.weighted_f1.toFixed(4)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {m.per_class?.Negative?.f1?.toFixed(4)}
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    {m.per_class?.Neutral?.f1?.toFixed(4)}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    {m.per_class?.Positive?.f1?.toFixed(4)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Multi-Model Benchmark & Calibration (v2.0.0) */}
      {Array.isArray(metrics.model_comparison) && metrics.model_comparison.length > 0 && (
        <section className="editorial-card overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-slate-700/60 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
                Multi-Model Benchmark &amp; Calibration ({metrics.model_version || "v2.0.0"})
              </h2>
              <p className="text-xs text-[#94A3B8] mt-1">
                Identical stratified test split ({metrics.splits?.test?.toLocaleString()} comments). ECE &amp; Brier Score measure probability calibration quality.
              </p>
            </div>
            {typeof metrics.ece === "number" && (
              <span className="px-3 py-1 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/30 text-xs font-mono text-[#4ADE80]">
                Champion ECE: {metrics.ece.toFixed(4)}
              </span>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1E293B]/75 border-b border-slate-700/60 font-mono text-[11px] uppercase text-[#94A3B8]">
                <tr>
                  <th className="py-3 px-4">Model</th>
                  <th className="py-3 px-3 text-right">Accuracy</th>
                  <th className="py-3 px-3 text-right">Macro F1</th>
                  <th className="py-3 px-3 text-right">ECE</th>
                  <th className="py-3 px-3 text-right">Brier</th>
                  <th className="py-3 px-4 text-right">Latency (ms)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/40 font-mono text-[#F1F5F9]">
                {metrics.model_comparison.map((row) => (
                  <tr key={row.model}>
                    <td className="py-3 px-4 font-sans font-medium">
                      {row.model}
                      {row.status !== "evaluated" && (
                        <span className="block text-[11px] font-normal text-[#94A3B8] mt-0.5">
                          {row.reason}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {typeof row.accuracy === "number" ? `${(row.accuracy * 100).toFixed(2)}%` : "—"}
                    </td>
                    <td className="py-3 px-3 text-right font-semibold">
                      {typeof row.macro_f1 === "number" ? row.macro_f1.toFixed(4) : "—"}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {typeof row.ece === "number" ? row.ece.toFixed(4) : "—"}
                    </td>
                    <td className="py-3 px-3 text-right">
                      {typeof row.brier_score === "number" ? row.brier_score.toFixed(4) : "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      {typeof row.latency_ms_per_comment === "number" ? row.latency_ms_per_comment.toFixed(3) : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="p-4 sm:p-6 border-t border-slate-700/50 bg-[#0B0E14]/40">
            <p className="text-xs font-mono uppercase tracking-[0.06em] text-[#A3B3C6] mb-3">
              Confidence Reliability Diagram
            </p>
            <img
              src={getArtifactUrl("calibration_curve.png")}
              alt="Confidence reliability diagram comparing calibrated models"
              className="w-full max-w-xl rounded-xl border border-white/10"
              loading="lazy"
            />
          </div>
        </section>
      )}

      {/* Per-Class & Per-Platform Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <section className="editorial-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-700/60 flex items-center justify-between">
            <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
              LSTM Per-Class Metrics
            </h2>
            <TensorFlowLogo className="w-5 h-5" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1E293B]/75 border-b border-slate-700/60 font-mono text-[11px] uppercase text-[#94A3B8]">
                <tr>
                  <th className="py-3 px-3 sm:px-4">Class</th>
                  <th className="py-3 px-2.5 sm:px-4 text-right">Precision</th>
                  <th className="py-3 px-2.5 sm:px-4 text-right">Recall</th>
                  <th className="py-3 px-2.5 sm:px-4 text-right">F1</th>
                  <th className="py-3 px-3 sm:px-4 text-right">Support</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFA97B]/30 font-mono text-[#F1F5F9]">
                {["Negative", "Neutral", "Positive"].map((cls) => {
                  const row = metrics.per_class?.[cls] || {};
                  return (
                    <tr key={cls}>
                      <td className="py-3 px-3 sm:px-4">
                        <SentimentBadge label={cls} />
                      </td>
                      <td className="py-3 px-2.5 sm:px-4 text-right">
                        {row.precision?.toFixed(4)}
                      </td>
                      <td className="py-3 px-2.5 sm:px-4 text-right">
                        {row.recall?.toFixed(4)}
                      </td>
                      <td className="py-3 px-2.5 sm:px-4 text-right font-semibold">
                        {row.f1?.toFixed(4)}
                      </td>
                      <td className="py-3 px-3 sm:px-4 text-right">
                        {row.support?.toLocaleString()}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="editorial-card overflow-hidden">
          <div className="p-4 sm:p-5 border-b border-slate-700/60">
            <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
              Per-Platform Test Breakdown
            </h2>
          </div>

          {/* Mobile Per-Platform Cards (< 640px) */}
          <div className="sm:hidden divide-y divide-[#FFA97B]/35">
            {Object.entries(metrics.per_platform || {}).map(([plat, stats]) => (
              <div key={plat} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2 font-semibold text-sm text-[#F1F5F9]">
                    <PlatformLogo
                      platform={plat}
                      className="w-5 h-5 shrink-0"
                      idSuffix={`mob-perf-${plat}`}
                    />
                    <span>{plat}</span>
                  </div>
                  <span className="font-mono text-xs text-[#94A3B8]">
                    Test N = {stats.test_size?.toLocaleString()}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  <div className="glass-well rounded-xl p-2.5">
                    <span className="block text-[10px] uppercase text-[#94A3B8]">
                      LSTM Acc / F1
                    </span>
                    <span className="font-semibold text-[#F1F5F9]">
                      {(stats.lstm_accuracy * 100).toFixed(2)}% /{" "}
                      {stats.lstm_macro_f1?.toFixed(4)}
                    </span>
                  </div>
                  <div className="glass-well rounded-xl p-2.5">
                    <span className="block text-[10px] uppercase text-[#94A3B8]">
                      Baseline Acc / F1
                    </span>
                    <span className="font-semibold text-[#F1F5F9]">
                      {(stats.baseline_accuracy * 100).toFixed(2)}% /{" "}
                      {stats.baseline_macro_f1?.toFixed(4)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Tablet & Desktop Table (640px+) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="bg-[#1E293B]/75 border-b border-slate-700/60 font-mono text-[11px] uppercase text-[#94A3B8]">
                <tr>
                  <th className="py-3 px-4">Platform</th>
                  <th className="py-3 px-3 text-right">Test N</th>
                  <th className="py-3 px-3 text-right">LSTM Acc</th>
                  <th className="py-3 px-3 text-right">LSTM F1</th>
                  <th className="py-3 px-3 text-right">Base Acc</th>
                  <th className="py-3 px-4 text-right">Base F1</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFA97B]/30 font-mono text-[#F1F5F9]">
                {Object.entries(metrics.per_platform || {}).map(
                  ([plat, stats]) => (
                    <tr key={plat}>
                      <td className="py-3 px-4 font-sans font-semibold text-sm whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <PlatformLogo
                            platform={plat}
                            className="w-5 h-5 shrink-0"
                            idSuffix={`tbl-perf-${plat}`}
                          />
                          <span>{plat}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3 text-right">
                        {stats.test_size?.toLocaleString()}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {(stats.lstm_accuracy * 100).toFixed(2)}%
                      </td>
                      <td className="py-3 px-3 text-right font-semibold">
                        {stats.lstm_macro_f1?.toFixed(4)}
                      </td>
                      <td className="py-3 px-3 text-right">
                        {(stats.baseline_accuracy * 100).toFixed(2)}%
                      </td>
                      <td className="py-3 px-4 text-right">
                        {stats.baseline_macro_f1?.toFixed(4)}
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Epoch Training Curves */}
      <section className="editorial-card p-4 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
              Epoch Training Curves
            </h2>
            <p className="text-xs text-[#94A3B8]">
              EarlyStopping (patience=3, restore_best_weights=True) &amp;
              ReduceLROnPlateau (factor=0.5, patience=1)
            </p>
          </div>
          <a
            href={getArtifactUrl("training_curves.png")}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-mono underline text-[#FB7185] hover:text-[#FF1244]"
          >
            Open PNG Artifact
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="glass-well rounded-2xl p-4 space-y-2">
            <p className="text-xs font-mono uppercase tracking-[0.05em] text-[#CBD5E1]">
              Cross-Entropy Loss
            </p>
            <div className="h-60 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={metrics.history || []}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="trainLossFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#F59E0B" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#F59E0B" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="valLossFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#FF1244" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#FF1244" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="epoch"
                    tickFormatter={(v) => `Ep ${v}`}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    labelStyle={{ color: "#CBD5E1", fontWeight: 600 }}
                    labelFormatter={(v) => `Epoch ${v}`}
                    formatter={(val) => Number(val).toFixed(4)}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", color: "#CBD5E1" }} />
                  <Area
                    type="monotone"
                    dataKey="loss"
                    name="Train Loss"
                    stroke="#F59E0B"
                    strokeWidth={2.6}
                    fill="url(#trainLossFill)"
                    dot={{ r: 4, strokeWidth: 2, fill: "#0D1118" }}
                    activeDot={{ r: 6, strokeWidth: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="val_loss"
                    name="Val Loss"
                    stroke="#FF1244"
                    strokeWidth={2.6}
                    fill="url(#valLossFill)"
                    dot={{ r: 4, strokeWidth: 2, fill: "#0D1118" }}
                    activeDot={{ r: 6, strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-well rounded-2xl p-4 space-y-2">
            <p className="text-xs font-mono uppercase tracking-[0.05em] text-[#CBD5E1]">
              Accuracy
            </p>
            <div className="h-60 sm:h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={metrics.history || []}
                  margin={{ top: 10, right: 12, left: -12, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="trainAccFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#38BDF8" stopOpacity={0.30} />
                      <stop offset="95%" stopColor="#38BDF8" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="valAccFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#22C55E" stopOpacity={0.34} />
                      <stop offset="95%" stopColor="#22C55E" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                  <XAxis
                    dataKey="epoch"
                    tickFormatter={(v) => `Ep ${v}`}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={{ stroke: gridColor }}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 1]}
                    tickFormatter={(v) => `${Math.round(v * 100)}%`}
                    tick={{ fill: axisColor, fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={chartTooltipStyle}
                    labelStyle={{ color: "#CBD5E1", fontWeight: 600 }}
                    labelFormatter={(v) => `Epoch ${v}`}
                    formatter={(val) => `${(Number(val) * 100).toFixed(2)}%`}
                  />
                  <Legend wrapperStyle={{ fontSize: "12px", color: "#CBD5E1" }} />
                  <Area
                    type="monotone"
                    dataKey="accuracy"
                    name="Train Accuracy"
                    stroke="#38BDF8"
                    strokeWidth={2.6}
                    fill="url(#trainAccFill)"
                    dot={{ r: 4, strokeWidth: 2, fill: "#0D1118" }}
                    activeDot={{ r: 6, strokeWidth: 2 }}
                  />
                  <Area
                    type="monotone"
                    dataKey="val_accuracy"
                    name="Val Accuracy"
                    stroke="#22C55E"
                    strokeWidth={2.6}
                    fill="url(#valAccFill)"
                    dot={{ r: 4, strokeWidth: 2, fill: "#0D1118" }}
                    activeDot={{ r: 6, strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </section>

      {/* Cross-Platform Leave-One-Platform-Out Transfer */}
      {crossPlatform?.results?.length > 0 && (
        <section className="editorial-card overflow-hidden">
          <div className="p-4 sm:p-6 border-b border-slate-700/60 space-y-1">
            <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
              Cross-Platform Transfer (Leave-One-Platform-Out)
            </h2>
            <p className="text-xs text-[#94A3B8]">
              Trained strictly on all other platforms and tested zero-shot on
              the held-out platform ({crossPlatform.model}). Compare against
              in-domain Macro F1 ({metrics.baseline?.macro_f1?.toFixed(4)}) to
              see domain shift.
            </p>
          </div>

          {/* Mobile Cards (< 640px) */}
          <div className="sm:hidden divide-y divide-[#FFA97B]/35">
            {crossPlatform.results.map((row) => (
              <div key={row.held_out_platform} className="p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-semibold text-sm text-[#F1F5F9]">
                    <PlatformLogo
                      platform={row.held_out_platform}
                      className="w-5 h-5 shrink-0"
                      idSuffix={`mob-cp-${row.held_out_platform}`}
                    />
                    <span>Held-Out: {row.held_out_platform}</span>
                  </div>
                  <span className="font-mono text-xs text-[#94A3B8]">
                    Test N={row.test_size.toLocaleString()}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#CBD5E1]">
                  <span>Trained on:</span>
                  {row.train_platforms.map((tp) => (
                    <PlatformChip
                      key={tp}
                      platform={tp}
                      idSuffix={`mob-cp-tr-${tp}`}
                      className="!py-0.5 !px-2 !text-[11px]"
                    />
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  <div className="glass-well rounded-xl p-2.5">
                    <span className="block text-[10px] uppercase text-[#94A3B8]">
                      Transfer Acc
                    </span>
                    <span className="font-semibold text-[#F1F5F9]">
                      {(row.accuracy * 100).toFixed(2)}%
                    </span>
                  </div>
                  <div className="glass-well rounded-xl p-2.5">
                    <span className="block text-[10px] uppercase text-[#94A3B8]">
                      Transfer Macro F1
                    </span>
                    <span className="font-semibold text-[#F1F5F9]">
                      {row.macro_f1.toFixed(4)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Tablet & Desktop Table (640px+) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead className="bg-[#1E293B]/75 border-b border-slate-700/60 font-mono text-[11px] uppercase text-[#94A3B8]">
                <tr>
                  <th className="py-3 px-5">Held-Out Platform</th>
                  <th className="py-3 px-4">Trained On</th>
                  <th className="py-3 px-4 text-right">Train N</th>
                  <th className="py-3 px-4 text-right">Test N</th>
                  <th className="py-3 px-4 text-right">Transfer Acc</th>
                  <th className="py-3 px-5 text-right">Transfer Macro F1</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFA97B]/30 font-mono text-xs text-[#F1F5F9]">
                {crossPlatform.results.map((row) => (
                  <tr key={row.held_out_platform}>
                    <td className="py-3.5 px-5 font-sans font-semibold text-sm whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <PlatformLogo
                          platform={row.held_out_platform}
                          className="w-5 h-5 shrink-0"
                          idSuffix={`tbl-cp-${row.held_out_platform}`}
                        />
                        <span>{row.held_out_platform}</span>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-sans">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {row.train_platforms.map((tp) => (
                          <PlatformChip
                            key={tp}
                            platform={tp}
                            idSuffix={`tbl-cp-tr-${row.held_out_platform}-${tp}`}
                            className="!py-0.5 !px-2 !text-xs"
                          />
                        ))}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {row.train_size.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {row.test_size.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {(row.accuracy * 100).toFixed(2)}%
                    </td>
                    <td className="py-3.5 px-5 text-right font-semibold">
                      {row.macro_f1.toFixed(4)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Misclassified Test Samples */}
      <section id="misclassified-section" className="editorial-card overflow-hidden">
        <div className="p-4 sm:p-6 border-b border-slate-700/60 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-bold tracking-tight text-2xl text-[#F1F5F9]">
                Misclassified Test Samples ({filteredMisclassified.length})
              </h2>
              {cmPairFilter && (
                <button
                  type="button"
                  onClick={() => setCmPairFilter(null)}
                  className="glass-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono text-[#38BDF8] border-[#38BDF8]/45 hover:text-white"
                >
                  <span>
                    True: {cmPairFilter.trueLabel} → Pred: {cmPairFilter.predLabel}
                  </span>
                  <span aria-hidden="true">×</span>
                </button>
              )}
            </div>
            <p className="text-xs text-[#94A3B8]">
              Sampled errors from the held-out test split (click any off-diagonal confusion matrix cell above to filter)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {misPlatforms.map((plat) => (
              <button
                key={plat}
                type="button"
                onClick={() => setPlatformFilter(plat)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono transition-colors ${
                  platformFilter === plat
                    ? "glass-droplet-pill text-white font-semibold"
                    : "glass-pill text-[#CBD5E1] hover:text-white"
                }`}
              >
                {plat !== "ALL" && (
                  <PlatformLogo
                    platform={plat}
                    className="w-[18px] h-[18px] shrink-0"
                    idSuffix={`filter-${plat}`}
                  />
                )}
                <span>{plat}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Misclassified Cards (< 768px) */}
        <div className="md:hidden divide-y divide-[#FFA97B]/35 max-h-[560px] overflow-y-auto">
          {filteredMisclassified.map((item, idx) => (
            <div key={`${item.platform}-${idx}`} className="p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-mono font-medium text-[#F1F5F9]">
                  <PlatformLogo
                    platform={item.platform}
                    className="w-[18px] h-[18px] shrink-0"
                    idSuffix={`mob-mis-${idx}`}
                  />
                  <span>{item.platform}</span>
                </span>
                <span className="font-mono text-xs text-[#94A3B8]">
                  Conf: {(item.confidence * 100).toFixed(1)}%
                </span>
              </div>
              <p className="text-xs sm:text-sm text-[#F1F5F9] leading-relaxed">
                {item.text}
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                <span className="text-[#94A3B8]">True:</span>
                <SentimentBadge label={item.true} />
                <span className="text-[#94A3B8] ml-1">Pred:</span>
                <SentimentBadge label={item.predicted} />
              </div>
            </div>
          ))}
        </div>

        {/* Tablet & Desktop Table (768px+) */}
        <div className="hidden md:block overflow-x-auto max-h-[540px]">
          <table className="w-full text-left border-collapse text-xs lg:text-sm">
            <thead className="sticky top-0 bg-[#1E293B]/90 backdrop-blur-md border-b border-slate-700/70 font-mono text-[11px] uppercase text-[#94A3B8]">
              <tr>
                <th className="py-3 px-4">Platform</th>
                <th className="py-3 px-4">Comment Text</th>
                <th className="py-3 px-4">True</th>
                <th className="py-3 px-4">Predicted</th>
                <th className="py-3 px-4 text-right">Confidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFA97B]/30">
              {filteredMisclassified.map((item, idx) => (
                <tr
                  key={`${item.platform}-${idx}`}
                  className="hover:bg-[#FFA97B]/15"
                >
                  <td className="py-3 px-4 font-mono text-xs text-[#F1F5F9] whitespace-nowrap">
                    <span className="inline-flex items-center gap-1.5">
                      <PlatformLogo
                        platform={item.platform}
                        className="w-[18px] h-[18px] shrink-0"
                        idSuffix={`tbl-mis-${idx}`}
                      />
                      <span>{item.platform}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 max-w-md lg:max-w-lg text-[#F1F5F9]">
                    {item.text}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <SentimentBadge label={item.true} />
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <SentimentBadge label={item.predicted} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-xs text-[#F1F5F9] whitespace-nowrap">
                    {(item.confidence * 100).toFixed(1)}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
