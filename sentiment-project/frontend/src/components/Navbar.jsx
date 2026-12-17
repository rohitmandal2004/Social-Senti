import { useMemo } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import GooeyNav from "./GooeyNav";
import { BrandLogo } from "./PlatformLogo";

const NAV_ITEMS = [
  {
    to: "/",
    label: "Analyze",
    mobileLabel: "Analyze",
    icon: (active) => (
      <svg
        className="w-[18px] h-[18px]"
        viewBox="0 0 24 24"
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth={active ? "1.6" : "1.9"}
      >
        <path
          d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    to: "/batch",
    label: "Batch CSV",
    mobileLabel: "Batch",
    icon: (active) => (
      <svg
        className="w-[18px] h-[18px]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? "2.2" : "1.85"}
      >
        <path
          d="M12 3 2.5 8 12 13l9.5-5L12 3ZM2.5 12.5 12 17.5l9.5-5M2.5 17 12 22l9.5-5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    to: "/performance",
    label: "Model Performance",
    mobileLabel: "Metrics",
    icon: (active) => (
      <svg
        className="w-[18px] h-[18px]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? "2.2" : "1.85"}
      >
        <path
          d="M4 19.5h16M7 16v-5M12 16V6M17 16v-8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    to: "/how-it-works",
    label: "How It Works",
    mobileLabel: "Pipeline",
    icon: (active) => (
      <svg
        className="w-[18px] h-[18px]"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={active ? "2.15" : "1.85"}
      >
        <circle cx="12" cy="12" r="9" />
        <path
          d="m15.5 8.5-2.2 5.3-5.3 2.2 2.2-5.3 5.3-2.2Z"
          fill={active ? "currentColor" : "none"}
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
];

const CHERRY_DROP_COLORS = ["#ff1244", "#ff3b6b", "#ff7597"];

export default function Navbar({ apiHealthy, historyCount = 0 }) {
  const location = useLocation();
  const navigate = useNavigate();

  const activeIndex = useMemo(() => {
    const idx = NAV_ITEMS.findIndex((item) =>
      item.to === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(item.to)
    );
    return idx >= 0 ? idx : 0;
  }, [location.pathname]);

  const desktopItems = useMemo(
    () =>
      NAV_ITEMS.map((item, idx) => ({
        label: item.label,
        icon: item.icon(idx === activeIndex),
      })),
    [activeIndex]
  );

  const mobileItems = useMemo(
    () =>
      NAV_ITEMS.map((item, idx) => ({
        label: item.mobileLabel,
        icon: item.icon(idx === activeIndex),
      })),
    [activeIndex]
  );

  const handleSelect = (index) => {
    const target = NAV_ITEMS[index];
    if (target) navigate(target.to);
  };

  return (
    <>
      {/* Top Header: Centered bigger VibeLens logo on Mobile; GooeyNav capsule on Tablet/Desktop (md+) */}
      <header className="pt-4 pb-1 md:pt-3 md:pb-5 md:sticky md:top-0 z-30 px-4 sm:px-6 lg:px-8 xl:px-10 md:bg-gradient-to-b md:from-[#090C10] md:via-[#090C10]/95 md:to-transparent">
        <div className="max-w-[1560px] mx-auto transition-colors">
          <div className="relative md:h-[72px] flex items-center justify-between gap-3">
            {/* Brand: Left-aligned */}
            <NavLink
              to="/"
              className="flex items-center gap-2.5 text-[#F1F5F9] min-w-0 py-1 md:py-0 rounded-xl focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
            >
              <BrandLogo className="w-12 h-12 sm:w-14 sm:h-14 shrink-0 drop-shadow-sm" />
              <div className="truncate text-left">
                <span className="text-[24px] sm:text-[26px] md:text-xl font-bold tracking-tight block leading-none truncate">
                  <span className="text-[#F1F5F9]">Vibe</span>
                  <span className="text-[#4ADE80]">Lens</span>
                </span>
                <span className="text-[10px] font-mono uppercase tracking-[0.16em] text-[#A3B3C6] block mt-0.5 truncate">
                  Decode · Analyze · Feel
                </span>
              </div>
            </NavLink>

            {/* Tablet & Desktop Navigation: React Bits WebGL2 GooeyNav (md: 768px+) */}
            <div className="hidden md:flex items-center justify-center">
              <GooeyNav
                items={desktopItems}
                activeIndex={activeIndex}
                onChange={handleSelect}
                theme="dark"
                size="md"
                frame={true}
                color="#ff1244"
                activeTextColor="#ffffff"
                colors={CHERRY_DROP_COLORS}
                particleCount={15}
                spread={56}
                animationTime={600}
                timeVariance={300}
                gooeyness={0.5}
                wobble={0.5}
                hoverEffect={true}
                ariaLabel="Primary navigation"
              />
            </div>

            {/* Right Controls: History Link (All Viewports) + API Status Pill (md+) */}
            <div className="flex items-center gap-2 shrink-0">
              <NavLink
                to="/history"
                aria-label={`Analysis history (${historyCount} saved)`}
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-full text-xs font-mono border transition-colors ${
                    isActive
                      ? "bg-[#FF1244] text-white border-[#FF1244]"
                      : "glass-pill text-[#E2E8F0] border-white/10 hover:border-white/30 hover:text-white"
                  }`
                }
              >
                <svg
                  className="w-3.5 h-3.5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    d="M3 12a9 9 0 1 0 3-6.7L3 8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    d="M3 3v5h5M12 7v5l3 2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
                <span>History</span>
                {historyCount > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-white/15 text-[10px] font-semibold leading-tight">
                    {historyCount}
                  </span>
                )}
              </NavLink>

              <span
                title={
                  apiHealthy === true
                    ? "FastAPI backend connected"
                    : apiHealthy === false
                    ? "FastAPI backend offline"
                    : "Checking backend status"
                }
                className="hidden md:inline-flex glass-pill items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-full text-xs font-mono text-[#E2E8F0] shrink-0"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    apiHealthy === true
                      ? "bg-[#22C55E] ring-2 ring-[#22C55E]/35"
                      : apiHealthy === false
                      ? "bg-[#FF1244] ring-2 ring-[#FF1244]/35"
                      : "bg-[#F59E0B]"
                  }`}
                />
                <span>
                  {apiHealthy === true
                    ? "API Ready"
                    : apiHealthy === false
                    ? "Offline"
                    : "Checking"}
                </span>
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Mobile View (< 768px): Floating Bottom GooeyNav */}
      <div className="md:hidden fixed bottom-3.5 inset-x-3.5 z-40 pointer-events-none flex justify-center pb-safe-dock">
        <GooeyNav
          items={mobileItems}
          activeIndex={activeIndex}
          onChange={handleSelect}
          theme="dark"
          size="sm"
          frame={true}
          color="#ff1244"
          activeTextColor="#ffffff"
          colors={CHERRY_DROP_COLORS}
          particleCount={12}
          spread={42}
          animationTime={550}
          timeVariance={240}
          gooeyness={0.5}
          wobble={0.5}
          hoverEffect={true}
          className="pointer-events-auto gooey-nav--mobile-compact"
          ariaLabel="Primary mobile navigation"
        />
      </div>
    </>
  );
}
