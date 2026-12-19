import { useLocation, useNavigate } from "react-router-dom";
import ActionButton from "../components/ActionButton";
import { BrandLockup } from "../components/PlatformLogo";

const QUICK_LINKS = [
  { label: "Home", path: "/", desc: "Landing overview" },
  { label: "Batch CSV", path: "/batch", desc: "Bulk score up to 500 rows" },
  { label: "Model Performance", path: "/performance", desc: "Metrics & calibration" },
  { label: "How It Works", path: "/how-it-works", desc: "NLP & model pipeline" },
];

export default function NotFoundPage() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <section className="min-h-[68vh] flex items-center justify-center py-6 sm:py-10">
      <div className="relative w-full max-w-2xl editorial-card overflow-hidden p-6 sm:p-10 lg:p-12">
        <div
          aria-hidden="true"
          className="hero-dot-grid absolute inset-0 pointer-events-none opacity-55"
        />

        <div className="relative z-10 flex flex-col items-center text-center space-y-6">
          <BrandLockup iconSize={34} textClassName="text-lg" />

          <div className="space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#1B0E11] border border-[#EF4444]/35 text-[11px] font-mono uppercase tracking-[0.08em] text-[#FCA5A5]">
              <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
              HTTP 404 · Not Found
            </div>

            <h1 className="font-mono text-7xl sm:text-8xl font-extrabold tracking-tight text-[#F1F5F9] leading-none">
              404
            </h1>

            <p className="text-lg sm:text-xl font-semibold text-[#E2E8F0]">
              This page slipped out of the sequence window.
            </p>

            <p className="text-sm text-[#94A3B8] max-w-md mx-auto leading-relaxed">
              The route{" "}
              <code className="font-mono text-xs px-2 py-0.5 rounded-md bg-[#0B0E14] border border-white/10 text-[#E2E8F0] break-all">
                {location.pathname}
              </code>{" "}
              doesn&apos;t exist or may have been moved.
            </p>
          </div>

          {/* Primary & back actions */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 w-full sm:w-auto pt-1">
            <ActionButton
              type="button"
              label="Go to Analyze"
              activeLabel="Opening..."
              onClick={() => navigate("/analyze")}
              className="w-full sm:w-auto"
            />
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="appearance-none w-full sm:w-auto px-5 py-2.5 rounded-full bg-[#141A24] hover:bg-[#1E2636] border border-white/15 text-xs font-medium text-[#E2E8F0] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
            >
              Go Back
            </button>
          </div>

          {/* Compact route directory */}
          <div className="w-full pt-5 border-t border-white/10 space-y-3">
            <p className="text-[11px] font-mono uppercase tracking-[0.08em] text-[#94A3B8]">
              Available Pages
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-left">
              {QUICK_LINKS.map((item) => (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => navigate(item.path)}
                  className="appearance-none group w-full rounded-xl bg-[#0B0E14] hover:bg-[#141A24] border border-white/10 hover:border-white/20 px-4 py-3 transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30"
                >
                  <span className="flex items-center justify-between text-sm font-medium text-[#F1F5F9]">
                    <span>{item.label}</span>
                    <span
                      aria-hidden="true"
                      className="text-[#94A3B8] group-hover:text-white transition-colors font-mono text-xs"
                    >
                      →
                    </span>
                  </span>
                  <span className="block text-xs text-[#94A3B8] mt-0.5">
                    {item.desc}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
