import { useEffect, useRef, useState } from "react";
import { fetchMetrics, predictSingleComment, submitPredictionFeedback } from "../api";
import ActionButton from "../components/ActionButton";
import BackendErrorBanner from "../components/BackendErrorBanner";
import CardSwap, { Card } from "../components/CardSwap";
import HoldButton from "../components/HoldButton";
import PixelCard from "../components/PixelCard";
import {
  PlatformChip,
  PlatformLogo,
  PythonLogo,
  TensorFlowLogo,
} from "../components/PlatformLogo";
import { SENTIMENT_STYLES, SentimentBadge } from "../components/SentimentBadge";

const MAX_CHARS = 1000;
const MODEL_MAXLEN = 26;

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
      {
        label: "Audio quality issue",
        text: "The explanation is great, but the background mic echo makes it really hard to follow.",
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
      {
        label: "Launch praise",
        text: "Just migrated our entire pipeline in 15 minutes. Cleanest developer experience I've used all year!",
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
      {
        label: "Event appreciation",
        text: "Huge thank you to everyone who volunteered at Sunday's cleanup drive, the park looks amazing!",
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
      {
        label: "Product shoutout",
        highlightTag: "emoji demojized",
        text: "Minimal design and super sturdy build quality, worth every penny 🔥💯",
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
      {
        label: "Hinglish mixed review",
        highlightTag: "Hinglish",
        text: "Camera quality theek hai par battery backup aur fast hona chahiye tha.",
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
      {
        label: "Hindi neutral query",
        highlightTag: "हिन्दी",
        text: "क्या यह मॉडल ऑफलाइन भी काम करता है या इसके लिए इंटरनेट ज़रूरी है?",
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

function buildResultExplanation(result, cleanedTokens) {
  if (!result) return "";
  const parts = [];
  const pct = (result.confidence * 100).toFixed(0);

  if (result.low_confidence) {
    parts.push(
      `Classified as ${result.label} with ${pct}% confidence (below 50%, indicating mixed or ambiguous phrasing).`
    );
  } else {
    parts.push(`Classified as ${result.label} with ${pct}% confidence.`);
  }

  if (result.baseline) {
    if (result.baseline.label === result.label) {
      parts.push(
        `The TF-IDF benchmark agrees (${result.baseline.label}, ${(
          result.baseline.confidence * 100
        ).toFixed(0)}%).`
      );
    } else {
      parts.push(
        `Note: the TF-IDF benchmark predicted ${result.baseline.label} (${(
          result.baseline.confidence * 100
        ).toFixed(0)}%), so the signals are split.`
      );
    }
  }

  const negTokens = cleanedTokens.filter(
    (t) =>
      t.startsWith("not_") ||
      t.startsWith("no_") ||
      t.startsWith("never_") ||
      t.startsWith("nahi_")
  );
  const hasQuestion = cleanedTokens.includes("question_mark");
  const emojiTokens = cleanedTokens.filter(
    (t) =>
      t.includes("_") &&
      t !== "question_mark" &&
      !t.startsWith("not_") &&
      !t.startsWith("no_") &&
      !t.startsWith("never_") &&
      !t.startsWith("nahi_")
  );

  const cues = [];
  if (negTokens.length > 0) cues.push(`negation (${negTokens.slice(0, 2).join(", ")})`);
  if (emojiTokens.length > 0) cues.push(`emoji (${emojiTokens.slice(0, 2).join(", ")})`);
  if (hasQuestion) cues.push("question_mark");
  if (cues.length > 0) {
    parts.push(`Detected cues: ${cues.join(", ")}.`);
  }

  if (cleanedTokens.length > MODEL_MAXLEN) {
    parts.push(
      `Cleaned text has ${cleanedTokens.length} tokens; the sequence model uses the first ${MODEL_MAXLEN}.`
    );
  }

  return parts.join(" ");
}

export default function AnalyzePage({ apiHealthy, onApiStatusChange }) {
  const [text, setText] = useState("");
  const [selectedHint, setSelectedHint] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [copiedKey, setCopiedKey] = useState("");
  const [telemetry, setTelemetry] = useState(null);
  const [validationError, setValidationError] = useState("");
  const [backendDownMsg, setBackendDownMsg] = useState("");
  const [latencyMs, setLatencyMs] = useState(null);
  const [resultTab, setResultTab] = useState("explain");
  const [activeProbClass, setActiveProbClass] = useState(null);
  const [feedbackState, setFeedbackState] = useState({ status: "idle", message: "", vote: null });
  const [activeExamplePlatform, setActiveExamplePlatform] = useState(
    EXAMPLE_GROUPS[0].platform
  );
  const [deckAnchorPlatform, setDeckAnchorPlatform] = useState(
    EXAMPLE_GROUPS[0].platform
  );
  const [activeSwapIndex, setActiveSwapIndex] = useState(0);
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 639px)").matches
      : false
  );
  const lastAnalyzedRef = useRef("");
  const resultRegionRef = useRef(null);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const update = () => setIsMobileViewport(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const flatExamples = EXAMPLE_GROUPS.flatMap((grp) =>
    grp.items.map((item) => ({ grp, item }))
  );
  const anchorIdx = Math.max(
    0,
    flatExamples.findIndex((e) => e.grp.platform === deckAnchorPlatform)
  );
  const allExamples = [
    ...flatExamples.slice(anchorIdx),
    ...flatExamples.slice(0, anchorIdx),
  ];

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

  async function handleReviewFeedback(isCorrect, correctedLabel = null) {
    if (!result || feedbackState.status === "submitting") return;
    const vote = isCorrect ? "up" : "down";
    setFeedbackState({ status: "submitting", message: "", vote });
    try {
      const res = await submitPredictionFeedback({
        text: lastAnalyzedRef.current || text,
        predicted_label: result.label,
        is_correct: isCorrect,
        corrected_label: correctedLabel,
        confidence: result.confidence,
        language: result.language,
      });
      setFeedbackState({
        status: "saved",
        vote,
        message:
          res?.message ||
          "Feedback recorded (pending review before future evaluation).",
      });
    } catch (err) {
      setFeedbackState({
        status: "error",
        vote: null,
        message: err?.message || "Could not save feedback right now.",
      });
    }
  }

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

  function scrollToResult() {
    const el = resultRegionRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const outOfView = rect.top < 72 || rect.top > window.innerHeight - 120;
    if (!outOfView) return;
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  async function runPrediction(inputText, hintOverride = undefined, { scroll = false } = {}) {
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
    if (scroll) {
      requestAnimationFrame(scrollToResult);
    }

    try {
      const t0 = performance.now();
      const data = await predictSingleComment(inputText);
      const elapsed = Math.max(1, Math.round(performance.now() - t0));
      setLatencyMs(elapsed);
      lastAnalyzedRef.current = trimmed;
      setFeedbackState({ status: "idle", message: "", vote: null });
      setResult(data);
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
    runPrediction(text, undefined, { scroll: true });
  }

  function handleExportPdfReport() {
    if (!result || typeof document === "undefined") return;
    const esc = (v) =>
      String(v ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");

    const rawComment = lastAnalyzedRef.current || text;
    const displayComment =
      rawComment.length > 360 ? `${rawComment.slice(0, 357)}...` : rawComment;
    const confPct = ((result.confidence ?? 0) * 100).toFixed(1);
    const posPct = ((result.probabilities?.Positive ?? 0) * 100).toFixed(1);
    const neuPct = ((result.probabilities?.Neutral ?? 0) * 100).toFixed(1);
    const negPct = ((result.probabilities?.Negative ?? 0) * 100).toFixed(1);
    const explanation = buildResultExplanation(result, cleanedTokens);
    const badgeColor =
      result.label === "Positive"
        ? "#16a34a"
        : result.label === "Negative"
        ? "#e11d48"
        : "#d97706";
    const softBg =
      result.label === "Positive"
        ? "#f0fdf4"
        : result.label === "Negative"
        ? "#fff1f2"
        : "#fffbeb";

    const attrHtml =
      Array.isArray(result.attributions) && result.attributions.length > 0
        ? `<div class="card">
             <div class="section-title">Key Token Drivers (Linear TF-IDF Association)</div>
             <table class="tbl">
               <thead><tr><th>Token / N-gram</th><th>Direction</th><th style="text-align:right">Weight</th></tr></thead>
               <tbody>
                 ${result.attributions
                   .slice(0, 5)
                   .map(
                     (a) =>
                       `<tr><td class="mono">${esc(a.token)}</td><td><span class="tag ${
                         a.direction === "supports" ? "tag-pos" : "tag-neg"
                       }">${a.direction === "supports" ? "Supports" : "Opposes"}</span></td><td class="mono" style="text-align:right">${
                         a.impact >= 0 ? "+" : ""
                       }${Number(a.impact).toFixed(4)}</td></tr>`
                   )
                   .join("")}
               </tbody>
             </table>
           </div>`
        : "";

    const baselineHtml = result.baseline
      ? `<div class="card">
           <div class="section-title">Baseline Benchmark (TF-IDF + LogReg)</div>
           <div class="kv-row"><span>Predicted Class</span><strong>${esc(result.baseline.label)}</strong></div>
           <div class="kv-row"><span>Confidence</span><strong class="mono">${((result.baseline.confidence ?? 0) * 100).toFixed(1)}%</strong></div>
           <div class="kv-row"><span>Agreement</span><strong>${
             result.baseline.label === result.label ? "Agrees with primary" : "Differs from primary"
           }</strong></div>
         </div>`
      : "";

    const logoSvg = `<svg width="36" height="36" viewBox="0 0 46 46" fill="none" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="pdf-glass" cx="34%" cy="28%" r="72%"><stop offset="0%" stop-color="#2A3A52"/><stop offset="55%" stop-color="#141C2B"/><stop offset="100%" stop-color="#05080E"/></radialGradient>
        <linearGradient id="pdf-handle" x1="40" y1="33" x2="33" y2="40" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#475569"/><stop offset="50%" stop-color="#E2E8F0"/><stop offset="100%" stop-color="#334155"/></linearGradient>
        <linearGradient id="pdf-collar" x1="34" y1="28" x2="28" y2="34" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="#9A3412"/><stop offset="50%" stop-color="#FED7AA"/><stop offset="100%" stop-color="#EA580C"/></linearGradient>
        <radialGradient id="pdf-sphere" cx="35%" cy="30%" r="65%"><stop offset="0%" stop-color="#FFE4E9"/><stop offset="40%" stop-color="#FF335F"/><stop offset="100%" stop-color="#881337"/></radialGradient>
      </defs>
      <path d="M31 31L42 42" stroke="url(#pdf-handle)" stroke-width="5.2" stroke-linecap="round"/>
      <path d="M29.6 29.6L32.8 32.8" stroke="url(#pdf-collar)" stroke-width="5.4" stroke-linecap="round"/>
      <circle cx="20" cy="20" r="14.9" fill="url(#pdf-glass)" stroke="#334155" stroke-width="2.2"/>
      <path d="M8.8 11.4A14.3 14.3 0 0 1 31.2 11.4" stroke="#22C55E" stroke-width="3" stroke-linecap="round"/>
      <path d="M33.3 14.8A14.3 14.3 0 0 1 28.5 31.3" stroke="#F59E0B" stroke-width="3" stroke-linecap="round"/>
      <path d="M24.2 33.7A14.3 14.3 0 0 1 6.7 14.8" stroke="#FF1244" stroke-width="3" stroke-linecap="round"/>
      <path d="M10.5 19.2H13.6L16.4 14.2L20 26.2L23.8 15.2L26.2 19.2H29.5" stroke="#F8FAFC" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="20" cy="26.2" r="2.4" fill="url(#pdf-sphere)"/>
    </svg>`;

    const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>VibeLens Sentiment Report</title>
  <style>
    @page { size: A4; margin: 11mm; }
    * { box-sizing: border-box; print-color-adjust: exact; -webkit-print-color-adjust: exact; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; background: #ffffff; margin: 0; line-height: 1.4; font-size: 12px; }
    .topbar { height: 3px; background: ${badgeColor}; border-radius: 3px; margin-bottom: 10px; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; margin-bottom: 10px; }
    .brand-wrap { display: flex; align-items: center; gap: 10px; }
    .kicker { font-size: 9px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #64748b; font-family: ui-monospace, monospace; }
    .brand { font-size: 19px; font-weight: 800; letter-spacing: -0.02em; color: #0f172a; line-height: 1.1; }
    .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 10px; }
    .meta-box { border: 1px solid #e2e8f0; border-radius: 6px; padding: 6px 8px; background: #f8fafc; }
    .meta-box .k { font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; font-family: ui-monospace, monospace; }
    .meta-box .v { font-size: 11px; font-weight: 600; color: #0f172a; margin-top: 1px; }
    .card { border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px 12px; margin-bottom: 9px; background: #ffffff; break-inside: avoid; }
    .verdict-card { border-color: ${badgeColor}45; background: ${softBg}; display: flex; justify-content: space-between; align-items: center; }
    .section-title { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #475569; margin-bottom: 5px; font-family: ui-monospace, monospace; }
    .quote { border-left: 3px solid #cbd5e1; padding-left: 10px; font-size: 12.5px; color: #0f172a; white-space: pre-wrap; word-break: break-word; }
    .pill { display: inline-block; padding: 4px 12px; border-radius: 999px; color: #ffffff; font-weight: 700; font-size: 13px; background: ${badgeColor}; }
    .conf-big { font-size: 22px; font-weight: 800; font-family: ui-monospace, monospace; color: #0f172a; }
    .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
    .bar-row { margin: 5px 0; }
    .bar-head { display: flex; justify-content: space-between; font-size: 11px; margin-bottom: 2px; font-weight: 600; }
    .track { height: 7px; background: #e2e8f0; border-radius: 999px; overflow: hidden; }
    .fill-pos { height: 100%; background: #16a34a; }
    .fill-neu { height: 100%; background: #d97706; }
    .fill-neg { height: 100%; background: #e11d48; }
    .kv-row { display: flex; justify-content: space-between; padding: 4px 0; border-bottom: 1px solid #f1f5f9; font-size: 11px; }
    .kv-row:last-child { border-bottom: 0; }
    .tbl { width: 100%; border-collapse: collapse; font-size: 11px; }
    .tbl th { text-align: left; font-size: 9px; text-transform: uppercase; color: #64748b; border-bottom: 1px solid #e2e8f0; padding: 4px; font-family: ui-monospace, monospace; }
    .tbl td { padding: 4px; border-bottom: 1px solid #f1f5f9; }
    .tag { display: inline-block; padding: 1px 7px; border-radius: 999px; font-size: 9.5px; font-weight: 600; }
    .tag-pos { background: #dcfce7; color: #166534; }
    .tag-neg { background: #ffe4e6; color: #9f1239; }
    .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
    .tokens-line { font-family: ui-monospace, monospace; font-size: 10.5px; color: #334155; background: #f8fafc; padding: 6px 8px; border-radius: 6px; border: 1px solid #e2e8f0; word-break: break-word; }
    .footer { margin-top: 10px; border-top: 1px solid #e2e8f0; padding-top: 7px; font-size: 9.5px; color: #64748b; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="topbar"></div>
  <div class="header">
    <div class="brand-wrap">
      ${logoSvg}
      <div>
        <div class="brand">VibeLens</div>
        <div class="kicker">Sentiment Analysis Report</div>
      </div>
    </div>
    <div class="mono" style="font-size:10.5px;color:#475569;">${esc(new Date().toLocaleString())}</div>
  </div>

  <div class="meta-grid">
    <div class="meta-box"><div class="k">Model</div><div class="v mono">${esc(result.model_version || "v2.0.0")}</div></div>
    <div class="meta-box"><div class="k">Language</div><div class="v">${esc(result.language || "Detected")}</div></div>
    <div class="meta-box"><div class="k">Latency</div><div class="v mono">${latencyMs !== null ? `${esc(latencyMs)} ms` : "—"}</div></div>
    <div class="meta-box"><div class="k">Status</div><div class="v">${result.low_confidence || result.ood_detected ? "Uncertain / OOD" : "Calibrated"}</div></div>
  </div>

  <div class="card verdict-card">
    <div>
      <div class="section-title" style="margin-bottom:4px;">Predicted Sentiment</div>
      <span class="pill">${esc(result.label)}</span>
    </div>
    <div style="text-align:right;">
      <div class="section-title" style="margin-bottom:1px;">Confidence</div>
      <div class="conf-big">${esc(confPct)}%</div>
    </div>
  </div>

  <div class="card">
    <div class="section-title">Input Comment</div>
    <div class="quote">${esc(displayComment)}</div>
  </div>

  <div class="two-col">
    <div class="card">
      <div class="section-title">Class Probabilities</div>
      <div class="bar-row"><div class="bar-head"><span>Positive</span><span class="mono">${esc(posPct)}%</span></div><div class="track"><div class="fill-pos" style="width:${posPct}%"></div></div></div>
      <div class="bar-row"><div class="bar-head"><span>Neutral</span><span class="mono">${esc(neuPct)}%</span></div><div class="track"><div class="fill-neu" style="width:${neuPct}%"></div></div></div>
      <div class="bar-row"><div class="bar-head"><span>Negative</span><span class="mono">${esc(negPct)}%</span></div><div class="track"><div class="fill-neg" style="width:${negPct}%"></div></div></div>
    </div>
    ${baselineHtml || `<div class="card"><div class="section-title">Summary</div><p style="margin:0;font-size:11.5px;">${esc(explanation)}</p></div>`}
  </div>

  <div class="card">
    <div class="section-title">Explanation</div>
    <p style="margin:0;font-size:12px;color:#1e293b;">${esc(explanation)}</p>
  </div>

  ${attrHtml}

  <div class="card">
    <div class="section-title">Preprocessed Tokens (${cleanedTokens.length})</div>
    <div class="tokens-line">${esc(cleanedTokens.slice(0, 28).join(" · ")) || "—"}</div>
  </div>

  <div class="footer">
    <span>VibeLens Analytics · Calibrated Ensemble · Attribution weights reflect statistical association, not causal proof.</span>
    <span>social-senti.vercel.app</span>
  </div>
</body>
</html>`;

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      iframe.remove();
      return;
    }
    doc.open();
    doc.write(html);
    doc.close();

    const triggerPrint = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        window.setTimeout(() => iframe.remove(), 1000);
      }
    };
    window.setTimeout(triggerPrint, 120);
  }

  function handleSelectExample(grp, item) {
    const nextHint = {
      group: grp.group,
      platform: grp.platform,
      warningTag: item.warningTag || null,
    };
    setText(item.text);
    setSelectedHint(nextHint);
    runPrediction(item.text, nextHint, { scroll: true });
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

  const charCount = text.length;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const overLimit = charCount > MAX_CHARS;
  const cleanedTokens = result?.cleaned_text
    ? result.cleaned_text.split(/\s+/).filter(Boolean)
    : [];

  return (
    <div className="space-y-6 sm:space-y-8">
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
                className="h-full rounded-full bg-gradient-to-r from-[#FFA97B] via-[#E00000] to-[#9FED72] transition-[width] duration-300"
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
          <div className="px-4 sm:px-6 py-3 border-b border-slate-700/70 bg-[#161F2E]/90 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF5F56]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#FFBD2E]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#27C93F]" />
              </div>
              <label
                htmlFor="comment-input"
                className="text-xs font-mono uppercase tracking-[0.06em] text-[#E2E8F0] font-semibold"
              >
                Comment Input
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
              <HoldButton
                size="sm"
                radius={999}
                holdTime={650}
                fillColor="#2563eb"
                doneLabel="Loaded"
                onHold={handleRandomSample}
                onTap={handleRandomSample}
              >
                Random
              </HoldButton>
              <HoldButton
                size="sm"
                radius={999}
                holdTime={650}
                fillColor="#2563eb"
                doneLabel="Pasted"
                onHold={handlePasteClipboard}
                onTap={handlePasteClipboard}
              >
                Paste
              </HoldButton>
            </div>
          </div>

          <div className="p-4 sm:p-6 space-y-4">
            <textarea
              id="comment-input"
              rows={5}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (validationError) setValidationError("");
              }}
              onKeyDown={handleKeyDown}
              placeholder="Paste a YouTube comment, Tweet, Facebook post, Instagram caption, or product review..."
              className="glass-well w-full rounded-2xl px-4 py-3.5 text-sm sm:text-base text-[#F1F5F9] placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#E00000]/30 focus:border-[#E00000]/50 resize-y"
            />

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
                  <HoldButton
                    size="sm"
                    radius={14}
                    holdTime={900}
                    fillColor="#dc3745"
                    doneLabel="Cleared"
                    onHold={() => {
                      setText("");
                      setResult(null);
                      setValidationError("");
                      setSelectedHint(null);
                    }}
                  >
                    Hold to clear
                  </HoldButton>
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
          ref={resultRegionRef}
          className={`scroll-mt-24 lg:col-span-5 xl:col-span-4 editorial-card p-5 sm:p-6 min-h-[296px] flex flex-col justify-between ${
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
                  Ready to Analyze
                </p>
                <p className="text-xs text-[#94A3B8] max-w-xs mx-auto leading-relaxed">
                  Submit a comment or tap a platform sample below to inspect
                  class probabilities, TF-IDF baseline agreement, and NLTK
                  tokens.
                </p>
              </div>
            </div>
          ) : (
            <PixelCard
              key={`${result.cleaned_text}-${result.label}-${latencyMs ?? 0}`}
              variant={
                result.label === "Positive"
                  ? "green"
                  : result.label === "Negative"
                  ? "pink"
                  : "yellow"
              }
              shape="square"
              origin="center"
              gap={5}
              pixelSize={2.4}
              speed={35}
              revealDuration={620}
              spotlight={0.5}
              glow={0.32}
              opacity={0.42}
              fade={0.85}
              trigger="always"
              radius={20}
              clickPulse
              intro
              noFocus
              theme="dark"
              className="p-4 sm:p-5"
            >
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3 rounded-xl bg-[#0B0E14]/92 border border-white/10 px-4 py-3.5">
                <div className="space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[11px] font-mono font-semibold uppercase tracking-[0.07em] text-[#CBD5E1]">
                      Prediction
                    </p>
                    {latencyMs !== null && (
                      <span className="text-[11px] font-mono text-[#CBD5E1]">
                        · {latencyMs} ms
                      </span>
                    )}
                    {result.model_version && (
                      <span className="text-[11px] font-mono text-[#CBD5E1]">
                        · {result.model_version}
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
                    {result.language && (
                      <span className="px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-[11px] font-mono text-[#CBD5E1]">
                        {result.language}
                      </span>
                    )}
                  </div>
                </div>
                <ConfidenceGauge
                  value={result.confidence}
                  label={result.label}
                />
              </div>

              {(result.low_confidence || result.ood_detected) && (
                <div className="rounded-xl border border-[#FFA97B] bg-[#FFA97B]/20 px-3.5 py-2 text-xs text-[#FBBF24]">
                  <span className="font-semibold">
                    {result.ood_detected ? "Out-of-distribution / Unsupported input:" : "Model is unsure:"}
                  </span>{" "}
                  {result.ood_detected
                    ? "This text contains an unsupported script or zero in-vocabulary tokens; confidence is calibrated accordingly."
                    : "Top class probability or margin is low (ambiguous or mixed phrasing)."}
                </div>
              )}

              {selectedHint?.warningTag && (
                <div className="glass-well rounded-xl px-3.5 py-2 text-xs text-[#CBD5E1]">
                  Note: Sarcastic comments use positive surface words without
                  conversational context.
                </div>
              )}

              {/* Interactive Probability Bars */}
              <div className="space-y-2">
                {["Positive", "Neutral", "Negative"].map((cls) => {
                  const prob = result.probabilities?.[cls] ?? 0;
                  const baseProb = result.baseline?.probabilities?.[cls];
                  const pct = (prob * 100).toFixed(1);
                  const isWinner = result.label === cls;
                  const isFocused = activeProbClass === cls;
                  const isDimmed = activeProbClass !== null && !isFocused;
                  const barGradient =
                    cls === "Positive"
                      ? "bg-gradient-to-r from-[#16A34A] to-[#4ADE80]"
                      : cls === "Negative"
                      ? "bg-gradient-to-r from-[#E11D48] to-[#FF4D6D]"
                      : "bg-gradient-to-r from-[#D97706] to-[#FBBF24]";
                  return (
                    <button
                      key={cls}
                      type="button"
                      onMouseEnter={() => setActiveProbClass(cls)}
                      onMouseLeave={() => setActiveProbClass(null)}
                      onClick={() =>
                        setActiveProbClass((prev) => (prev === cls ? null : cls))
                      }
                      className={`w-full text-left rounded-xl px-3 py-2 border-0 transition-[background-color,opacity,box-shadow] duration-200 focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 ${
                        isFocused
                          ? "bg-[#161D2A] ring-1 ring-white/25"
                          : "bg-[#0B0E14] hover:bg-[#111722]"
                      } ${isDimmed ? "opacity-75" : "opacity-100"}`}
                    >
                      <div className="flex justify-between items-center text-xs mb-1.5">
                        <span
                          className={
                            isWinner
                              ? "font-semibold text-white"
                              : "font-medium text-[#CBD5E1]"
                          }
                        >
                          {cls}
                        </span>
                        <span className="flex items-center gap-2 font-mono">
                          {isFocused && typeof baseProb === "number" && (
                            <span className="text-[10px] text-[#CBD5E1]">
                              base {(baseProb * 100).toFixed(1)}%
                            </span>
                          )}
                          <span
                            className={
                              isWinner
                                ? "font-semibold text-white"
                                : "font-medium text-[#E2E8F0]"
                            }
                          >
                            {pct}%
                          </span>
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
                    </button>
                  );
                })}
              </div>

              {/* Interactive 3-Tab Result Inspector */}
              <div className="pt-2 border-t border-white/10 space-y-3">
                <div
                  role="tablist"
                  aria-label="Analysis details"
                  className="relative grid grid-cols-3 p-1 rounded-xl bg-[#0B0E14] border border-white/10"
                >
                  <div
                    aria-hidden="true"
                    className="absolute top-1 bottom-1 left-1 w-[calc((100%-8px)/3)] rounded-lg bg-[#1E2532] border border-white/15 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
                    style={{
                      transform: `translate3d(${
                        (resultTab === "explain" ? 0 : resultTab === "baseline" ? 1 : 2) * 100
                      }%, 0, 0)`,
                    }}
                  />
                  {[
                    { id: "explain", label: "Explain" },
                    { id: "baseline", label: "Baseline" },
                    { id: "tokens", label: `Tokens (${cleanedTokens.length})` },
                  ].map((tab) => {
                    const active = resultTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setResultTab(tab.id)}
                        className={`relative z-10 min-h-[36px] px-2 py-1.5 rounded-lg text-xs font-mono appearance-none border-0 bg-transparent focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 transition-colors ${
                          active
                            ? "text-white font-semibold"
                            : "text-[#CBD5E1] hover:text-white"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {resultTab === "explain" && (
                  <div className="glass-well rounded-xl px-3.5 py-3 space-y-2.5 animate-fade-up">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-mono uppercase tracking-[0.06em] text-[#A3B3C6] font-semibold">
                        Why this result?
                      </p>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              `${result.label} (${(
                                result.confidence * 100
                              ).toFixed(1)}%) | ${result.language || ""} | cleaned: ${result.cleaned_text}`,
                              "summary"
                            )
                          }
                          className="appearance-none px-2.5 py-1 rounded-md bg-[#141A24] hover:bg-[#1E2636] border border-white/15 text-[11px] font-mono text-[#E2E8F0] transition-colors"
                        >
                          {copiedKey === "summary" ? "Copied" : "Copy"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const blob = new Blob([JSON.stringify(result, null, 2)], {
                              type: "application/json",
                            });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `vibelens-analysis-${result.label?.toLowerCase() || "result"}.json`;
                            a.click();
                            URL.revokeObjectURL(url);
                          }}
                          className="appearance-none px-2.5 py-1 rounded-md bg-[#141A24] hover:bg-[#1E2636] border border-white/15 text-[11px] font-mono text-[#E2E8F0] transition-colors"
                        >
                          Export JSON
                        </button>
                      </div>
                    </div>
                    <p className="text-xs text-[#E2E8F0] leading-relaxed">
                      {buildResultExplanation(result, cleanedTokens)}
                    </p>
                    {Array.isArray(result.attributions) && result.attributions.length > 0 && (
                      <div className="pt-1 space-y-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          {result.attributions.map((attr, idx) => (
                            <button
                              key={`${attr.token}-${idx}`}
                              type="button"
                              title="Click to copy token"
                              onClick={() => handleCopy(attr.token, `attr-${idx}`)}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono border transition-transform active:scale-95 ${
                                attr.direction === "supports"
                                  ? "bg-[#22C55E]/10 border-[#22C55E]/30 text-[#4ADE80] hover:bg-[#22C55E]/20"
                                  : "bg-[#FF1244]/10 border-[#FF1244]/30 text-[#FB7185] hover:bg-[#FF1244]/20"
                              }`}
                            >
                              <span>
                                {copiedKey === `attr-${idx}` ? "Copied" : attr.token}
                              </span>
                              <span className="opacity-80">
                                {attr.impact >= 0 ? "+" : ""}
                                {Number(attr.impact).toFixed(2)}
                              </span>
                            </button>
                          ))}
                        </div>
                        <p className="text-[11px] font-mono text-[#CBD5E1]">
                          Token attributions show linear TF-IDF association with the predicted class, not causal proof.
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {resultTab === "baseline" && (
                  <div className="glass-well rounded-xl px-3.5 py-3 space-y-3 animate-fade-up">
                    {result.baseline ? (
                      <>
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2">
                            <PythonLogo className="w-5 h-5 shrink-0" />
                            <div>
                              <span className="block text-[10px] font-mono uppercase tracking-[0.06em] text-[#94A3B8]">
                                TF-IDF + LogReg Baseline
                              </span>
                              <span className="text-[11px] font-medium text-[#F1F5F9]">
                                {result.baseline.label === result.label
                                  ? "Agrees with Champion Ensemble"
                                  : "Differs from Champion Ensemble"}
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

                        <div className="space-y-1.5 pt-1 border-t border-white/10">
                          {["Positive", "Neutral", "Negative"].map((cls) => {
                            const ensP = (result.probabilities?.[cls] ?? 0) * 100;
                            const baseP = (result.baseline.probabilities?.[cls] ?? 0) * 100;
                            const diff = ensP - baseP;
                            return (
                              <div
                                key={cls}
                                className="flex items-center justify-between text-[11px] font-mono"
                              >
                                <span className="text-[#94A3B8] w-20">{cls}</span>
                                <span className="text-[#F1F5F9]">
                                  Ens {ensP.toFixed(1)}% · Base {baseP.toFixed(1)}%
                                </span>
                                <span
                                  className={
                                    Math.abs(diff) < 1
                                      ? "text-[#94A3B8]"
                                      : diff > 0
                                      ? "text-[#4ADE80]"
                                      : "text-[#FB7185]"
                                  }
                                >
                                  {diff >= 0 ? "+" : ""}
                                  {diff.toFixed(1)}%
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    ) : (
                      <p className="text-xs text-[#94A3B8]">
                        Baseline comparison unavailable for this response.
                      </p>
                    )}
                  </div>
                )}

                {resultTab === "tokens" && (
                  <div className="glass-well rounded-xl px-3.5 py-3 space-y-2.5 animate-fade-up">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-[11px] font-mono uppercase tracking-[0.07em] text-[#A3B3C6]">
                        What the model saw ({cleanedTokens.length} tokens)
                      </p>
                      <HoldButton
                        size="sm"
                        radius={999}
                        holdTime={550}
                        fillColor="#2563eb"
                        doneLabel="Copied"
                        onHold={() => handleCopy(result.cleaned_text, "tokens")}
                        onTap={() => handleCopy(result.cleaned_text, "tokens")}
                      >
                        {copiedKey === "tokens" ? "Copied" : "Copy tokens"}
                      </HoldButton>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {cleanedTokens.map((tok, idx) => (
                        <button
                          key={`${tok}-${idx}`}
                          type="button"
                          title="Click to copy token"
                          onClick={() => handleCopy(tok, `tok-${idx}`)}
                          className={`px-2 py-0.5 rounded-md border font-mono text-[11px] transition-transform active:scale-95 ${getTokenChipClass(
                            tok
                          )}`}
                        >
                          {copiedKey === `tok-${idx}` ? "copied" : tok}
                        </button>
                      ))}
                    </div>

                    <p className="text-[11px] font-mono text-[#A3B3C6]">
                      Pipeline: NLTK TweetTokenizer + WordNet + negation scope · Maxlen:{" "}
                      {telemetry?.maxlen || MODEL_MAXLEN}
                    </p>
                  </div>
                )}
              </div>

              {/* ChatGPT-style Icon Action & Feedback Bar */}
              <div className="pt-2 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {/* Thumbs Up */}
                    <button
                      type="button"
                      title="Good prediction"
                      aria-label="Good prediction"
                      disabled={feedbackState.status === "submitting"}
                      onClick={() => handleReviewFeedback(true)}
                      className={`appearance-none border-0 p-2 rounded-lg transition-colors disabled:opacity-50 ${
                        feedbackState.vote === "up"
                          ? "text-[#4ADE80] bg-[#142A1E]"
                          : "text-[#94A3B8] bg-transparent hover:text-white hover:bg-[#171E2B]"
                      }`}
                    >
                      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M7 10v12" />
                        <path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z" />
                      </svg>
                    </button>

                    {/* Thumbs Down */}
                    <button
                      type="button"
                      title="Incorrect prediction"
                      aria-label="Incorrect prediction"
                      disabled={feedbackState.status === "submitting"}
                      onClick={() =>
                        setFeedbackState((prev) => ({
                          status: prev.status === "choosing" ? "idle" : "choosing",
                          message: "",
                          vote: prev.vote,
                        }))
                      }
                      className={`appearance-none border-0 p-2 rounded-lg transition-colors disabled:opacity-50 ${
                        feedbackState.vote === "down" || feedbackState.status === "choosing"
                          ? "text-[#FB7185] bg-[#2C141A]"
                          : "text-[#94A3B8] bg-transparent hover:text-white hover:bg-[#171E2B]"
                      }`}
                    >
                      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M17 14V2" />
                        <path d="M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z" />
                      </svg>
                    </button>

                    {/* Download PDF Report */}
                    <button
                      type="button"
                      title="Download PDF report"
                      aria-label="Download PDF report"
                      onClick={handleExportPdfReport}
                      className="appearance-none border-0 p-2 rounded-lg bg-transparent text-[#94A3B8] hover:text-white hover:bg-[#171E2B] transition-colors"
                    >
                      <svg className="w-[18px] h-[18px]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                        <path d="M12 18v-6" />
                        <path d="m9 15 3 3 3-3" />
                      </svg>
                    </button>
                  </div>

                  {feedbackState.status === "saved" && (
                    <span className="text-[11px] font-mono text-[#4ADE80]">
                      Feedback saved
                    </span>
                  )}
                </div>

                {feedbackState.status === "choosing" && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0B0E14]/92 border border-white/15 px-3 py-2.5 animate-fade-up">
                    <span className="text-xs font-medium text-[#E2E8F0]">
                      Select the correct sentiment:
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {["Positive", "Neutral", "Negative"].map((lbl) => (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => handleReviewFeedback(false, lbl)}
                          className="appearance-none min-h-[32px] px-2.5 py-1 rounded-lg bg-[#141A24] hover:bg-[#1E2636] border border-white/15 text-xs font-medium text-[#F1F5F9] transition-colors"
                        >
                          {lbl}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setFeedbackState({ status: "idle", message: "", vote: null })}
                        className="appearance-none border-0 bg-transparent hover:bg-[#171E2B] rounded-lg px-2 py-1 text-xs text-[#CBD5E1] hover:text-white transition-colors"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {feedbackState.status === "error" && (
                  <p className="text-[11px] text-[#FB7185]">
                    {feedbackState.message}
                  </p>
                )}
              </div>
            </div>
            </PixelCard>
          )}
        </div>
      </div>

      {/* Direct Interactive Examples Deck */}
      <section className="editorial-card p-5 sm:p-6 space-y-5">
        <div>
          <h2 className="font-bold tracking-tight text-lg sm:text-xl text-[#F1F5F9]">
            Try Platform Examples
          </h2>
          <p className="text-xs sm:text-sm text-[#94A3B8]">
            Platform labels are style hints only — the model never uses platform as an input feature.
          </p>
        </div>

        <div id="browse-examples-panel" className="space-y-4">
          <div
            role="tablist"
            aria-label="Example platforms"
            className="flex flex-wrap gap-2"
            onKeyDown={(e) => {
              const keys = ["ArrowRight", "ArrowLeft", "Home", "End"];
              if (!keys.includes(e.key)) return;
              e.preventDefault();
              const currentIdx = EXAMPLE_GROUPS.findIndex(
                (g) => g.platform === activeExamplePlatform
              );
              let nextIdx = currentIdx;
              if (e.key === "ArrowRight") {
                nextIdx = (currentIdx + 1) % EXAMPLE_GROUPS.length;
              } else if (e.key === "ArrowLeft") {
                nextIdx =
                  (currentIdx - 1 + EXAMPLE_GROUPS.length) %
                  EXAMPLE_GROUPS.length;
              } else if (e.key === "Home") {
                nextIdx = 0;
              } else if (e.key === "End") {
                nextIdx = EXAMPLE_GROUPS.length - 1;
              }
              const nextPlatform = EXAMPLE_GROUPS[nextIdx].platform;
              setActiveExamplePlatform(nextPlatform);
              setDeckAnchorPlatform(nextPlatform);
              setActiveSwapIndex(0);
              const buttons = e.currentTarget.querySelectorAll('[role="tab"]');
              buttons[nextIdx]?.focus();
            }}
          >
            {EXAMPLE_GROUPS.map((grp) => {
              const selected = activeExamplePlatform === grp.platform;
              return (
                <button
                  key={`tab-${grp.platform}`}
                  type="button"
                  role="tab"
                  tabIndex={selected ? 0 : -1}
                  aria-selected={selected}
                  onClick={() => {
                    setActiveExamplePlatform(grp.platform);
                    setDeckAnchorPlatform(grp.platform);
                    setActiveSwapIndex(0);
                  }}
                  className={`appearance-none inline-flex items-center gap-2 px-3.5 min-h-[42px] rounded-full text-xs sm:text-[13px] font-medium border focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 transition-colors ${
                    selected
                      ? "!bg-[#FF1244] text-white border-[#FF1244]"
                      : "!bg-[#0F141D] text-[#CBD5E1] border-white/10 hover:text-white hover:border-white/25"
                  }`}
                >
                  <PlatformLogo
                    platform={grp.platform}
                    className="w-[18px] h-[18px] shrink-0"
                    idSuffix={`tab-${grp.platform}`}
                  />
                  <span>{grp.platform}</span>
                </button>
              );
            })}
          </div>

          <div className="h-[340px] sm:h-[430px] relative">
            <CardSwap
              key={`${deckAnchorPlatform}-${isMobileViewport ? "sm" : "lg"}`}
              width={isMobileViewport ? 310 : 560}
              height={isMobileViewport ? 235 : 285}
              cardDistance={isMobileViewport ? 14 : 48}
              verticalDistance={isMobileViewport ? 18 : 48}
              depth={isMobileViewport ? 45 : 80}
              skewAmount={isMobileViewport ? 2 : 4}
              visibleCards={isMobileViewport ? 3 : 4}
              hoverSpread={isMobileViewport ? 0.04 : 0.12}
              delay={4500}
              autoplay={true}
              pauseOnHover={true}
              draggable={true}
              theme="dark"
              onChange={(idx) => {
                setActiveSwapIndex(idx);
                const entry = allExamples[idx];
                if (entry) setActiveExamplePlatform(entry.grp.platform);
              }}
              onCardClick={(idx) => {
                if (idx === activeSwapIndex) {
                  const entry = allExamples[idx];
                  if (entry) handleSelectExample(entry.grp, entry.item);
                }
              }}
            >
              {allExamples.map(({ grp, item }) => (
                <Card key={`${grp.platform}-${item.label}`}>
                  <div className="h-full p-6 sm:p-7 flex flex-col justify-between gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-2 text-xs sm:text-sm font-mono font-semibold text-[#F1F5F9]">
                        <PlatformLogo
                          platform={grp.platform}
                          className="w-5 h-5 shrink-0"
                          idSuffix={`swap-${grp.platform}-${item.label}`}
                        />
                        <span>{grp.platform}</span>
                      </span>
                      {item.warningTag && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase tracking-[0.05em] bg-[#F59E0B]/15 text-[#FBBF24] border border-[#F59E0B]/40">
                          {item.warningTag}
                        </span>
                      )}
                      {item.highlightTag && (
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase tracking-[0.05em] bg-[#22C55E]/15 text-[#4ADE80] border border-[#22C55E]/40">
                          {item.highlightTag}
                        </span>
                      )}
                    </div>

                    <div className="space-y-2">
                      <p className="text-base sm:text-lg font-bold text-white">
                        {item.label}
                      </p>
                      <p className="text-sm sm:text-base text-[#F1F5F9] leading-relaxed">
                        &ldquo;{item.text}&rdquo;
                      </p>
                    </div>

                    <div className="flex items-center justify-between text-xs font-mono text-[#94A3B8] pt-2.5 border-t border-white/10">
                      <span>{grp.group}</span>
                      <span className="text-[#FF4D73] font-medium">
                        Click front card to analyze →
                      </span>
                    </div>
                  </div>
                </Card>
              ))}
            </CardSwap>
          </div>
        </div>
      </section>
    </div>
  );
}
