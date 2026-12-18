import { useId } from "react";

const CHARACTER_THEMES = {
  Positive: {
    title: "Radiant Guardian",
    subtitle: "Warm, uplifting & positive energy",
    badge: "GOOD VIBE",
    ring: "border-[#22C55E]/40 bg-gradient-to-b from-[#071F14]/95 via-[#0B1713]/95 to-[#090C10]",
    pill: "bg-[#22C55E]/15 text-[#4ADE80] border-[#22C55E]/35",
    glow: "rgba(34, 197, 94, 0.24)",
  },
  Negative: {
    title: "Fiery Imp",
    subtitle: "Sharp frustration & critical heat",
    badge: "DEVIL VIBE",
    ring: "border-[#FF1244]/40 bg-gradient-to-b from-[#250811]/95 via-[#180A10]/95 to-[#090C10]",
    pill: "bg-[#FF1244]/15 text-[#FB7185] border-[#FF1244]/35",
    glow: "rgba(255, 18, 68, 0.26)",
  },
  Neutral: {
    title: "Calm Observer",
    subtitle: "Balanced, factual & steady tone",
    badge: "NORMAL VIBE",
    ring: "border-[#F59E0B]/35 bg-gradient-to-b from-[#17161B]/95 via-[#11141C]/95 to-[#090C10]",
    pill: "bg-[#F59E0B]/15 text-[#FBBF24] border-[#F59E0B]/35",
    glow: "rgba(245, 158, 11, 0.20)",
  },
};

function CharacterArtwork({ label }) {
  const uid = useId().replace(/:/g, "");

  if (label === "Positive") {
    return (
      <svg
        viewBox="0 0 180 180"
        className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-[0_14px_28px_rgba(34,197,94,0.32)]"
        fill="none"
        aria-label="Positive angel guardian character"
      >
        <defs>
          <radialGradient id={`${uid}-aura`} cx="50%" cy="48%" r="50%">
            <stop offset="0%" stopColor="#4ADE80" stopOpacity="0.4" />
            <stop offset="100%" stopColor="#4ADE80" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-head`} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#86EFAC" />
            <stop offset="55%" stopColor="#22C55E" />
            <stop offset="100%" stopColor="#14532D" />
          </radialGradient>
          <linearGradient id={`${uid}-halo`} x1="50" y1="22" x2="130" y2="42" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="50%" stopColor="#FACC15" />
            <stop offset="100%" stopColor="#EAB308" />
          </linearGradient>
        </defs>

        <circle cx="90" cy="95" r="76" fill={`url(#${uid}-aura)`} />

        {/* Angel Wings */}
        <path
          d="M44 102C22 92 16 70 28 58C38 66 48 78 52 94Z"
          fill="#DCFCE7"
          fillOpacity="0.88"
        />
        <path
          d="M136 102C158 92 164 70 152 58C142 66 132 78 128 94Z"
          fill="#DCFCE7"
          fillOpacity="0.88"
        />

        {/* Golden Halo */}
        <ellipse
          cx="90"
          cy="32"
          rx="32"
          ry="8.5"
          stroke={`url(#${uid}-halo)`}
          strokeWidth="5.5"
        />

        {/* Body */}
        <path
          d="M54 152C56 126 70 116 90 116C110 116 124 126 126 152H54Z"
          fill="#16A34A"
        />
        {/* Head */}
        <circle cx="90" cy="86" r="38" fill={`url(#${uid}-head)`} />
        {/* Happy Arc Eyes */}
        <path
          d="M71 82C73 76 80 76 82 82"
          stroke="#052E16"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <path
          d="M98 82C100 76 107 76 109 82"
          stroke="#052E16"
          strokeWidth="4"
          strokeLinecap="round"
        />
        {/* Rosy Cheeks */}
        <circle cx="66" cy="92" r="5" fill="#FCA5A5" fillOpacity="0.55" />
        <circle cx="114" cy="92" r="5" fill="#FCA5A5" fillOpacity="0.55" />
        {/* Big Warm Smile */}
        <path
          d="M75 97C80 107 100 107 105 97"
          stroke="#052E16"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        {/* Sparkles */}
        <path d="M36 44L39 51L46 54L39 57L36 64L33 57L26 54L33 51Z" fill="#FEF08A" />
        <path d="M144 40L146 45L151 47L146 49L144 54L142 49L137 47L142 45Z" fill="#86EFAC" />
      </svg>
    );
  }

  if (label === "Negative") {
    return (
      <svg
        viewBox="0 0 180 180"
        className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-[0_14px_28px_rgba(255,18,68,0.36)]"
        fill="none"
        aria-label="Negative devil imp character"
      >
        <defs>
          <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FF1244" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#FF1244" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${uid}-head`} cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FB7185" />
            <stop offset="50%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#6B0214" />
          </radialGradient>
          <linearGradient id={`${uid}-horn`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="100%" stopColor="#EA580C" />
          </linearGradient>
        </defs>

        <circle cx="90" cy="95" r="76" fill={`url(#${uid}-aura)`} />

        {/* Devil Tail */}
        <path
          d="M122 142C146 140 156 120 148 106"
          stroke="#E11D48"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path d="M148 98L157 109L141 112Z" fill="#FB7185" />

        {/* Devil Horns */}
        <path
          d="M58 58C46 38 50 22 64 26C64 38 69 48 74 52Z"
          fill={`url(#${uid}-horn)`}
        />
        <path
          d="M122 58C134 38 130 22 116 26C116 38 111 48 106 52Z"
          fill={`url(#${uid}-horn)`}
        />

        {/* Body */}
        <path
          d="M54 152C56 126 70 116 90 116C110 116 124 126 126 152H54Z"
          fill="#9F1239"
        />
        {/* Head */}
        <circle cx="90" cy="86" r="38" fill={`url(#${uid}-head)`} />
        {/* Sharp Angled Brows + Glowing Eyes */}
        <path d="M66 74L83 80" stroke="#2D040D" strokeWidth="4.5" strokeLinecap="round" />
        <path d="M114 74L97 80" stroke="#2D040D" strokeWidth="4.5" strokeLinecap="round" />
        <circle cx="76" cy="85" r="4.5" fill="#FEF08A" />
        <circle cx="104" cy="85" r="4.5" fill="#FEF08A" />
        {/* Grumpy / Mischievous Frown + Fang */}
        <path
          d="M74 105C81 97 99 97 106 105"
          stroke="#2D040D"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
        <path d="M78 102L81 108L84 101Z" fill="#FFFFFF" />
      </svg>
    );
  }

  // Neutral: Calm normal observer character
  return (
    <svg
      viewBox="0 0 180 180"
      className="w-40 h-40 sm:w-44 sm:h-44 drop-shadow-[0_14px_28px_rgba(245,158,11,0.24)]"
      fill="none"
      aria-label="Neutral calm observer character"
    >
      <defs>
        <radialGradient id={`${uid}-aura`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.30" />
          <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${uid}-head`} cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="60%" stopColor="#94A3B8" />
          <stop offset="100%" stopColor="#334155" />
        </radialGradient>
      </defs>

      <circle cx="90" cy="95" r="76" fill={`url(#${uid}-aura)`} />

      {/* Body */}
      <path
        d="M54 152C56 126 70 116 90 116C110 116 124 126 126 152H54Z"
        fill="#475569"
      />
      {/* Head */}
      <circle cx="90" cy="86" r="38" fill={`url(#${uid}-head)`} />
      {/* Balanced Glasses */}
      <rect x="64" y="75" width="21" height="14" rx="5" stroke="#0F172A" strokeWidth="3.2" fill="#0F172A" fillOpacity="0.18" />
      <rect x="95" y="75" width="21" height="14" rx="5" stroke="#0F172A" strokeWidth="3.2" fill="#0F172A" fillOpacity="0.18" />
      <path d="M85 82H95" stroke="#0F172A" strokeWidth="3.2" />
      <circle cx="74.5" cy="82" r="2.8" fill="#0F172A" />
      <circle cx="105.5" cy="82" r="2.8" fill="#0F172A" />
      {/* Steady Neutral Mouth */}
      <path d="M77 102H103" stroke="#0F172A" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}

export default function SentimentVibeCharacter({ result, onFlipBack }) {
  const label = result?.label || "Neutral";
  const theme = CHARACTER_THEMES[label] || CHARACTER_THEMES.Neutral;
  const pct = Math.round((result?.confidence || 0) * 100);

  return (
    <div
      className={`h-full w-full rounded-2xl border p-5 sm:p-6 flex flex-col items-center justify-between text-center select-none ${theme.ring}`}
      style={{ boxShadow: `inset 0 1px 0 rgba(255,255,255,0.08), 0 18px 40px -22px ${theme.glow}` }}
    >
      <div className="w-full flex items-center justify-between gap-2">
        <span className={`px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold border ${theme.pill}`}>
          {theme.badge} · {pct}%
        </span>
        <button
          type="button"
          onClick={onFlipBack}
          className="px-3 py-1.5 rounded-full bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-mono text-[#F1F5F9] transition-colors"
        >
          ↻ Back to Metrics
        </button>
      </div>

      <div className="my-auto py-4 flex flex-col items-center gap-3">
        <CharacterArtwork label={label} />
        <div className="space-y-1">
          <h3 className="text-xl sm:text-2xl font-bold text-white tracking-tight">
            {theme.title}
          </h3>
          <p className="text-xs sm:text-sm text-[#CBD5E1] max-w-xs">
            {theme.subtitle}
          </p>
        </div>
        {result?.language && (
          <span className="px-2.5 py-0.5 rounded-full bg-white/[0.06] border border-white/10 text-[11px] font-mono text-[#94A3B8]">
            {result.language} · {result.model_version || "v2.0.0"}
          </span>
        )}
      </div>

      <p className="text-[11px] font-mono text-[#94A3B8]">
        Tap &ldquo;Back to Metrics&rdquo; to inspect probabilities &amp; token attributions
      </p>
    </div>
  );
}
