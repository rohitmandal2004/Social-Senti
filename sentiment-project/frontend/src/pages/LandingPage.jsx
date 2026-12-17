import { memo, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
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
      className={`relative min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 py-10 overflow-x-hidden ${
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

      <div className="w-full max-w-[1260px] mx-auto flex flex-col items-center">
        {/* Brand: Appears big & centered, then glides smoothly to the top */}
        <div
          className={`transition-all duration-[1200ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform flex justify-center max-w-full ${
            logoVisible ? "opacity-100" : "opacity-0"
          }`}
          style={{
            transform: !logoVisible
              ? `translate3d(0, 23vh, 0) scale(${isMobile ? 1.2 : 1.62})`
              : introSettled
              ? "translate3d(0, 0, 0) scale(1)"
              : `translate3d(0, 22vh, 0) scale(${isMobile ? 1.12 : 1.44})`,
          }}
        >
          <div className="inline-flex items-center gap-3 sm:gap-4 max-w-full">
            <BrandLogo className="w-12 h-12 sm:w-20 sm:h-20 shrink-0 drop-shadow-md" />
            <div className="text-left min-w-0">
              <span className="text-2xl sm:text-4xl font-bold tracking-tight block leading-none">
                <span className="text-[#F1F5F9]">Vibe</span>
                <span className="text-[#4ADE80]">Lens</span>
              </span>
              <span
                className={`text-[10px] sm:text-xs font-mono uppercase text-[#A3B3C6] block mt-1.5 transition-all duration-[900ms] ease-out ${
                  introSettled
                    ? "tracking-[0.14em] sm:tracking-[0.2em] opacity-100"
                    : "tracking-[0.18em] sm:tracking-[0.32em] opacity-90"
                }`}
              >
                Decode · Analyze · Feel
              </span>
            </div>
          </div>
        </div>

        {/* Main Hero Content + Glass Pill CTA (staggered cinematic reveal) */}
        <div className="w-full mt-7 sm:mt-9 space-y-8">
          <section
            className={`relative overflow-hidden rounded-[24px] bg-gradient-to-br from-[#141B27] via-[#10151F] to-[#0B0F17] border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_28px_60px_-24px_rgba(0,0,0,0.85)] p-6 sm:p-8 lg:p-10 transition-all duration-[1050ms] delay-150 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              introSettled
                ? "opacity-100 translate-y-0 scale-100 pointer-events-auto"
                : "opacity-0 translate-y-8 scale-[0.985] pointer-events-none"
            }`}
          >
            <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
              <div className="lg:col-span-7 space-y-4 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-white/[0.06] border border-white/15 text-[11px] font-mono uppercase tracking-[0.08em] text-[#E2E8F0]">
                    <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                    Sentiment Analysis
                  </span>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/[0.06] border border-white/15 text-[11px] font-mono text-[#E2E8F0]">
                    <TensorFlowLogo className="w-[18px] h-[18px]" />
                    Bi-LSTM · TF-IDF · NLTK
                  </span>
                </div>

                <h1 className="text-3xl sm:text-5xl lg:text-[52px] font-bold tracking-tight leading-[1.06] text-[#F8FAFC]">
                  Cross-Platform{" "}
                  <span className="text-[#CBD5E1]">Comment Sentiment</span>
                </h1>

                <p className="text-sm sm:text-base lg:text-[17px] text-[#CBD5E1] max-w-2xl leading-relaxed">
                  Analyze social comments across English, Hinglish, and Hindi into{" "}
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#22C55E]/20 border border-[#22C55E]/35 text-[#4ADE80] font-semibold text-xs sm:text-sm">
                    Positive
                  </span>
                  ,{" "}
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#F59E0B]/20 border border-[#F59E0B]/35 text-[#FBBF24] font-semibold text-xs sm:text-sm">
                    Neutral
                  </span>
                  , or{" "}
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FF1244]/20 border border-[#FF1244]/35 text-[#FB7185] font-semibold text-xs sm:text-sm">
                    Negative
                  </span>{" "}
                  with live baseline comparison.
                </p>

                {/* Moving Platform Logos Carousel */}
                <PlatformCarousel />
              </div>

              {/* Refined Model Snapshot */}
              <div className="lg:col-span-5 rounded-2xl bg-[#0B0F17]/90 border border-white/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                  <span className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#E2E8F0] font-semibold">
                    Model Snapshot
                  </span>
                  <Link
                    to="/performance"
                    className="text-xs font-mono text-[#38BDF8] hover:underline py-1"
                  >
                    Full Metrics →
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-[#121824] border border-white/10 border-t-2 border-t-[#FF1244] px-3.5 py-3">
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      Bi-LSTM Acc
                    </span>
                    <span className="font-mono text-lg sm:text-xl font-bold text-white mt-0.5 block">
                      {telemetry
                        ? `${(telemetry.accuracy * 100).toFixed(1)}%`
                        : "62.7%"}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#121824] border border-white/10 border-t-2 border-t-[#38BDF8] px-3.5 py-3">
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      TF-IDF Base
                    </span>
                    <span className="font-mono text-lg sm:text-xl font-bold text-white mt-0.5 block">
                      {telemetry?.baseline
                        ? `${(telemetry.baseline.accuracy * 100).toFixed(1)}%`
                        : "63.5%"}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#121824] border border-white/10 border-t-2 border-t-[#22C55E] px-3.5 py-3">
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      Corpus
                    </span>
                    <span className="font-mono text-base sm:text-lg font-bold text-white mt-0.5 block">
                      {telemetry?.rows_after_cleaning
                        ? telemetry.rows_after_cleaning.toLocaleString()
                        : "44,890"}
                    </span>
                  </div>
                  <div className="rounded-xl bg-[#121824] border border-white/10 border-t-2 border-t-[#F59E0B] px-3.5 py-3">
                    <span className="block text-[10px] font-mono uppercase tracking-wider text-[#94A3B8]">
                      Seq / Vocab
                    </span>
                    <span className="font-mono text-base sm:text-lg font-bold text-white mt-0.5 block">
                      {telemetry ? `${telemetry.maxlen} / 25k` : "27 / 25k"}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Big, Noticeable Glass-Pill Get Started Button (staggered entrance, No Glow) */}
          <div
            className={`flex justify-center pt-1 transition-all duration-[950ms] delay-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              introSettled
                ? "opacity-100 translate-y-0 pointer-events-auto"
                : "opacity-0 translate-y-6 pointer-events-none"
            }`}
          >
            <button
              type="button"
              onClick={handleGetStarted}
              disabled={flippingOut}
              className="group relative inline-flex items-center justify-center gap-3 px-10 sm:px-14 py-4 min-h-[58px] rounded-full bg-gradient-to-b from-[#FF1E4E]/90 via-[#E6103E]/88 to-[#B80B30]/92 backdrop-blur-md border border-white/35 text-white text-base sm:text-lg font-semibold tracking-tight shadow-[inset_0_1px_1px_rgba(255,255,255,0.45),inset_0_-2px_6px_rgba(0,0,0,0.28),0_14px_28px_-12px_rgba(0,0,0,0.8)] hover:from-[#FF2E5B]/95 hover:to-[#C80E36]/95 hover:border-white/50 active:scale-[0.98] transition-all duration-200 cursor-pointer"
            >
              <span>{flippingOut ? "Opening..." : "Get Started"}</span>
              <svg
                className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <path
                  d="M5 12h14m-6-6 6 6-6 6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
