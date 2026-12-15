import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { fetchMetrics, predictSingleComment } from "../api";
import ActionButton from "../components/ActionButton";
import BackendErrorBanner from "../components/BackendErrorBanner";
import PillButton from "../components/PillButton";
import {
  PlatformChip,
  PlatformLogo,
  PythonLogo,
  TensorFlowLogo,
} from "../components/PlatformLogo";
import { SENTIMENT_STYLES, SentimentBadge } from "../components/SentimentBadge";

const MAX_CHARS = 1000;
const MODEL_MAXLEN = 26;

const SUPPORTED_PLATFORMS = [
  { name: "YouTube", trained: true },
  { name: "Twitter", trained: true },
  { name: "Hinglish-YT", trained: true },
  { name: "Hindi", trained: true },
  { name: "Facebook", trained: false },
  { name: "Instagram", trained: false },
  { name: "Reddit", trained: false },
  { name: "LinkedIn", trained: false },
];

const EXAMPLE_GROUPS = [
  {
    group: "YouTube-style",
    platform: "YouTube",
    items: [
      {
        label: "Helpful tutorial",
        text: "Worked first try, you're a legend! Saved me hours debugging my deployment.",
      },
      {
        label: "Timestamp question",
        text: "What song is playing at 5:14 before the benchmark chart appears?",
      },
    ],
  },
  {
    group: "Twitter-style",
    platform: "Twitter",
    items: [
      {
        label: "Release feedback",
        text: "@user That new dashboard rollout broke the layout and keeps logging everyone out #ux",
      },
      {
        label: "Sarcasm",
        warningTag: "model may fail",
        text: "Oh fantastic, another forced update right before my client presentation. Truly brilliant timing.",
      },
    ],
  },
  {
    group: "Facebook-style",
    platform: "Facebook",
    items: [
      {
        label: 'Negation ("not good")',
        highlightTag: 'contains "not good"',
        text: "Ordered two sets for our family dinner and the packaging quality was honestly not good at all.",
      },
      {
        label: "Community update",
        text: "The neighborhood farmers market opens at 8am this Saturday next to the library parking lot.",
      },
    ],
  },
  {
    group: "Instagram-style",
    platform: "Instagram",
    items: [
      {
        label: "Emoji reaction",
        highlightTag: "emoji demojized",
        text: "Obsessed with the lighting and color grading in this reel 😍👏",
      },
      {
        label: "Shipping complaint",
        text: "Still waiting on order #4821 after three weeks and customer support hasn't replied once 😡",
      },
    ],
  },
  {
    group: "Hinglish (YouTube / Social)",
    platform: "Hinglish-YT",
    items: [
      {
        label: "Hinglish appreciation",
        highlightTag: "Hinglish",
        text: "Bahut badhiya samjhaya bhai, ekdum mast video hai 🙏",
      },
      {
        label: "Hinglish complaint",
        highlightTag: "Hinglish negation",
        text: "Ye naya update bilkul bekar hai, kuch bhi kaam nahi kar raha 😡",
      },
    ],
  },
  {
    group: "Hindi (Devanagari)",
    platform: "Hindi",
    items: [
      {
        label: "Hindi positive review",
        highlightTag: "हिन्दी",
        text: "बैटरी लाइफ बहुत बढ़िया है और कैमरा क्वालिटी भी शानदार है ❤️",
      },
      {
        label: "Hindi negative review",
        highlightTag: "हिन्दी negation",
        text: "इसकी कीमत के हिसाब से क्वालिटी अच्छी नहीं है, बिल्कुल निराश किया।",
      },
    ],
  },
];

function ConfidenceGauge({ value = 0, label = "Neutral" }) {
  const clamped = Math.max(0, Math.min(1, value));
  const radius = 28;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference * (1 - clamped);
  const strokeColor =
    label === "Positive"
      ? "#22C55E"
      : label === "Negative"
      ? "#FF1244"
      : "#F59E0B";

  return (
    <div className="relative w-[78px] h-[78px] shrink-0 flex items-center justify-center">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 68 68">
        <circle
          cx="34"
          cy="34"
          r={radius}
          fill="none"
          stroke="rgba(148, 163, 184, 0.14)"
          strokeWidth="6.5"
        />
        <circle
          cx="34"
          cy="34"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="6.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={strokeDashoffset}
          style={{
            transition: "stroke-dashoffset 420ms cubic-bezier(0.23, 1, 0.32, 1)",
            filter: `drop-shadow(0 0 6px ${strokeColor}55)`,
          }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-mono text-sm font-bold text-white leading-none">
          {(clamped * 100).toFixed(0)}%
        </span>
        <span className="font-mono text-[9px] uppercase tracking-[0.06em] text-[#94A3B8] mt-0.5">
          conf
        </span>
      </div>
    </div>
  );
}

const NEG_EMOJI_TOKENS = new Set([
  "enraged_face",
  "angry_face",
  "pouting_face",
  "thumbs_down",
  "broken_heart",
  "pile_of_poo",
  "loudly_crying_face",
  "weary_face",
  "face_with_symbols_on_mouth",
  "nauseated_face",
]);

function getTokenChipClass(token) {
  if (
    token.startsWith("not_") ||
    token.startsWith("no_") ||
    token.startsWith("never_") ||
    token.startsWith("nahi_") ||
    NEG_EMOJI_TOKENS.has(token)
  ) {
    return "bg-[#FF1244]/16 text-[#FB7185] border-[#FF1244]/40";
  }
  if (token === "question_mark") {
    return "bg-[#F59E0B]/18 text-[#FBBF24] border-[#F59E0B]/45";
  }
  if (token.includes("_")) {
    return "bg-[#22C55E]/16 text-[#4ADE80] border-[#22C55E]/40";
  }
  return "bg-[#171D28] text-[#E2E8F0] border-white/10";
}

export default function AnalyzePage({ onApiStatusChange }) {
  const [text, setText] = useState("");
  const [selectedHint, setSelectedHint] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [recentHistory, setRecentHistory] = useState([]);
  const [copiedKey, setCopiedKey] = useState("");
  const [telemetry, setTelemetry] = useState(null);
  const [validationError, setValidationError] = useState("");
  const [backendDownMsg, setBackendDownMsg] = useState("");
  const [liveMode, setLiveMode] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [compareText, setCompareText] = useState("");
  const [compareResult, setCompareResult] = useState(null);
  const [latencyMs, setLatencyMs] = useState(null);
  const lastAnalyzedRef = useRef("");

  function handleExportHistory(format) {
    if (!recentHistory.length) return;
    let content = "";
    let mime = "application/json";
    let ext = "json";
    if (format === "csv") {
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header = "text,label,confidence,positive,neutral,negative,cleaned_text";
      const rows = recentHistory.map((h) =>
        [
          esc(h.text),
          esc(h.result.label),
          h.result.confidence,
          h.result.probabilities?.Positive ?? "",
          h.result.probabilities?.Neutral ?? "",
          h.result.probabilities?.Negative ?? "",
          esc(h.result.cleaned_text),
        ].join(",")
      );
      content = [header, ...rows].join("\n");
      mime = "text/csv;charset=utf-8";
      ext = "csv";
    } else {
      content = JSON.stringify(
        recentHistory.map((h) => ({
          text: h.text,
          platform_hint: h.hint?.platform || null,
          ...h.result,
        })),
        null,
        2
      );
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vibelens-session-${Date.now()}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    let cancelled = false;
    fetchMetrics()
      .then((m) => {
        if (!cancelled) setTelemetry(m);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  function handleCopy(value, key) {
    if (!value || !navigator?.clipboard) return;
    navigator.clipboard.writeText(value).then(() => {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((prev) => (prev === key ? "" : prev)), 1500);
    });
  }

  async function handlePasteClipboard() {
    if (!navigator?.clipboard?.readText) return;
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        setText(clip.slice(0, MAX_CHARS));
        setValidationError("");
      }
    } catch {
      // Clipboard permission denied silently ignored
    }
  }

  async function runPrediction(inputText, hintOverride = undefined) {
    const trimmed = inputText.trim();
    if (!trimmed) {
      setValidationError("Enter at least 1 character before analyzing.");
      return;
    }
    if (inputText.length > MAX_CHARS) {
      setValidationError(`Comment must be ${MAX_CHARS} characters or fewer.`);
      return;
    }

    setLoading(true);
    setValidationError("");
    setBackendDownMsg("");

    try {
      const t0 = performance.now();
      const shouldCompare = compareMode && compareText.trim().length > 0;
      const [data, dataB] = await Promise.all([
        predictSingleComment(inputText),
        shouldCompare ? predictSingleComment(compareText) : Promise.resolve(null),
      ]);
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      setLatencyMs(elapsed);
      lastAnalyzedRef.current = trimmed;
      setResult(data);
      setCompareResult(dataB);
      const activeHint =
        hintOverride !== undefined ? hintOverride : selectedHint;
      setRecentHistory((prev) => {
        const entry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          text: inputText,
          hint: activeHint,
          result: data,
        };
        const deduped = prev.filter((item) => item.text !== inputText);
        return [entry, ...deduped].slice(0, 5);
      });
      onApiStatusChange?.(true);
    } catch (err) {
      if (err.isBackendDown) {
        setBackendDownMsg(err.message);
        setValidationError("");
        onApiStatusChange?.(false);
      } else {
        setValidationError(err.message || "Could not analyze comment.");
        setResult(null);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e) {
    e.preventDefault();
    runPrediction(text);
  }

  function handleSelectExample(grp, item) {
    const nextHint = {
      group: grp.group,
      platform: grp.platform,
      warningTag: item.warningTag || null,
    };
    setText(item.text);
    setSelectedHint(nextHint);
    runPrediction(item.text, nextHint);
  }

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
      e.preventDefault();
      runPrediction(text);
    }
  }

  function handleRandomSample() {
    const pool = EXAMPLE_GROUPS.flatMap((grp) =>
      grp.items.map((item) => ({ grp, item }))
    );
    const candidates = pool.filter(
      ({ item }) => item.text.trim() !== text.trim()
    );
    const pick =
      candidates[Math.floor(Math.random() * candidates.length)] || pool[0];
    if (pick) {
      handleSelectExample(pick.grp, pick.item);
    }
  }

  function handleExportHistory(format) {
    if (!recentHistory.length) return;
    let content = "";
    let mime = "application/json";
    let ext = "json";
    if (format === "csv") {
      const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
      const header = "text,label,confidence,positive,neutral,negative,cleaned_text";
      const rows = recentHistory.map((h) =>
        [
          esc(h.text),
          esc(h.result.label),
          h.result.confidence,
          h.result.probabilities?.Positive ?? "",
          h.result.probabilities?.Neutral ?? "",
          h.result.probabilities?.Negative ?? "",
          esc(h.result.cleaned_text),
        ].join(",")
      );
      content = [header, ...rows].join("\n");
      mime = "text/csv;charset=utf-8";
      ext = "csv";
    } else {
      content = JSON.stringify(
        recentHistory.map((h) => ({
          text: h.text,
          platform_hint: h.hint?.platform || null,
          ...h.result,
        })),
        null,
        2
      );
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `vibelens-session-${Date.now()}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => {
    if (!liveMode) return;
    const trimmed = text.trim();
    if (!trimmed || text.length > MAX_CHARS) return;
    if (trimmed === lastAnalyzedRef.current) return;

    const timer = setTimeout(() => {
      runPrediction(text);
    }, 380);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, liveMode]);

  const charCount = text.length;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const overLimit = charCount > MAX_CHARS;
  const cleanedTokens = result?.cleaned_text
    ? result.cleaned_text.split(/\s+/).filter(Boolean)
    : [];

  return (
    <div className="space-y-6 sm:space-y-8 lg:space-y-10">
      {/* Senior ML Studio Floating Rounded Hero */}
      <section className="glass-hero p-5 sm:p-8 lg:p-10">
        <div
          aria-hidden="true"
          className="hero-dot-grid absolute inset-0 pointer-events-none opacity-65"
        />

        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
          {/* Left Hero Copy + Carousel */}
          <div className="lg:col-span-7 space-y-4 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="glass-pill inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-[0.08em] text-[#CBD5E1]">
                <span className="w-2 h-2 rounded-full bg-[#E00000] ring-2 ring-[#FFA97B]" />
                Real-Time Sequence Inference
              </span>
              <span className="glass-pill inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono text-[#F1F5F9]">
                <TensorFlowLogo className="w-[18px] h-[18px]" />
                Bi-LSTM · NLTK
              </span>
            </div>

            <h1 className="text-3xl sm:text-5xl lg:text-[54px] text-[#F1F5F9]">
              Cross-Platform Comment Sentiment
            </h1>

            <p className="text-sm sm:text-base text-[#CBD5E1] max-w-2xl leading-relaxed">
              Classify social media reviews and comments into{" "}
              <span className="inline-block px-2 py-0.5 rounded-full bg-[#22C55E]/20 text-[#4ADE80] font-semibold text-xs sm:text-sm">
                Positive
              </span>
              ,{" "}
              <span className="inline-block px-2 py-0.5 rounded-full bg-[#F59E0B]/20 text-[#FBBF24] font-semibold text-xs sm:text-sm">
                Neutral
              </span>
              , or{" "}
              <span className="inline-block px-2 py-0.5 rounded-full bg-[#EF4444]/20 text-[#F87171] font-semibold text-xs sm:text-sm">
                Negative
              </span>{" "}
              with shared NLTK preprocessing and live baseline comparison.
            </p>

            {/* Moving Platform Logos Carousel */}
            <div className="pt-1 platform-carousel-viewport">
              <div className="platform-carousel-track">
                {[0, 1].map((dupIdx) => (
                  <div
                    key={dupIdx}
                    aria-hidden={dupIdx === 1}
                    className={`flex items-center gap-2.5 pr-2.5 shrink-0 ${
                      dupIdx === 1 ? "platform-carousel-duplicate" : ""
                    }`}
                  >
                    {SUPPORTED_PLATFORMS.map((p) => (
                      <span
                        key={`${dupIdx}-${p.name}`}
                        className="glass-pill inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs text-[#F1F5F9] shrink-0 select-none"
                      >
                        <PlatformLogo
                          platform={p.name}
                          className="w-5 h-5 shrink-0"
                          idSuffix={`hero-${dupIdx}-${p.name}`}
                        />
                        <span className="font-medium">{p.name}</span>
                        {p.trained && (
                          <span className="px-1.5 py-0.2 rounded-full bg-[#22C55E]/20 text-[10px] font-mono font-semibold text-[#4ADE80]">
                            trained
                          </span>
                        )}
                      </span>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right Hero Live Model Telemetry Card */}
          <div className="lg:col-span-5 glass-well card-amber rounded-2xl p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-amber-500/30">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-[#53B81E] ring-2 ring-[#9FED72]" />
                <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#F1F5F9] font-semibold">
                  Model Telemetry
                </span>
              </div>
              <Link
                to="/performance"
                className="text-[11px] font-mono text-[#FB7185] hover:text-[#FF1244] hover:underline"
              >
                Full Metrics →
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl bg-[#0F172A]/85 border border-slate-700/70 px-3 py-2.5">
                <span className="block text-[10px] font-mono uppercase text-[#94A3B8]">
                  Bi-LSTM Acc
                </span>
                <span className="font-mono text-lg font-bold text-[#F1F5F9]">
                  {telemetry
                    ? `${(telemetry.accuracy * 100).toFixed(1)}%`
                    : "61.8%"}
                </span>
              </div>
              <div className="rounded-xl bg-[#0F172A]/85 border border-slate-700/70 px-3 py-2.5">
                <span className="block text-[10px] font-mono uppercase text-[#94A3B8]">
                  TF-IDF Base
                </span>
                <span className="font-mono text-lg font-bold text-[#F1F5F9]">
                  {telemetry?.baseline
                    ? `${(telemetry.baseline.accuracy * 100).toFixed(1)}%`
                    : "62.8%"}
                </span>
              </div>
              <div className="rounded-xl bg-[#0F172A]/85 border border-slate-700/70 px-3 py-2.5">
                <span className="block text-[10px] font-mono uppercase text-[#94A3B8]">
                  Cleaned Corpus
                </span>
                <span className="font-mono text-base font-bold text-[#F1F5F9]">
                  {telemetry?.rows_after_cleaning
                    ? telemetry.rows_after_cleaning.toLocaleString()
                    : "39,241"}
                </span>
              </div>
              <div className="rounded-xl bg-[#0F172A]/85 border border-slate-700/70 px-3 py-2.5">
                <span className="block text-[10px] font-mono uppercase text-[#94A3B8]">
                  Seq / Vocab
                </span>
                <span className="font-mono text-base font-bold text-[#F1F5F9]">
                  {telemetry ? `${telemetry.maxlen} / 20k` : "26 / 20k"}
                </span>
              </div>
            </div>

            {/* Dataset Class Balance Bar */}
            <div className="space-y-1.5 pt-0.5">
              <div className="flex justify-between text-[10px] font-mono text-[#94A3B8]">
                <span>Corpus Balance (Neg · Neu · Pos)</span>
                <span>26.8% · 38.9% · 34.3%</span>
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden flex bg-[#0F172A]/70">
                <div className="h-full bg-[#E00000]" style={{ width: "26.8%" }} />
                <div className="h-full bg-[#FFA97B]" style={{ width: "38.9%" }} />
                <div className="h-full bg-[#9FED72]" style={{ width: "34.3%" }} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {backendDownMsg && (
        <BackendErrorBanner
          message={backendDownMsg}
          onRetry={() => runPrediction(text || EXAMPLE_GROUPS[0].items[0].text)}
        />
      )}

      {/* Workbench: Quick-Test Rail (xl+) + Input Editor + Diagnostic Result Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left Studio Rail on Wide Desktop (xl+): Instant 1-Click Presets & Live Input Signals */}
        <aside className="hidden xl:flex xl:flex-col xl:col-span-3 editorial-card card-amber p-4 space-y-3.5">
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-700/60">
            <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#F1F5F9] font-semibold">
              Quick Presets
            </span>
            <span className="text-[10px] font-mono text-[#94A3B8]">
              1-click test
            </span>
          </div>

          <div className="space-y-2">
            {EXAMPLE_GROUPS.map((grp) => {
              const sample = grp.items[grp.items.length - 1] || grp.items[0];
              const isActive = text.trim() === sample.text.trim();
              return (
                <button
                  key={`rail-${grp.platform}`}
                  type="button"
                  onClick={() => handleSelectExample(grp, sample)}
                  className={`w-full text-left rounded-xl p-2.5 border transition-colors ${
                    isActive
                      ? "bg-[#1E293B] border-[#E00000]/55 shadow-sm"
                      : "glass-well hover:border-[#E00000]/40 hover:bg-[#1E293B]/90"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5 mb-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold text-[#F1F5F9]">
                      <PlatformLogo
                        platform={grp.platform}
                        className="w-[18px] h-[18px] shrink-0"
                        idSuffix={`rail-${grp.platform}`}
                      />
                      {grp.platform}
                    </span>
                    <span className="text-[10px] font-mono text-[#94A3B8] truncate max-w-[110px]">
                      {sample.label}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#CBD5E1] line-clamp-1 leading-snug">
                    {sample.text}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="pt-2.5 border-t border-slate-700/60 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-mono text-[#94A3B8]">
              <span>Seq Window Fill</span>
              <span className="font-semibold text-[#F1F5F9]">
                {Math.min(wordCount, MODEL_MAXLEN)}/{MODEL_MAXLEN}
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full overflow-hidden bg-[#0F172A]/75">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#FFA97B] via-[#E00000] to-[#9FED72] transition-all duration-300"
                style={{
                  width: `${Math.min(100, (wordCount / MODEL_MAXLEN) * 100)}%`,
                }}
              />
            </div>
            <div className="flex flex-wrap gap-1 pt-0.5">
              {/\b(not|no|never|nahi|nhi|नहीं)\b/i.test(text) && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#EF4444]/15 text-[#F87171] border border-[#E00000]/25">
                  Negation
                </span>
              )}
              {/[\u0900-\u097F]/.test(text) && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#22C55E]/20 text-[#4ADE80] border border-[#7BD848]/60">
                  Devanagari
                </span>
              )}
              {/[\u{1F300}-\u{1FAFF}]/u.test(text) && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#F59E0B]/20 text-[#FBBF24] border border-[#FFA97B]/70">
                  Emoji
                </span>
              )}
              {/\?|？/.test(text) && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#F59E0B]/20 text-[#FBBF24] border border-[#FFA97B]/70">
                  Question
                </span>
              )}
            </div>
          </div>
        </aside>

        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 xl:col-span-5 editorial-card overflow-hidden"
        >
          {/* IDE-style Editor Top Chrome */}
          <div className="px-4 sm:px-6 py-3 border-b border-slate-700/70 bg-[#161F2E]/90 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#E00000]/75" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFA97B]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#9FED72]" />
              </div>
              <label
                htmlFor="comment-input"
                className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#CBD5E1] font-semibold"
              >
                comment_input.txt
              </label>
            </div>

            <div className="flex items-center gap-2">
              {selectedHint && (
                <span className="glass-pill inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-mono text-[#CBD5E1]">
                  <PlatformLogo
                    platform={selectedHint.platform}
                    className="w-[18px] h-[18px] shrink-0"
                    idSuffix="selected-hint"
                  />
                  <span>{selectedHint.group}</span>
                </span>
              )}
              <PillButton
                size="xs"
                active={compareMode}
                ariaPressed={compareMode}
                title="Compare two comments side-by-side"
                onClick={() => {
                  setCompareMode((v) => !v);
                  if (compareMode) setCompareResult(null);
                }}
              >
                Compare A/B
              </PillButton>
              <PillButton
                size="xs"
                active={liveMode}
                ariaPressed={liveMode}
                title="Automatically analyze as you type"
                onClick={() => setLiveMode((v) => !v)}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    liveMode ? "bg-[#15803D] animate-pulse" : "bg-slate-600"
                  }`}
                />
                Live
              </PillButton>
              <PillButton size="xs" onClick={handleRandomSample}>
                Random
              </PillButton>
              <PillButton size="xs" onClick={handlePasteClipboard}>
                Paste
              </PillButton>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            <textarea
              id="comment-input"
              rows={compareMode ? 3 : 5}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (validationError) setValidationError("");
              }}
              onKeyDown={handleKeyDown}
              placeholder="Paste a YouTube comment, Tweet, Facebook post, Instagram caption, or product review..."
              className="glass-well w-full rounded-2xl px-4 py-3.5 text-sm sm:text-base text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#E00000]/30 focus:border-[#E00000]/50 resize-y"
            />

            {compareMode && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-mono text-[#94A3B8] px-1">
                  <span>COMMENT B (A/B COMPARISON)</span>
                  <span>{compareText.length}/{MAX_CHARS}</span>
                </div>
                <textarea
                  rows={3}
                  value={compareText}
                  onChange={(e) => setCompareText(e.target.value.slice(0, MAX_CHARS))}
                  onKeyDown={handleKeyDown}
                  placeholder="Enter Comment B to compare sentiment & probability delta against Comment A..."
                  className="glass-well w-full rounded-2xl px-4 py-3 text-sm text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/35 focus:border-[#38BDF8]/50 resize-y"
                />
              </div>
            )}

            {validationError && (
              <div className="rounded-xl border border-[#E00000]/35 bg-[#EF4444]/15 px-3.5 py-2.5 text-xs font-medium text-[#F87171]">
                {validationError}
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#94A3B8]">
                <span
                  className={overLimit ? "text-[#E00000] font-semibold" : ""}
                >
                  {charCount}/{MAX_CHARS} chars
                </span>
                <span className="opacity-40">·</span>
                <span>
                  {wordCount}/{MODEL_MAXLEN} seq window
                </span>
                <span className="hidden md:inline opacity-80">
                  ·{" "}
                  <kbd className="glass-pill px-1.5 py-0.5 rounded text-[10px] text-[#F1F5F9]">
                    Ctrl
                  </kbd>{" "}
                  +{" "}
                  <kbd className="glass-pill px-1.5 py-0.5 rounded text-[10px] text-[#F1F5F9]">
                    Enter
                  </kbd>
                </span>
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                {text && (
                  <PillButton
                    size="sm"
                    onClick={() => {
                      setText("");
                      setResult(null);
                      setValidationError("");
                      setSelectedHint(null);
                    }}
                  >
                    Clear
                  </PillButton>
                )}
                <ActionButton
                  type="submit"
                  label="Analyze Comment"
                  activeLabel="Analyzing..."
                  isLoading={loading}
                  disabled={loading || overLimit || charCount === 0}
                  className="flex-1 sm:flex-none"
                />
              </div>
            </div>
          </div>
        </form>

        {/* Diagnostic Result Card */}
        <div
          className={`lg:col-span-5 xl:col-span-4 editorial-card p-5 sm:p-6 min-h-[296px] flex flex-col justify-between ${
            result?.label === "Positive"
              ? "border-t-2 border-t-[#22C55E]"
              : result?.label === "Negative"
              ? "border-t-2 border-t-[#FF1244]"
              : result?.label === "Neutral"
              ? "border-t-2 border-t-[#F59E0B]"
              : ""
          }`}
        >
          {loading ? (
            <div className="space-y-4 py-2">
              <div className="flex items-center justify-between pb-3 border-b border-slate-700/60">
                <div className="space-y-2">
                  <div className="h-3 w-24 rounded-full skeleton-pulse" />
                  <div className="h-7 w-28 rounded-full skeleton-pulse" />
                </div>
                <div className="w-[74px] h-[74px] rounded-full skeleton-pulse" />
              </div>
              <div className="space-y-3">
                <div className="h-3 w-full rounded-full skeleton-pulse" />
                <div className="h-3 w-4/5 rounded-full skeleton-pulse" />
                <div className="h-3 w-3/5 rounded-full skeleton-pulse" />
              </div>
              <div className="h-12 w-full rounded-xl skeleton-pulse" />
            </div>
          ) : !result ? (
            <div className="my-auto py-8 text-center space-y-3">
              <div className="w-11 h-11 mx-auto rounded-2xl glass-well flex items-center justify-center">
                <TensorFlowLogo className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-mono uppercase tracking-[0.08em] text-[#F1F5F9] font-semibold">
                  Diagnostic Inference Ready
                </p>
                <p className="text-xs text-[#94A3B8] max-w-xs mx-auto leading-relaxed">
                  Submit a comment or tap a platform sample below to inspect
                  class probabilities, TF-IDF baseline agreement, and NLTK
                  tokens.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4 animate-fade-up">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0B0E14]/75 border border-white/5 px-4 py-3.5">
                <div className="space-y-2 min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-[11px] font-mono uppercase tracking-[0.07em] text-[#94A3B8]">
                      LSTM Prediction
                    </p>
                    {latencyMs !== null && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/35">
                        {latencyMs} ms
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <SentimentBadge label={result.label} size="lg" />
                    {selectedHint?.platform && (
                      <PlatformChip
                        platform={selectedHint.platform}
                        idSuffix="result-chip"
                        className="!py-0.5 !px-2 !text-[11px]"
                      />
                    )}
                  </div>
                </div>
                <ConfidenceGauge
                  value={result.confidence}
                  label={result.label}
                />
              </div>

              {result.low_confidence && (
                <div className="rounded-xl border border-[#FFA97B] bg-[#FFA97B]/30 px-3.5 py-2 text-xs text-[#FBBF24]">
                  <span className="font-semibold">Model is unsure:</span> Top
                  probability is under 50% (ambiguous or mixed phrasing).
                </div>
              )}

              {selectedHint?.warningTag && (
                <div className="glass-well rounded-xl px-3.5 py-2 text-xs text-[#CBD5E1]">
                  Note: Sarcastic comments use positive surface words without
                  conversational context.
                </div>
              )}

              <div className="space-y-2.5">
                {["Positive", "Neutral", "Negative"].map((cls) => {
                  const prob = result.probabilities?.[cls] ?? 0;
                  const pct = (prob * 100).toFixed(1);
                  const isWinner = result.label === cls;
                  const barGradient =
                    cls === "Positive"
                      ? "bg-gradient-to-r from-[#16A34A] to-[#4ADE80]"
                      : cls === "Negative"
                      ? "bg-gradient-to-r from-[#E11D48] to-[#FF4D6D]"
                      : "bg-gradient-to-r from-[#D97706] to-[#FBBF24]";
                  return (
                    <div key={cls} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span
                          className={
                            isWinner
                              ? "font-semibold text-white"
                              : "font-medium text-[#94A3B8]"
                          }
                        >
                          {cls}
                        </span>
                        <span
                          className={`font-mono ${
                            isWinner
                              ? "font-semibold text-white"
                              : "text-[#94A3B8]"
                          }`}
                        >
                          {pct}%
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-[#090C10] border border-white/5 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-transform duration-300 origin-left ${barGradient}`}
                          style={{
                            transform: `scaleX(${Math.max(prob, 0.015)})`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {result.baseline && (
                <div className="glass-well rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2">
                    <PythonLogo className="w-5 h-5 shrink-0" />
                    <div>
                      <span className="block text-[10px] font-mono uppercase tracking-[0.06em] text-[#94A3B8]">
                        TF-IDF Baseline
                      </span>
                      <span className="text-[11px] font-medium text-[#F1F5F9]">
                        {result.baseline.label === result.label
                          ? "Agrees with LSTM"
                          : "Differs from LSTM"}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <SentimentBadge label={result.baseline.label} />
                    <span className="font-mono text-xs font-semibold text-[#F1F5F9]">
                      {(result.baseline.confidence * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>
              )}

              {/* A vs B Comparison Delta Strip */}
              {compareMode && compareResult && (
                <div className="glass-well rounded-xl p-3 space-y-2 border-[#38BDF8]/35">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-[0.06em] text-[#38BDF8] font-semibold">
                      Comment B Comparison
                    </span>
                    <div className="flex items-center gap-2">
                      <SentimentBadge label={compareResult.label} />
                      <span className="font-mono text-xs font-semibold text-[#F1F5F9]">
                        {(compareResult.confidence * 100).toFixed(1)}%
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-[11px] font-mono">
                    {["Positive", "Neutral", "Negative"].map((cls) => {
                      const delta =
                        ((compareResult.probabilities?.[cls] ?? 0) -
                          (result.probabilities?.[cls] ?? 0)) *
                        100;
                      const sign = delta > 0 ? "+" : "";
                      return (
                        <div
                          key={cls}
                          className="rounded-lg bg-[#0F172A]/75 px-2 py-1 text-center"
                        >
                          <span className="block text-[9px] text-[#94A3B8]">
                            {cls.slice(0, 3)} Δ
                          </span>
                          <span
                            className={
                              delta > 0.5
                                ? "text-[#4ADE80]"
                                : delta < -0.5
                                ? "text-[#F87171]"
                                : "text-[#CBD5E1]"
                            }
                          >
                            {sign}
                            {delta.toFixed(1)}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tokenized Pipeline Chips */}
              <div className="pt-2 border-t border-slate-700/60 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-mono uppercase tracking-[0.07em] text-[#94A3B8]">
                    What the model saw ({cleanedTokens.length} tokens)
                  </p>
                  <div className="flex items-center gap-2">
                    <PillButton
                      size="xs"
                      active={copiedKey === "tokens"}
                      onClick={() => handleCopy(result.cleaned_text, "tokens")}
                    >
                      {copiedKey === "tokens" ? "Copied" : "Copy tokens"}
                    </PillButton>
                    <PillButton
                      size="xs"
                      active={copiedKey === "summary"}
                      onClick={() =>
                        handleCopy(
                          `${result.label} (${(result.confidence * 100).toFixed(
                            1
                          )}%) | cleaned: ${result.cleaned_text}`,
                          "summary"
                        )
                      }
                    >
                      {copiedKey === "summary" ? "Copied" : "Copy result"}
                    </PillButton>
                  </div>
                </div>
                <div className="glass-well rounded-xl p-2.5 flex flex-wrap gap-1.5">
                  {cleanedTokens.map((tok, idx) => (
                    <span
                      key={`${tok}-${idx}`}
                      className={`px-2 py-0.5 rounded-md border font-mono text-[11px] ${getTokenChipClass(
                        tok
                      )}`}
                    >
                      {tok}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Session Recent History (last 5 analyzed comments) */}
      {recentHistory.length > 0 && (
        <section className="editorial-card card-peach p-4 sm:p-5 space-y-3 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-bold tracking-tight text-xl sm:text-2xl text-[#F1F5F9]">
              Recent Checks ({recentHistory.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <PillButton size="xs" onClick={() => handleExportHistory("csv")}>
                Export CSV
              </PillButton>
              <PillButton size="xs" onClick={() => handleExportHistory("json")}>
                Export JSON
              </PillButton>
              <button
                type="button"
                onClick={() => setRecentHistory([])}
                className="text-[11px] font-mono text-[#94A3B8] hover:text-[#EF4444] ml-1"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {recentHistory.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setText(item.text);
                  setSelectedHint(item.hint);
                  setResult(item.result);
                  setValidationError("");
                }}
                className="glass-well text-left rounded-xl p-3 hover:border-[#E00000]/45 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-1.5">
                  <SentimentBadge label={item.result.label} />
                  <span className="font-mono text-[11px] text-[#94A3B8]">
                    {(item.result.confidence * 100).toFixed(0)}%
                  </span>
                </div>
                <p className="text-xs text-[#F1F5F9] line-clamp-2 leading-snug">
                  {item.text}
                </p>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Platform-Style Examples */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 px-1">
          <h2 className="font-bold tracking-tight text-2xl sm:text-3xl text-[#F1F5F9]">
            Try Platform-Style Examples
          </h2>
          <p className="text-xs text-[#94A3B8]">
            Platform labels below are style hints for you only — the LSTM model
            never takes platform as an input feature.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {EXAMPLE_GROUPS.map((grp) => (
            <div
              key={grp.group}
              className="editorial-card p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-700/60">
                <div className="flex items-center gap-2">
                  <PlatformLogo
                    platform={grp.platform}
                    className="w-5 h-5 shrink-0"
                    idSuffix={`group-${grp.platform}`}
                  />
                  <span className="text-xs font-mono font-semibold uppercase tracking-[0.06em] text-[#F1F5F9]">
                    {grp.group}
                  </span>
                </div>
                <span className="text-[10px] font-mono text-[#94A3B8]">
                  Tap to test
                </span>
              </div>

              <div className="space-y-2.5">
                {grp.items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    onClick={() => handleSelectExample(grp, item)}
                    className="glass-well w-full text-left rounded-xl hover:border-[#E00000]/50 hover:bg-[#1E293B]/90 p-3.5 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#F1F5F9]">
                        {item.label}
                      </span>
                      {item.warningTag && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-[0.05em] bg-[#F59E0B]/20 text-[#FBBF24] border border-[#FFA97B]/80">
                          {item.warningTag}
                        </span>
                      )}
                      {item.highlightTag && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-[0.05em] bg-[#22C55E]/20 text-[#4ADE80] border border-[#7BD848]/70">
                          {item.highlightTag}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#CBD5E1] leading-relaxed">
                      &ldquo;{item.text}&rdquo;
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
