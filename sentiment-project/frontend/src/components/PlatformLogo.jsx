import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";

/**
 * Official vector brand marks for social media platforms and ML/web stack technologies.
 */

function BrandIconDefs({ uid, children }) {
  return (
    <defs>
      {/* 3D Convex Optical Glass Dome */}
      <radialGradient id={`${uid}-glass`} cx="34%" cy="28%" r="72%">
        <stop offset="0%" stopColor="#2A3A52" />
        <stop offset="38%" stopColor="#141C2B" />
        <stop offset="78%" stopColor="#0A0F18" />
        <stop offset="100%" stopColor="#05080E" />
      </radialGradient>

      {/* Glossy Glass Reflection Crescent */}
      <linearGradient id={`${uid}-sheen`} x1="10" y1="8" x2="26" y2="24" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.48" />
        <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.10" />
        <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
      </linearGradient>

      {/* 3D Gunmetal Bezel Rim */}
      <linearGradient id={`${uid}-bezel`} x1="6" y1="6" x2="34" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#64748B" />
        <stop offset="45%" stopColor="#1E293B" />
        <stop offset="100%" stopColor="#090D16" />
      </linearGradient>

      {/* 3D Cylindrical Brushed-Steel Handle (cross-axis gradient) */}
      <linearGradient id={`${uid}-handle`} x1="40" y1="33" x2="33" y2="40" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#334155" />
        <stop offset="32%" stopColor="#E2E8F0" />
        <stop offset="52%" stopColor="#FFFFFF" />
        <stop offset="75%" stopColor="#64748B" />
        <stop offset="100%" stopColor="#1E293B" />
      </linearGradient>

      {/* 3D Copper/Amber Collar */}
      <linearGradient id={`${uid}-collar`} x1="34" y1="28" x2="28" y2="34" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#9A3412" />
        <stop offset="42%" stopColor="#FED7AA" />
        <stop offset="75%" stopColor="#EA580C" />
        <stop offset="100%" stopColor="#431407" />
      </linearGradient>

      {/* 3D Sentiment Spectrum Gradients */}
      <linearGradient id={`${uid}-pos`} x1="7" y1="8" x2="32" y2="12" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#22C55E" />
        <stop offset="50%" stopColor="#86EFAC" />
        <stop offset="100%" stopColor="#16A34A" />
      </linearGradient>
      <linearGradient id={`${uid}-neu`} x1="34" y1="14" x2="28" y2="32" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#FDE68A" />
        <stop offset="50%" stopColor="#F59E0B" />
        <stop offset="100%" stopColor="#B45309" />
      </linearGradient>
      <linearGradient id={`${uid}-neg`} x1="24" y1="35" x2="6" y2="14" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#9F1239" />
        <stop offset="50%" stopColor="#FF1244" />
        <stop offset="100%" stopColor="#FB7185" />
      </linearGradient>

      {/* 3D Glossy Crimson Sphere */}
      <radialGradient id={`${uid}-sphere`} cx="35%" cy="30%" r="65%">
        <stop offset="0%" stopColor="#FFE4E9" />
        <stop offset="30%" stopColor="#FF335F" />
        <stop offset="75%" stopColor="#D90429" />
        <stop offset="100%" stopColor="#6B0214" />
      </radialGradient>

      {/* Soft Cast Shadow */}
      <filter id={`${uid}-shadow`} x="-20%" y="-20%" width="145%" height="145%">
        <feDropShadow dx="0" dy="1.8" stdDeviation="1.4" floodColor="#000000" floodOpacity="0.6" />
      </filter>
      {children}
    </defs>
  );
}

function BrandIconMark({ uid, glassOpacity = 1 }) {
  return (
    <>
      <g filter={`url(#${uid}-shadow)`}>
        {/* 3D Handle Shadow + Metallic Barrel */}
        <path
          d="M31 31L42 42"
          stroke={`url(#${uid}-handle)`}
          strokeWidth="5.2"
          strokeLinecap="round"
        />
        {/* 3D Copper Collar Ring */}
        <path
          d="M29.6 29.6L32.8 32.8"
          stroke={`url(#${uid}-collar)`}
          strokeWidth="5.4"
          strokeLinecap="round"
        />

        {/* 3D Beveled Outer Housing */}
        <circle cx="20" cy="20" r="16" fill={`url(#${uid}-bezel)`} />
        <circle
          cx="20"
          cy="20"
          r="15.4"
          stroke="#FFFFFF"
          strokeOpacity="0.16"
          strokeWidth="0.7"
        />

        {/* Deep Recessed Inner Optical Well */}
        <circle cx="20" cy="20" r="13.8" fill={`url(#${uid}-glass)`} fillOpacity={glassOpacity} />
        <circle
          cx="20"
          cy="20"
          r="13.5"
          stroke="#000000"
          strokeOpacity={0.65 * glassOpacity}
          strokeWidth="1.2"
        />
      </g>

      {/* 3D Raised Sentiment Spectrum Inlays */}
      <circle
        cx="20"
        cy="20"
        r="14.3"
        stroke="#020617"
        strokeOpacity="0.75"
        strokeWidth="3.6"
      />
      <path
        d="M8.8 11.4A14.3 14.3 0 0 1 31.2 11.4"
        stroke={`url(#${uid}-pos)`}
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <path
        d="M33.3 14.8A14.3 14.3 0 0 1 28.5 31.3"
        stroke={`url(#${uid}-neu)`}
        strokeWidth="3.1"
        strokeLinecap="round"
      />
      <path
        d="M24.2 33.7A14.3 14.3 0 0 1 6.7 14.8"
        stroke={`url(#${uid}-neg)`}
        strokeWidth="3.1"
        strokeLinecap="round"
      />

      {/* 3D Convex Glass Dome Reflection Crescent & Bottom Caustic */}
      <path
        d="M9.6 17.5C9.6 11.5 14.2 7.6 20.5 7.6C24.2 7.6 27.3 9.2 29.1 11.8C25.8 10.6 22.1 10.8 18.2 12.2C14.1 13.7 11.3 15.8 9.6 17.5Z"
        fill={`url(#${uid}-sheen)`}
      />
      <path
        d="M15.5 30.8A11.4 11.4 0 0 0 30.4 23.8"
        stroke="#38BDF8"
        strokeOpacity="0.22"
        strokeWidth="1.1"
        strokeLinecap="round"
      />

      {/* 3D Embossed 'V' Vibe Waveform */}
      <g opacity={glassOpacity}>
        <path
          d="M10.5 20H13.6L16.4 15L20 27L23.8 16L26.2 20H29.5"
          stroke="#000000"
          strokeOpacity="0.55"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M10.5 19.2H13.6L16.4 14.2L20 26.2L23.8 15.2L26.2 19.2H29.5"
          stroke="#F8FAFC"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 3D Glossy Crimson Sphere at V Apex */}
        <circle cx="20" cy="26.8" r="2.4" fill="#000000" fillOpacity="0.45" />
        <circle cx="20" cy="26.2" r="2.4" fill={`url(#${uid}-sphere)`} />
      </g>
    </>
  );
}

export function BrandLogo({ className = "w-14 h-14" }) {
  const uid = useId().replace(/:/g, "");

  return (
    <svg
      className={className}
      viewBox="0 0 46 46"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="VibeLens Logo"
    >
      <BrandIconDefs uid={uid} />
      <BrandIconMark uid={uid} />
    </svg>
  );
}

const WORDMARK_LETTERS = ["V", "i", "b", "e", "L", "e", "n", "s"];
const FALLBACK_GLYPHS = [
  { x: 55, cx: 64 },
  { x: 73, cx: 76.5 },
  { x: 80, cx: 88 },
  { x: 96, cx: 103.5 },
  { x: 112, cx: 119.5 },
  { x: 127, cx: 134.5 },
  { x: 142, cx: 150 },
  { x: 158, cx: 165 },
];

export function BrandLockup({ className = "h-12 w-auto", animateIntro = false }) {
  const uid = useId().replace(/:/g, "");
  const measureRef = useRef(null);
  const [glyphs, setGlyphs] = useState(FALLBACK_GLYPHS);
  const [sweep, setSweep] = useState(() => ({
    active: animateIntro,
    lensX: animateIntro ? 156 : 2,
    glassOpacity: animateIntro ? 0.35 : 1,
    ruleProgress: animateIntro ? 0 : 1,
  }));

  useLayoutEffect(() => {
    if (!animateIntro) return;
    const el = measureRef.current;
    if (!el || typeof el.getExtentOfChar !== "function") return;
    try {
      const next = WORDMARK_LETTERS.map((_, i) => {
        const box = el.getExtentOfChar(i);
        return { x: box.x, cx: box.x + box.width / 2 };
      });
      if (next.length === WORDMARK_LETTERS.length) {
        setGlyphs(next);
      }
    } catch {
      // keep fallback positions
    }
  }, [animateIntro]);

  useEffect(() => {
    if (!animateIntro) {
      setSweep({ active: false, lensX: 2, glassOpacity: 1, ruleProgress: 1 });
      return undefined;
    }

    let rafId = 0;
    const DURATION = 1400;
    const START_X = 158;
    const END_X = 2;
    const startTime = performance.now();

    const easeInOutCubic = (t) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const tick = (now) => {
      const raw = Math.min(1, (now - startTime) / DURATION);
      const eased = easeInOutCubic(raw);
      const lensX = START_X + (END_X - START_X) * eased;
      // Glass becomes solid as the lens docks into its final resting position at x=2
      const dockBlend = Math.max(0, Math.min(1, (raw - 0.78) / 0.22));
      const glassOpacity = 0.32 + 0.68 * dockBlend;
      const ruleProgress = Math.max(0, Math.min(1, (raw - 0.15) / 0.75));

      setSweep({
        active: raw < 1,
        lensX,
        glassOpacity,
        ruleProgress,
      });

      if (raw < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [animateIntro]);

  const lensCenterX = sweep.lensX + 20;

  return (
    <svg
      className={className}
      viewBox="0 0 212 50"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="VibeLens"
      style={{ overflow: "visible" }}
    >
      <BrandIconDefs uid={uid} />

      {/* Hidden reference text to measure exact per-character x positions */}
      {animateIntro && (
        <text
          ref={measureRef}
          x="55"
          y="31"
          fontFamily="'Space Grotesk', 'Inter', system-ui, -apple-system, sans-serif"
          fontSize="28"
          fontWeight="700"
          letterSpacing="-0.8"
          opacity="0"
          aria-hidden="true"
        >
          VibeLens
        </text>
      )}

      {/* Integrated Wordmark */}
      {animateIntro ? (
        <g>
          {WORDMARK_LETTERS.map((ch, i) => {
            const g = glyphs[i] || FALLBACK_GLYPHS[i];
            const dist = Math.abs(lensCenterX - g.cx);
            const focus = sweep.active
              ? Math.pow(Math.max(0, 1 - dist / 24), 1.4)
              : 0;
            const scale = 1 + 0.42 * focus;
            const liftY = -1.6 * focus;
            return (
              <g
                key={i}
                style={{
                  transform: `translate3d(0, ${liftY.toFixed(2)}px, 0) scale(${scale.toFixed(3)})`,
                  transformOrigin: `${g.cx}px 23px`,
                }}
              >
                <text
                  x={g.x}
                  y="31"
                  fill="#FFFFFF"
                  fontFamily="'Space Grotesk', 'Inter', system-ui, -apple-system, sans-serif"
                  fontSize="28"
                  fontWeight="700"
                >
                  {ch}
                </text>
              </g>
            );
          })}
        </g>
      ) : (
        <text
          x="55"
          y="31"
          fill="#FFFFFF"
          fontFamily="'Space Grotesk', 'Inter', system-ui, -apple-system, sans-serif"
          fontSize="28"
          fontWeight="700"
          letterSpacing="-0.8"
        >
          VibeLens
        </text>
      )}

      {/* Precision 3-Class Optical Spectrum Rule */}
      <g
        opacity={0.9 * sweep.ruleProgress}
        style={
          animateIntro
            ? {
                transform: `scaleX(${sweep.ruleProgress.toFixed(3)})`,
                transformOrigin: "180px 39px",
              }
            : undefined
        }
      >
        <rect x="56" y="38" width="54" height="2" rx="1" fill={`url(#${uid}-pos)`} />
        <rect x="114" y="38" width="24" height="2" rx="1" fill={`url(#${uid}-neu)`} />
        <rect x="142" y="38" width="38" height="2" rx="1" fill={`url(#${uid}-neg)`} />
      </g>

      {/* Magnifying Glass (rendered above wordmark so it sweeps across letters and docks at x=2) */}
      <g transform={`translate(${sweep.lensX.toFixed(2)}, 2)`}>
        <BrandIconMark uid={uid} glassOpacity={sweep.glassOpacity} />
      </g>
    </svg>
  );
}

export function YouTubeLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="YouTube"
    >
      <path
        d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814Z"
        fill="#FF0000"
      />
      <path d="M9.545 15.568V8.432L15.818 12l-6.273 3.568Z" fill="#FFFFFF" />
    </svg>
  );
}

export function TwitterLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Twitter"
    >
      <path
        d="M23.643 4.937c-.835.37-1.732.62-2.675.733a4.67 4.67 0 0 0 2.048-2.578 9.3 9.3 0 0 1-2.958 1.13 4.66 4.66 0 0 0-7.938 4.25 13.229 13.229 0 0 1-9.602-4.868c-.4.69-.63 1.49-.63 2.342A4.66 4.66 0 0 0 3.96 9.824a4.647 4.647 0 0 1-2.11-.583v.06a4.66 4.66 0 0 0 3.737 4.568 4.692 4.692 0 0 1-2.104.08 4.661 4.661 0 0 0 4.352 3.234 9.348 9.348 0 0 1-5.786 1.995 9.5 9.5 0 0 1-1.112-.065 13.175 13.175 0 0 0 7.14 2.093c8.57 0 13.255-7.098 13.255-13.254 0-.2-.005-.402-.014-.602a9.47 9.47 0 0 0 2.323-2.41l.002-.003Z"
        fill="#1D9BF0"
      />
    </svg>
  );
}

export function XLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="X"
    >
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

export function FacebookLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Facebook"
    >
      <path
        d="M24 12c0-6.627-5.373-12-12-12S0 5.373 0 12c0 5.99 4.388 10.954 10.125 11.854V15.47H7.078V12h3.047V9.356c0-3.007 1.792-4.668 4.533-4.668 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874V12h3.328l-.532 3.469h-2.796v8.385C19.612 22.954 24 17.99 24 12Z"
        fill="#1877F2"
      />
      <path
        d="M16.671 15.469 17.203 12h-3.328V9.749c0-.949.465-1.874 1.956-1.874h1.513V4.922s-1.374-.235-2.686-.235c-2.741 0-4.533 1.661-4.533 4.668V12H7.078v3.469h3.047v8.385a12.09 12.09 0 0 0 3.75 0v-8.385h2.796Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function InstagramLogo({ className = "w-5 h-5", idSuffix = "ig" }) {
  const gradId = `ig-grad-${idSuffix}`;
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Instagram"
    >
      <defs>
        <radialGradient
          id={gradId}
          cx="30%"
          cy="107%"
          r="150%"
          fx="30%"
          fy="107%"
        >
          <stop offset="0%" stopColor="#FDF497" />
          <stop offset="5%" stopColor="#FDF497" />
          <stop offset="45%" stopColor="#FD5949" />
          <stop offset="60%" stopColor="#D6249F" />
          <stop offset="90%" stopColor="#285AEB" />
        </radialGradient>
      </defs>
      <rect width="24" height="24" rx="6" fill={`url(#${gradId})`} />
      <rect
        x="3.7"
        y="3.7"
        width="16.6"
        height="16.6"
        rx="4.4"
        stroke="#FFFFFF"
        strokeWidth="1.9"
      />
      <circle
        cx="12"
        cy="12"
        r="3.8"
        stroke="#FFFFFF"
        strokeWidth="1.9"
      />
      <circle cx="17.1" cy="6.9" r="1.15" fill="#FFFFFF" />
    </svg>
  );
}

export function RedditLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Reddit"
    >
      <circle cx="12" cy="12" r="12" fill="#FF4500" />
      <path
        d="M19.6 12.1a1.75 1.75 0 0 0-2.96-1.26c-1.18-.82-2.78-1.35-4.56-1.42l.78-3.66 2.54.54a1.25 1.25 0 1 0 .26-1.22l-2.85-.6a.38.38 0 0 0-.45.29l-.88 4.12c-1.82.05-3.46.58-4.66 1.41a1.75 1.75 0 1 0-1.93 2.86c-.05.27-.08.55-.08.84 0 2.68 3.13 4.86 6.99 4.86s6.99-2.18 6.99-4.86c0-.29-.03-.57-.08-.85a1.75 1.75 0 0 0 .89-1.05ZM8.95 13.35a1.25 1.25 0 1 1 2.5 0 1.25 1.25 0 0 1-2.5 0Zm6.98 3.3c-.86.86-2.5 1.02-3.93 1.02s-3.07-.17-3.93-1.02a.36.36 0 0 1 .51-.51c.54.54 1.85.81 3.42.81s2.88-.27 3.42-.81a.36.36 0 0 1 .51.51Zm-.38-2.05a1.25 1.25 0 1 1 0-2.5 1.25 1.25 0 0 1 0 2.5Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function LinkedInLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="LinkedIn"
    >
      <rect width="24" height="24" rx="4" fill="#0A66C2" />
      <path
        d="M7.2 18.5H4.4V9.5h2.8v9ZM5.8 8.27a1.62 1.62 0 1 1 0-3.25 1.62 1.62 0 0 1 0 3.25ZM19.6 18.5h-2.8v-4.38c0-1.05-.02-2.39-1.46-2.39-1.46 0-1.68 1.14-1.68 2.31v4.46H10.9V9.5h2.68v1.23h.04c.37-.71 1.29-1.46 2.65-1.46 2.83 0 3.35 1.86 3.35 4.29v4.94h-.02Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function HinglishYouTubeLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Hinglish YouTube"
    >
      <path
        d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814Z"
        fill="#FF0000"
      />
      <path d="M9.545 15.568V8.432L15.818 12l-6.273 3.568Z" fill="#FFFFFF" />
      <circle cx="19.5" cy="18.5" r="4.2" fill="#FFFFFF" />
      <path d="M16.1 16.5a3.8 3.8 0 0 1 6.8 0h-6.8Z" fill="#FF9933" />
      <path d="M16.1 20.5a3.8 3.8 0 0 0 6.8 0h-6.8Z" fill="#138808" />
      <circle cx="19.5" cy="18.5" r="0.85" fill="#000080" />
    </svg>
  );
}

export function HindiLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Hindi"
    >
      <clipPath id="hindi-flag-clip">
        <rect width="24" height="24" rx="6" />
      </clipPath>
      <g clipPath="url(#hindi-flag-clip)">
        <rect x="0" y="0" width="24" height="8" fill="#FF9933" />
        <rect x="0" y="8" width="24" height="8" fill="#FFFFFF" />
        <rect x="0" y="16" width="24" height="8" fill="#138808" />
        <circle
          cx="12"
          cy="12"
          r="3.1"
          stroke="#000080"
          strokeWidth="1.15"
        />
        <circle cx="12" cy="12" r="0.7" fill="#000080" />
        <path
          d="M12 9v6M9 12h6M9.88 9.88l4.24 4.24M14.12 9.88l-4.24 4.24"
          stroke="#000080"
          strokeWidth="0.6"
        />
      </g>
      <rect
        x="0.4"
        y="0.4"
        width="23.2"
        height="23.2"
        rx="5.6"
        stroke="#26150E"
        strokeOpacity="0.14"
        strokeWidth="0.8"
      />
    </svg>
  );
}

export function GenericSocialLogo({ className = "w-5 h-5" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3.6 9h16.8M3.6 15h16.8M12 3a14.5 14.5 0 0 1 0 18M12 3a14.5 14.5 0 0 0 0 18" />
    </svg>
  );
}

export function PlatformLogo({ platform = "", className = "w-5 h-5", idSuffix = "" }) {
  const norm = String(platform).toLowerCase();
  if (norm.includes("hinglish")) {
    return <HinglishYouTubeLogo className={className} />;
  }
  if (norm.includes("hindi")) {
    return <HindiLogo className={className} />;
  }
  if (norm.includes("youtube") || norm === "yt" || norm.endsWith("-yt")) {
    return <YouTubeLogo className={className} />;
  }
  if (norm.includes("twitter") || norm.includes("tweet")) {
    return <TwitterLogo className={className} />;
  }
  if (norm === "x" || norm.startsWith("x-") || norm.startsWith("x ")) {
    return <XLogo className={className} />;
  }
  if (norm.includes("facebook") || norm === "fb") {
    return <FacebookLogo className={className} />;
  }
  if (norm.includes("instagram") || norm === "ig") {
    return (
      <InstagramLogo
        className={className}
        idSuffix={idSuffix || norm.replace(/[^a-z0-9]/g, "") || "default"}
      />
    );
  }
  if (norm.includes("reddit")) {
    return <RedditLogo className={className} />;
  }
  if (norm.includes("linkedin")) {
    return <LinkedInLogo className={className} />;
  }
  return <GenericSocialLogo className={className} />;
}

export function PlatformChip({ platform, className = "", idSuffix = "" }) {
  if (!platform) return null;
  return (
    <span
      className={`glass-pill inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium text-[#F1F5F9] ${className}`}
    >
      <PlatformLogo
        platform={platform}
        className="w-[18px] h-[18px] shrink-0"
        idSuffix={idSuffix}
      />
      <span>{platform}</span>
    </span>
  );
}

/* Official Tech Stack Vector Logos */

export function TensorFlowLogo({ className = "w-6 h-6" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="TensorFlow"
    >
      <path
        d="M1.292 5.856 11.54 0v24l-4.095-2.378V7.603l-6.168 3.564.015-5.31Zm21.43 5.311-.014-5.31L12.46 0v24l4.095-2.378V14.87l3.092 1.788-.018-4.618-3.074-1.756V7.603l6.168 3.564Z"
        fill="#FF6F00"
      />
    </svg>
  );
}

export function PythonLogo({ className = "w-6 h-6" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Python"
    >
      <path
        d="M11.914 0C5.82 0 6.2 2.656 6.2 2.656l.007 2.752h5.814v.826H3.9S0 5.789 0 11.969c0 6.18 3.403 5.96 3.403 5.96h2.03v-2.867s-.109-3.42 3.35-3.42h5.766s3.24.052 3.24-3.148V3.202S18.28 0 11.914 0ZM8.708 1.85a1.046 1.046 0 1 1 0 2.092 1.046 1.046 0 0 1 0-2.092Z"
        fill="#3776AB"
      />
      <path
        d="M12.086 24c6.094 0 5.714-2.656 5.714-2.656l-.007-2.752h-5.814v-.826h8.121S24 18.211 24 12.031c0-6.18-3.403-5.96-3.403-5.96h-2.03v2.867s.109 3.42-3.35 3.42H9.451s-3.24-.052-3.24 3.148v5.292S5.72 24 12.086 24Zm3.206-1.85a1.046 1.046 0 1 1 0-2.092 1.046 1.046 0 0 1 0 2.092Z"
        fill="#FFD43B"
      />
    </svg>
  );
}

export function FastApiLogo({ className = "w-6 h-6" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="FastAPI"
    >
      <circle cx="12" cy="12" r="12" fill="#009688" />
      <path
        d="M13.36 4.8 6.96 13.2h4.68l-1 6 6.4-8.4h-4.68l1-6Z"
        fill="#FFFFFF"
      />
    </svg>
  );
}

export function ReactLogo({ className = "w-6 h-6" }) {
  return (
    <svg
      className={className}
      viewBox="-11.5 -10.232 23 20.463"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="React"
    >
      <circle r="2.05" fill="#087EA4" />
      <g stroke="#087EA4" strokeWidth="1.1">
        <ellipse rx="11" ry="4.2" />
        <ellipse rx="11" ry="4.2" transform="rotate(60)" />
        <ellipse rx="11" ry="4.2" transform="rotate(120)" />
      </g>
    </svg>
  );
}

export function HuggingFaceLogo({ className = "w-6 h-6" }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Hugging Face"
    >
      <circle cx="12" cy="12" r="11" fill="#FFD21E" />
      <circle cx="8.7" cy="9.7" r="1.25" fill="#191B1E" />
      <circle cx="15.3" cy="9.7" r="1.25" fill="#191B1E" />
      <path
        d="M8.3 13.1c.7 2 2.1 3 3.7 3s3-1 3.7-3"
        stroke="#191B1E"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <circle cx="6.2" cy="11.8" r="1" fill="#FF9D0B" />
      <circle cx="17.8" cy="11.8" r="1" fill="#FF9D0B" />
    </svg>
  );
}
