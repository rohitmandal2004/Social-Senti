import { useLocation, useNavigate } from "react-router-dom";
import ActionButton from "../components/ActionButton";

const QUICK_LINKS = [
  { label: "Home", path: "/" },
  { label: "Batch CSV", path: "/batch" },
  { label: "Model Performance", path: "/performance" },
  { label: "How It Works", path: "/how-it-works" },
];

export default function NotFoundPage() {
  const location = useLocation();
  const navigate = useNavigate();

  return (
    <section
      aria-labelledby="not-found-title"
      className="relative min-h-[70vh] w-full flex items-center justify-center overflow-hidden rounded-3xl bg-[#090C10] border border-white/[0.06] px-5 py-16 sm:py-24"
    >
      {/* Oversized softly blurred 404 numerals backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
      >
        <span
          className="font-mono font-extrabold leading-none tracking-[-0.06em] text-white/[0.11] text-[42vw] sm:text-[32vw] lg:text-[26rem] whitespace-nowrap"
          style={{
            filter: "blur(10px)",
            maskImage:
              "linear-gradient(180deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.55) 55%, rgba(0,0,0,0.12) 100%)",
            WebkitMaskImage:
              "linear-gradient(180deg, rgba(0,0,0,0.95) 0%, rgba(0,0,0,0.55) 55%, rgba(0,0,0,0.12) 100%)",
          }}
        >
          404
        </span>
      </div>

      {/* Foreground content */}
      <div className="relative z-10 max-w-lg w-full flex flex-col items-center text-center space-y-6">
        <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#11151D] border border-white/10 text-[11px] font-mono uppercase tracking-[0.12em] text-[#CBD5E1]">
          <span className="w-1.5 h-1.5 rounded-full bg-[#EF4444]" />
          Error 404
        </span>

        <div className="space-y-2.5">
          <h1
            id="not-found-title"
            className="text-3xl sm:text-5xl font-extrabold tracking-[-0.03em] text-[#F1F5F9]"
          >
            Page not found
          </h1>
          <p className="text-sm sm:text-base text-[#CBD5E1] leading-relaxed max-w-md mx-auto">
            We couldn&apos;t find{" "}
            <code className="font-mono text-xs px-2 py-0.5 rounded-md bg-[#11151D] border border-white/10 text-[#F1F5F9] break-all">
              {location.pathname}
            </code>
            . Check the address or jump back into VibeLens.
          </p>
        </div>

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

        <nav
          aria-label="Quick navigation"
          className="pt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-white/10 w-full"
        >
          {QUICK_LINKS.map((item) => (
            <button
              key={item.path}
              type="button"
              onClick={() => navigate(item.path)}
              className="appearance-none border-0 bg-transparent px-1 py-1 text-xs font-mono text-[#94A3B8] hover:text-white transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-white/30 rounded"
            >
              {item.label}
            </button>
          ))}
        </nav>
      </div>
    </section>
  );
}
