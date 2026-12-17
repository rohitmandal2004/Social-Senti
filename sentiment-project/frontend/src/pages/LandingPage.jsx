import { memo, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { fetchMetrics } from "../api";
import { BrandLogo, PlatformLogo, TensorFlowLogo } from "../components/PlatformLogo";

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

const PlatformCarousel = memo(function PlatformCarousel() {
  return (
    <div className="pt-2 platform-carousel-viewport">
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
                className="glass-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-[#F1F5F9] shrink-0 select-none"
              >
                <PlatformLogo
                  platform={p.name}
                  className="w-5 h-5 shrink-0"
                  idSuffix={`landing-${dupIdx}-${p.name}`}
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
  );
});

function SlideToStart({ onComplete, disabled, isMobile }) {
  const trackRef = useRef(null);
  const dragRef = useRef({ active: false, pointerId: null, startX: 0, maxTravel: 1 });
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [unlocked, setUnlocked] = useState(false);

  const KNOB_SIZE = isMobile ? 42 : 54;
  const PAD = 5;

  function getMaxTravel() {
    const w = trackRef.current?.clientWidth || 320;
    return Math.max(1, w - KNOB_SIZE - PAD * 2);
  }

  function triggerUnlock(maxTravel) {
    setUnlocked(true);
    setOffset(maxTravel);
    setDragging(false);
    onComplete?.();
  }

  function onPointerDown(e) {
    if (disabled || unlocked || e.button > 0) return;
    const maxTravel = getMaxTravel();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX - offset,
      maxTravel,
    };
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  }

  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    const next = Math.min(d.maxTravel, Math.max(0, e.clientX - d.startX));
    setOffset(next);
    if (next >= d.maxTravel * 0.84) {
      d.active = false;
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {}
      triggerUnlock(d.maxTravel);
    }
  }

  function onPointerUp(e) {
    const d = dragRef.current;
    if (!d.active || d.pointerId !== e.pointerId) return;
    d.active = false;
    setDragging(false);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {}
    if (!unlocked) setOffset(0);
  }

  const maxTravel = getMaxTravel();
  const progress = Math.min(1, Math.max(0, offset / maxTravel));

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label="Slide to get started"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress * 100)}
      onKeyDown={(e) => {
        if (disabled || unlocked) return;
        if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
          e.preventDefault();
          triggerUnlock(getMaxTravel());
        }
      }}
      className="relative w-full max-w-[330px] sm:max-w-[380px] h-[52px] sm:h-[64px] rounded-full bg-[#111722]/90 backdrop-blur-md border border-white/20 shadow-[inset_0_2px_10px_rgba(0,0,0,0.65),0_16px_32px_-14px_rgba(0,0,0,0.85)] select-none touch-none overflow-hidden focus-visible:outline-2 focus-visible:outline-[#38BDF8] focus-visible:outline-offset-2"
    >
      {/* Progressive cherry-red glass fill behind the knob */}
      <div
        aria-hidden="true"
        className={`absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#FF1244]/75 to-[#C80E36]/85 ${
          dragging ? "" : "transition-all duration-300 ease-out"
        }`}
        style={{
          width: `${Math.max(KNOB_SIZE + PAD * 2, offset + KNOB_SIZE + PAD * 2)}px`,
          opacity: 0.25 + progress * 0.75,
        }}
      />

      {/* Centered prompt text */}
      <div
        className="absolute inset-0 flex items-center justify-center pl-12 pr-5 pointer-events-none"
        style={{ opacity: unlocked ? 1 : Math.max(0, 1 - progress * 1.9) }}
      >
        <span className="text-sm sm:text-base font-semibold tracking-tight text-[#F1F5F9]">
          {unlocked ? "Opening VibeLens..." : "Slide to Get Started"}
        </span>
      </div>

      {/* Draggable glass knob */}
      <div
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        className={`absolute top-[5px] left-[5px] w-[42px] h-[42px] sm:w-[54px] sm:h-[54px] rounded-full flex items-center justify-center bg-gradient-to-b from-[#FF2957] to-[#C80E36] border border-white/45 shadow-[inset_0_1px_1px_rgba(255,255,255,0.55),0_4px_12px_rgba(0,0,0,0.5)] text-white ${
          dragging ? "cursor-grabbing scale-[0.97]" : "cursor-grab transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
        }`}
        style={{
          transform: `translate3d(${offset}px, 0, 0)`,
        }}
      >
        <svg
          className="w-5 h-5"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          aria-hidden="true"
        >
          <path
            d="M5 12h14m-6-6 6 6-6 6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const navigate = useNavigate();
  const prefersReduced =
    typeof window !== "undefined"
      ? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      : false;
  const [logoVisible, setLogoVisible] = useState(prefersReduced);
  const [introSettled, setIntroSettled] = useState(prefersReduced);
  const [flippingOut, setFlippingOut] = useState(false);
  const [telemetry, setTelemetry] = useState(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 639px)").matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 639px)");
    const sync = () => setIsMobile(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (prefersReduced) return undefined;
    const raf = requestAnimationFrame(() => setLogoVisible(true));
    const timer = window.setTimeout(() => {
      setIntroSettled(true);
    }, 1300);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
    };
  }, [prefersReduced]);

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

  function handleGetStarted() {
    if (flippingOut) return;
    if (prefersReduced) {
      navigate("/analyze");
      return;
    }
    setFlippingOut(true);
    window.setTimeout(() => {
      navigate("/analyze", { state: { fromLandingFlip: true } });
    }, 560);
  }

  return (
    <div
      className={`relative h-[100dvh] sm:min-h-[100dvh] sm:h-auto flex flex-col items-center justify-between px-3 sm:px-6 lg:px-10 py-3 sm:py-8 lg:py-10 overflow-hidden sm:overflow-x-hidden ${
        flippingOut ? "page-flip-exit" : ""
      }`}
    >
      {/* Subtle radial spotlight behind logo during intro splash */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed inset-0 transition-opacity duration-[1100ms] ease-out ${
          logoVisible && !introSettled ? "opacity-100" : "opacity-0"
        }`}
        style={{
          background:
            "radial-gradient(circle 340px at 50% 46%, rgba(255, 18, 68, 0.10) 0%, rgba(74, 222, 128, 0.05) 45%, transparent 78%)",
        }}
      />

      <div className="w-full max-w-[1460px] mx-auto flex-1 min-h-0 flex flex-col items-center justify-evenly sm:justify-between gap-2 sm:gap-6">
        {/* Brand: Appears big & centered, then glides smoothly to the top */}
        <div
          className={`shrink-0 transition-all duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform flex flex-col items-center gap-2 max-w-full ${
            logoVisible ? "opacity-100" : "opacity-0"
          }`}
          style={{
            transform: !logoVisible
              ? `translate3d(0, 26vh, 0) scale(${isMobile ? 1.18 : 1.56})`
              : introSettled
              ? "translate3d(0, 0, 0) scale(1)"
              : `translate3d(0, 25vh, 0) scale(${isMobile ? 1.1 : 1.38})`,
          }}
        >
          <div className="inline-flex items-center gap-3 sm:gap-5 max-w-full">
            <BrandLogo className="w-[56px] h-[56px] sm:w-20 sm:h-20 lg:w-24 lg:h-24 shrink-0 drop-shadow-md" />
            <div className="text-left min-w-0">
              <span className="text-[27px] sm:text-4xl lg:text-5xl font-bold tracking-tight block leading-none">
                <span className="text-[#F1F5F9]">Vibe</span>
                <span className="text-[#4ADE80]">Lens</span>
              </span>
              <span
                className={`text-[10px] sm:text-xs lg:text-sm font-mono uppercase text-[#A3B3C6] block mt-1 sm:mt-2 transition-all duration-[900ms] ease-out ${
                  introSettled
                    ? "tracking-[0.12em] sm:tracking-[0.2em] opacity-100"
                    : "tracking-[0.14em] sm:tracking-[0.3em] opacity-90"
                }`}
              >
                Decode · Analyze · Feel
              </span>
            </div>
          </div>
        </div>

        {/* Compact Language & Architecture Bar on Mobile */}
        <div
          className={`sm:hidden flex items-center justify-center gap-2 text-[10px] font-mono text-[#94A3B8] transition-all duration-700 ${
            introSettled ? "opacity-100" : "opacity-0"
          }`}
        >
          <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[#E2E8F0]">
            English · Hinglish · Hindi
          </span>
          <span className="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[#4ADE80]">
            3-Class Softmax
          </span>
        </div>

        {/* Main Hero Content */}
        <section
          className={`w-full relative overflow-hidden rounded-[20px] sm:rounded-[28px] bg-gradient-to-br from-[#141B27] via-[#10151F] to-[#0B0F17] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_28px_60px_-24px_rgba(0,0,0,0.85)] p-3.5 sm:p-8 lg:p-11 transition-all duration-[1050ms] delay-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            introSettled
              ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
              : "opacity-0 translate-y-8 scale-[0.985] pointer-events-none"
          }`}
        >
          <div className="relative z-10 space-y-3 sm:space-y-6 lg:space-y-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-8 lg:gap-12 items-center">
              <div className="lg:col-span-7 space-y-2 sm:space-y-5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 sm:gap-2.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-full bg-white/[0.06] border border-white/15 text-[10px] sm:text-xs font-mono uppercase tracking-[0.08em] text-[#E2E8F0]">
                    <span className="w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full bg-[#22C55E]" />
                    Sentiment Analysis
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-0.5 sm:py-1 rounded-full bg-white/[0.06] border border-white/15 text-[10px] sm:text-xs font-mono text-[#E2E8F0]">
                    <TensorFlowLogo className="w-3.5 h-3.5 sm:w-[18px] sm:h-[18px]" />
                    Bi-LSTM · TF-IDF · NLTK
                  </span>
                </div>

                <h1 className="text-[22px] sm:text-5xl lg:text-[58px] font-bold tracking-tight leading-[1.08] text-[#F8FAFC]">
                  Cross-Platform{" "}
                  <span className="text-[#CBD5E1]">Comment Sentiment</span>
                </h1>

                <p className="text-[11.5px] sm:text-base lg:text-lg text-[#CBD5E1] max-w-2xl leading-relaxed">
                  Analyze social comments across English, Hinglish, and Hindi into{" "}
                  <span className="inline-block px-1.5 sm:px-2 py-0.5 rounded-full bg-[#22C55E]/20 border border-[#22C55E]/35 text-[#4ADE80] font-semibold text-[10.5px] sm:text-sm">
                    Positive
                  </span>
                  ,{" "}
                  <span className="inline-block px-1.5 sm:px-2 py-0.5 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/35 text-[#FBBF24] font-semibold text-[10.5px] sm:text-sm">
                    Neutral
                  </span>
                  , or{" "}
                  <span className="inline-block px-1.5 sm:px-2 py-0.5 rounded-full bg-[#FF1244]/20 border border-[#FF1244]/35 text-[#FB7185] font-semibold text-[10.5px] sm:text-sm">
                    Negative
                  </span>{" "}
                  with live baseline comparison.
                </p>

                {/* Moving Platform Logos Carousel */}
                <PlatformCarousel />
              </div>

              {/* Refined Model Snapshot (without Full Metrics link) */}
              <div className="lg:col-span-5 rounded-xl sm:rounded-2xl bg-[#0B0F17]/90 border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] p-2.5 sm:p-5 lg:p-6 space-y-2 sm:space-y-4">
                <div className="pb-1 sm:pb-2.5 border-b border-white/10">
                  <span className="text-[10px] sm:text-xs font-mono uppercase tracking-[0.08em] text-[#E2E8F0] font-semibold">
                    Model Snapshot
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 sm:gap-3.5">
                  <div className="rounded-lg sm:rounded-xl bg-[#121824] border border-white/10 border-t-2 border-t-[#FF1244] px-2.5 py-1.5 sm:px-4 sm:py-3.5">
                    <span className="block text-[9px] sm:text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      Bi-LSTM Acc
                    </span>
                    <span className="font-mono text-sm sm:text-xl lg:text-2xl font-bold text-white mt-0.5 block">
                      {telemetry
                        ? `${(telemetry.accuracy * 100).toFixed(1)}%`
                        : "62.7%"}
                    </span>
                  </div>
                  <div className="rounded-lg sm:rounded-xl bg-[#121824] border border-white/10 border-t-2 border-t-[#38BDF8] px-2.5 py-1.5 sm:px-4 sm:py-3.5">
                    <span className="block text-[9px] sm:text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      TF-IDF Base
                    </span>
                    <span className="font-mono text-sm sm:text-xl lg:text-2xl font-bold text-white mt-0.5 block">
                      {telemetry?.baseline
                        ? `${(telemetry.baseline.accuracy * 100).toFixed(1)}%`
                        : "63.5%"}
                    </span>
                  </div>
                  <div className="rounded-lg sm:rounded-xl bg-[#121824] border border-white/10 border-t-2 border-t-[#22C55E] px-2.5 py-1.5 sm:px-4 sm:py-3.5">
                    <span className="block text-[9px] sm:text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      Corpus
                    </span>
                    <span className="font-mono text-sm sm:text-lg lg:text-xl font-bold text-white mt-0.5 block">
                      {telemetry?.rows_after_cleaning
                        ? telemetry.rows_after_cleaning.toLocaleString()
                        : "44,890"}
                    </span>
                  </div>
                  <div className="rounded-lg sm:rounded-xl bg-[#121824] border border-white/10 border-t-2 border-t-[#F59E0B] px-2.5 py-1.5 sm:px-4 sm:py-3.5">
                    <span className="block text-[9px] sm:text-[11px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      Seq / Vocab
                    </span>
                    <span className="font-mono text-sm sm:text-lg lg:text-xl font-bold text-white mt-0.5 block">
                      {telemetry ? `${telemetry.maxlen} / 25k` : "27 / 25k"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Core Capabilities Strip (compact on mobile, detailed on desktop) */}
            <div className="grid grid-cols-3 gap-1.5 sm:gap-4 pt-3 sm:pt-6 border-t border-white/10">
              <div className="rounded-lg sm:rounded-xl bg-[#0B0F17]/75 border border-white/10 px-2.5 py-2 sm:px-4 sm:py-3.5">
                <p className="text-[10px] sm:text-xs font-mono uppercase tracking-wider text-[#4ADE80] font-semibold truncate">
                  01 · Analyze
                </p>
                <p className="text-[10px] sm:text-sm text-[#CBD5E1] mt-0.5 sm:mt-1 leading-snug">
                  <span className="sm:hidden">Live confidence &amp; tokens</span>
                  <span className="hidden sm:inline">
                    Class probabilities, baseline agreement, and cleaned NLTK token breakdown.
                  </span>
                </p>
              </div>
              <div className="rounded-lg sm:rounded-xl bg-[#0B0F17]/75 border border-white/10 px-2.5 py-2 sm:px-4 sm:py-3.5">
                <p className="text-[10px] sm:text-xs font-mono uppercase tracking-wider text-[#38BDF8] font-semibold truncate">
                  02 · Batch CSV
                </p>
                <p className="text-[10px] sm:text-sm text-[#CBD5E1] mt-0.5 sm:mt-1 leading-snug">
                  <span className="sm:hidden">Score up to 500 rows</span>
                  <span className="hidden sm:inline">
                    Validate up to 500 rows with column checks and export results directly.
                  </span>
                </p>
              </div>
              <div className="rounded-lg sm:rounded-xl bg-[#0B0F17]/75 border border-white/10 px-2.5 py-2 sm:px-4 sm:py-3.5">
                <p className="text-[10px] sm:text-xs font-mono uppercase tracking-wider text-[#FBBF24] font-semibold truncate">
                  03 · Zero Skew
                </p>
                <p className="text-[10px] sm:text-sm text-[#CBD5E1] mt-0.5 sm:mt-1 leading-snug">
                  <span className="sm:hidden">Shared NLTK clean()</span>
                  <span className="hidden sm:inline">
                    Production inference imports the exact preprocessing used during training.
                  </span>
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Slide to Get Started */}
        <div
          className={`w-full flex justify-center transition-all duration-[950ms] delay-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
            introSettled
              ? "opacity-100 translate-y-0 pointer-events-auto"
              : "opacity-0 translate-y-6 pointer-events-none"
          }`}
        >
          <SlideToStart onComplete={handleGetStarted} disabled={flippingOut} isMobile={isMobile} />
        </div>
      </div>
    </div>
  );
}
