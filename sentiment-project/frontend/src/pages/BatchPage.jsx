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
import HoldButton from "../components/HoldButton";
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

function parseCsvLine(line) {
  const cells = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      cells.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

function validateCsvContent(rawText) {
  const normalized = rawText.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n").filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return {
      ok: false,
      detectedColumns: [],
      validRows: 0,
      invalidRows: 0,
      totalRows: 0,
      rowErrors: ["CSV file is empty. Add a header row with 'text' and at least 1 comment."],
    };
  }

  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const textColIdx = headers.indexOf("text");
  const rowErrors = [];

  if (textColIdx === -1) {
    return {
      ok: false,
      detectedColumns: headers.filter(Boolean),
      validRows: 0,
      invalidRows: Math.max(0, lines.length - 1),
      totalRows: Math.max(0, lines.length - 1),
      rowErrors: [
        `Missing required 'text' column. Found: ${headers.join(", ") || "(none)"}.`,
      ],
    };
  }

  const dataLines = lines.slice(1);
  if (dataLines.length === 0) {
    return {
      ok: false,
      detectedColumns: headers,
      validRows: 0,
      invalidRows: 0,
      totalRows: 0,
      rowErrors: ["Header found, but CSV contains 0 data rows."],
    };
  }

  if (dataLines.length > 500) {
    rowErrors.push(
      `File has ${dataLines.length} rows, exceeding the maximum allowed 500 rows per batch.`
    );
  }

  let validRows = 0;
  let invalidRows = 0;

  dataLines.forEach((line, idx) => {
    const rowNum = idx + 2; // 1-indexed including header
    const cols = parseCsvLine(line);
    const val = (cols[textColIdx] || "").trim();
    if (!val) {
      invalidRows += 1;
      if (rowErrors.length < 6) {
        rowErrors.push(`Line ${rowNum}: 'text' cell is empty and will be skipped.`);
      }
    } else if (val.length > 1000) {
      invalidRows += 1;
      if (rowErrors.length < 6) {
        rowErrors.push(`Line ${rowNum}: 'text' exceeds 1000 characters (${val.length}).`);
      }
    } else {
      validRows += 1;
    }
  });

  const ok = dataLines.length <= 500 && validRows > 0;
  return {
    ok,
    detectedColumns: headers,
    validRows,
    invalidRows,
    totalRows: dataLines.length,
    rowErrors,
  };
}

export default function BatchPage({ onApiStatusChange }) {
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [validation, setValidation] = useState(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [backendDownMsg, setBackendDownMsg] = useState("");
  const [batchResult, setBatchResult] = useState(null);
  const [sentimentFilter, setSentimentFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  async function inspectFile(file) {
    if (!file) return;
    setSelectedFile(file);
    setBatchResult(null);
    setErrorMsg("");
    setBackendDownMsg("");

    try {
      const content = await file.text();
      const report = validateCsvContent(content);
      setValidation(report);
    } catch {
      setValidation({
        ok: false,
        detectedColumns: [],
        validRows: 0,
        invalidRows: 0,
        totalRows: 0,
        rowErrors: ["Could not read file as UTF-8 text."],
      });
    }
  }

  async function runBatchAnalysis(fileToRun = selectedFile) {
    if (!fileToRun) return;
    setLoading(true);
    setErrorMsg("");
    setBackendDownMsg("");

    try {
      const res = await predictBatchCsv(fileToRun);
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
    if (file) inspectFile(file);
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

          <HoldButton
            size="md"
            radius={14}
            holdTime={750}
            fillColor="#2563eb"
            doneLabel="Downloaded"
            onHold={handleDownloadSampleCsv}
            onTap={handleDownloadSampleCsv}
            className="w-full sm:w-auto shrink-0"
          >
            Download Sample CSV
          </HoldButton>
        </div>
      </section>

      {backendDownMsg && (
        <BackendErrorBanner
          message={backendDownMsg}
          onRetry={() => selectedFile && runBatchAnalysis(selectedFile)}
        />
      )}

      {/* 3-Step Workflow Progress Bar */}
      <ol
        aria-label="Batch CSV workflow steps"
        className="grid grid-cols-1 sm:grid-cols-3 gap-3"
      >
        {[
          {
            num: "1",
            title: "Upload CSV",
            desc: "Select or drop a UTF-8 CSV file",
            done: Boolean(selectedFile),
            active: !selectedFile,
          },
          {
            num: "2",
            title: "Validate rows",
            desc: "Verify columns & row limits",
            done: Boolean(validation?.ok && batchResult),
            active: Boolean(selectedFile && !batchResult),
          },
          {
            num: "3",
            title: "Analyze and export",
            desc: "Inspect results & download CSV",
            done: Boolean(batchResult),
            active: Boolean(batchResult),
          },
        ].map((step) => (
          <li
            key={step.num}
            className={`editorial-card px-4 py-3 flex items-center gap-3 ${
              step.active ? "border-[#38BDF8]/60" : ""
            }`}
          >
            <span
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                step.done
                  ? "bg-[#22C55E]/20 text-[#4ADE80] border border-[#22C55E]/50"
                  : step.active
                  ? "bg-[#38BDF8]/20 text-[#38BDF8] border border-[#38BDF8]/50"
                  : "bg-[#171C26] text-[#A3B3C6] border border-white/10"
              }`}
            >
              {step.done ? "✓" : step.num}
            </span>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-semibold text-[#F1F5F9]">
                {step.title}
              </p>
              <p className="text-xs text-[#A3B3C6] truncate">{step.desc}</p>
            </div>
          </li>
        ))}
      </ol>

      {/* Schema + Sample Preview + Keyboard-Accessible Drop Zone */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload CSV file for batch sentiment analysis. Press Enter or Space to browse files."
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`lg:col-span-7 editorial-card p-6 sm:p-8 text-center cursor-pointer transition-colors flex flex-col justify-center min-h-[200px] ${
            dragActive
              ? "border-[#38BDF8] bg-[#1E293B]/60"
              : "hover:border-white/30"
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) inspectFile(f);
              e.target.value = "";
            }}
          />
          <div className="max-w-md mx-auto space-y-3">
            <div className="glass-pill w-11 h-11 mx-auto rounded-2xl flex items-center justify-center">
              <svg
                className="w-5 h-5 text-[#38BDF8]"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                aria-hidden="true"
              >
                <path
                  d="M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 14.5v1a1.5 1.5 0 0 0 1.5 1.5h9a1.5 1.5 0 0 0 1.5-1.5v-1"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <p className="text-sm sm:text-base font-semibold text-[#F1F5F9]">
              {loading
                ? `Analyzing ${selectedFile?.name || "CSV"}...`
                : selectedFile
                ? `Selected: ${selectedFile.name} (click or press Enter to replace)`
                : "Drop a CSV file here, or click / press Enter to browse"}
            </p>
            <p className="text-xs text-[#A3B3C6]">
              Supports comments from YouTube, Twitter, Facebook, Instagram, Reddit, Hindi &amp; Hinglish
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
              {UPLOAD_LOGO_PLATFORMS.map((plat) => (
                <span
                  key={plat}
                  className="glass-pill inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] text-[#E2E8F0]"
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

        {/* Expected Schema & Example Columns Preview */}
        <aside className="lg:col-span-5 editorial-card p-5 space-y-3.5 flex flex-col justify-between">
          <div className="space-y-3">
            <h2 className="text-xs font-mono uppercase tracking-[0.08em] text-[#E2E8F0] font-semibold">
              Expected CSV Schema
            </h2>
            <dl className="grid grid-cols-2 gap-2 text-xs">
              <div className="glass-well rounded-xl px-3 py-2">
                <dt className="text-[10px] font-mono uppercase text-[#A3B3C6]">Required</dt>
                <dd className="font-mono font-semibold text-[#4ADE80] mt-0.5">text</dd>
              </div>
              <div className="glass-well rounded-xl px-3 py-2">
                <dt className="text-[10px] font-mono uppercase text-[#A3B3C6]">Optional</dt>
                <dd className="font-mono font-semibold text-[#F1F5F9] mt-0.5">platform</dd>
              </div>
              <div className="glass-well rounded-xl px-3 py-2">
                <dt className="text-[10px] font-mono uppercase text-[#A3B3C6]">Maximum</dt>
                <dd className="font-mono font-semibold text-[#F1F5F9] mt-0.5">500 rows</dd>
              </div>
              <div className="glass-well rounded-xl px-3 py-2">
                <dt className="text-[10px] font-mono uppercase text-[#A3B3C6]">Encoding</dt>
                <dd className="font-mono font-semibold text-[#F1F5F9] mt-0.5">UTF-8</dd>
              </div>
            </dl>

            <div className="glass-well rounded-xl overflow-hidden text-xs">
              <table className="w-full text-left border-collapse">
                <thead className="bg-[#171C26] text-[10px] font-mono uppercase text-[#A3B3C6]">
                  <tr>
                    <th className="py-1.5 px-3">text</th>
                    <th className="py-1.5 px-3">platform</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5 text-[#CBD5E1]">
                  <tr>
                    <td className="py-1.5 px-3 truncate max-w-[180px]">Worked first try!</td>
                    <td className="py-1.5 px-3 font-mono text-[11px]">YouTube</td>
                  </tr>
                  <tr>
                    <td className="py-1.5 px-3 truncate max-w-[180px]">Build quality not good.</td>
                    <td className="py-1.5 px-3 font-mono text-[11px]">Facebook</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <HoldButton
            size="sm"
            radius={14}
            holdTime={750}
            fillColor="#2563eb"
            doneLabel="Downloaded"
            onHold={handleDownloadSampleCsv}
            onTap={handleDownloadSampleCsv}
            className="w-full"
          >
            Download Sample CSV
          </HoldButton>
        </aside>
      </div>

      {/* Pre-Analysis Validation Feedback Panel */}
      {validation && (
        <section
          aria-live="polite"
          className={`editorial-card p-4 sm:p-5 space-y-3 animate-fade-up ${
            validation.ok ? "border-[#22C55E]/40" : "border-[#FF1244]/45"
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="space-y-1">
              <h2 className="text-sm sm:text-base font-semibold text-[#F1F5F9]">
                Validation Summary — {selectedFile?.name}
              </h2>
              <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                <span className="px-2.5 py-0.5 rounded-full bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/35">
                  Valid rows: {validation.validRows}
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-[#FF1244]/15 text-[#FB7185] border border-[#FF1244]/35">
                  Invalid rows: {validation.invalidRows}
                </span>
                <span className="text-[#A3B3C6]">
                  Columns:{" "}
                  {validation.detectedColumns.length > 0
                    ? validation.detectedColumns.join(", ")
                    : "None"}
                </span>
              </div>
            </div>

            <ActionButton
              type="button"
              label={
                validation.ok
                  ? `Analyze ${validation.validRows} Rows`
                  : "Fix CSV to Analyze"
              }
              activeLabel="Analyzing..."
              isLoading={loading}
              disabled={!validation.ok || loading}
              onClick={() => runBatchAnalysis(selectedFile)}
              className="w-full sm:w-auto shrink-0"
            />
          </div>

          {validation.rowErrors.length > 0 && (
            <ul className="glass-well rounded-xl p-3 space-y-1 text-xs text-[#FB7185] list-disc list-inside">
              {validation.rowErrors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          )}
        </section>
      )}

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
