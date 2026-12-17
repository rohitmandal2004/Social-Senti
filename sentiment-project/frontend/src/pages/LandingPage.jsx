import { useState } from "react";
import { useNavigate } from "react-router-dom";
import ActionButton from "../components/ActionButton";
import { BrandLogo, PlatformLogo } from "../components/PlatformLogo";

const PLATFORMS = ["YouTube", "Twitter", "Instagram", "Facebook", "Hinglish-YT", "Hindi"];

export default function LandingPage() {
  const navigate = useNavigate();
  const [flippingOut, setFlippingOut] = useState(false);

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
      className={`min-h-screen flex flex-col items-center justify-center px-4 sm:px-6 py-12 ${
        flippingOut ? "page-flip-exit" : ""
      }`}
    >
      <div className="w-full max-w-3xl mx-auto text-center space-y-8 animate-fade-up">
        {/* Brand */}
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

        {/* Headline & Concise Copy */}
        <div className="space-y-4">
          <h1 className="text-3xl sm:text-5xl lg:text-[56px] font-bold tracking-tight text-[#F1F5F9] leading-[1.08]">
            Decode Social Sentiment Instantly.
          </h1>
          <p className="text-sm sm:text-lg text-[#94A3B8] max-w-xl mx-auto leading-relaxed">
            Classify English, Hinglish, and Hindi comments into Positive, Neutral,
            or Negative with confidence scoring and batch CSV analysis.
          </p>
        </div>

        {/* Primary CTA */}
        <div className="pt-1 flex justify-center">
          <ActionButton
            type="button"
            label="Get Started"
            activeLabel="Opening..."
            isLoading={flippingOut}
            onClick={handleGetStarted}
          />
        </div>

        {/* Minimal Supported Platforms Strip */}
        <div className="pt-4 flex flex-wrap items-center justify-center gap-3 sm:gap-4 opacity-80">
          {PLATFORMS.map((platform) => (
            <span
              key={platform}
              className="glass-pill inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-[#CBD5E1]"
            >
              <PlatformLogo
                platform={platform}
                className="w-4 h-4 shrink-0"
                idSuffix={`landing-${platform}`}
              />
              <span>{platform}</span>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
