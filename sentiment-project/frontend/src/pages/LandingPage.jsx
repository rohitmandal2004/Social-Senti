import { memo, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { fetchMetrics } from "../api";
import ActionButton from "../components/ActionButton";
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
  const [flippingOut, setFlippingOut] = useState(false);
  const [telemetry, setTelemetry] = useState(null);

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
    const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) {
      navigate("/analyze");
      return;
    }
    setFlippingOut(true);
    window.setTimeout(() => {
      navigate("/analyze", { state: { fromLandingFlip: true } });
    }, 320);
  }

  return (
    <div
      className={`min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 py-10 ${
        flippingOut ? "page-flip-exit" : ""
      }`}
    >
      <div className="w-full max-w-[1280px] mx-auto space-y-8 animate-fade-up">
        {/* Brand */}
        <div className="flex justify-center">
          <div className="inline-flex items-center gap-3.5">
            <BrandLogo className="w-16 h-16 sm:w-20 sm:h-20 shrink-0 drop-shadow-sm" />
            <div className="text-left">
              <span className="text-3xl sm:text-4xl font-bold tracking-tight block leading-none">
                <span className="text-[#F1F5F9]">Vibe</span>
                <span className="text-[#4ADE80]">Lens</span>
              </span>
              <span className="text-[11px] sm:text-xs font-mono uppercase tracking-[0.18em] text-[#A3B3C6] block mt-1.5">
                Decode · Analyze · Feel
              </span>
            </div>
          </div>
        </div>

        {/* Moved Hero Card */}
        <section className="glass-hero p-5 sm:p-7 lg:p-9">
          <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center">
            <div className="lg:col-span-7 space-y-3.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="glass-pill inline-flex items-center gap-2 px-3 py-1 rounded-full text-[11px] font-mono uppercase tracking-[0.08em] text-[#E2E8F0]">
                  <span className="w-2 h-2 rounded-full bg-[#22C55E]" />
                  Sentiment Analysis
                </span>
                <span className="glass-pill inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-mono text-[#E2E8F0]">
                  <TensorFlowLogo className="w-[18px] h-[18px]" />
                  Bi-LSTM · TF-IDF · NLTK
                </span>
              </div>

              <h1 className="text-2xl sm:text-4xl lg:text-[46px] text-[#F1F5F9]">
                Cross-Platform Comment Sentiment
              </h1>

              <p className="text-sm sm:text-base text-[#CBD5E1] max-w-2xl leading-relaxed">
                Analyze social comments across English, Hinglish, and Hindi into{" "}
                <span className="inline-block px-2 py-0.5 rounded-full bg-[#22C55E]/20 text-[#4ADE80] font-semibold text-xs sm:text-sm">
                  Positive
                </span>
                ,{" "}
                <span className="inline-block px-2 py-0.5 rounded-full bg-[#F59E0B]/20 text-[#FBBF24] font-semibold text-xs sm:text-sm">
                  Neutral
                </span>
                , or{" "}
                <span className="inline-block px-2 py-0.5 rounded-full bg-[#FF1244]/20 text-[#FB7185] font-semibold text-xs sm:text-sm">
                  Negative
                </span>{" "}
                with live baseline comparison.
              </p>

              {/* Moving Platform Logos Carousel */}
              <PlatformCarousel />
            </div>

            {/* Compact Model Snapshot */}
            <div className="lg:col-span-5 glass-well rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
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
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
                <div className="rounded-xl bg-[#11151D] border border-white/5 px-3 py-2">
                  <span className="block text-[10px] font-mono uppercase text-[#A3B3C6]">
                    Bi-LSTM Acc
                  </span>
                  <span className="font-mono text-base font-bold text-[#F1F5F9]">
                    {telemetry
                      ? `${(telemetry.accuracy * 100).toFixed(1)}%`
                      : "62.7%"}
                  </span>
                </div>
                <div className="rounded-xl bg-[#11151D] border border-white/5 px-3 py-2">
                  <span className="block text-[10px] font-mono uppercase text-[#A3B3C6]">
                    TF-IDF Base
                  </span>
                  <span className="font-mono text-base font-bold text-[#F1F5F9]">
                    {telemetry?.baseline
                      ? `${(telemetry.baseline.accuracy * 100).toFixed(1)}%`
                      : "63.5%"}
                  </span>
                </div>
                <div className="rounded-xl bg-[#11151D] border border-white/5 px-3 py-2">
                  <span className="block text-[10px] font-mono uppercase text-[#A3B3C6]">
                    Corpus
                  </span>
                  <span className="font-mono text-sm font-bold text-[#F1F5F9]">
                    {telemetry?.rows_after_cleaning
                      ? telemetry.rows_after_cleaning.toLocaleString()
                      : "44,890"}
                  </span>
                </div>
                <div className="rounded-xl bg-[#11151D] border border-white/5 px-3 py-2">
                  <span className="block text-[10px] font-mono uppercase text-[#A3B3C6]">
                    Seq / Vocab
                  </span>
                  <span className="font-mono text-sm font-bold text-[#F1F5F9]">
                    {telemetry ? `${telemetry.maxlen} / 25k` : "27 / 25k"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Primary CTA */}
        <div className="flex justify-center">
          <ActionButton
            type="button"
            label="Get Started"
            activeLabel="Opening..."
            isLoading={flippingOut}
            onClick={handleGetStarted}
          />
        </div>
      </div>
    </div>
  );
}
