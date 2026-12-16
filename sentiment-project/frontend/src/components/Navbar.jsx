import { useMemo } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import Dock from "./Dock";
import { BrandLogo } from "./PlatformLogo";

const NAV_ITEMS = [
  {
    to: "/",
    label: "Analyze",
    mobileLabel: "Analyze",
    icon: (active) => (
      <svg
        className="w-[52%] h-[52%]"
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
        className="w-[52%] h-[52%]"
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
        className="w-[52%] h-[52%]"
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
        className="w-[52%] h-[52%]"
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

export default function Navbar({ apiHealthy }) {
  const location = useLocation();
  const navigate = useNavigate();

  const dockItems = useMemo(
    () =>
      NAV_ITEMS.map((item) => {
        const isActive =
          item.to === "/"
            ? location.pathname === "/"
            : location.pathname.startsWith(item.to);
        return {
          icon: item.icon(isActive),
          label: item.label,
          active: isActive,
          onClick: () => navigate(item.to),
        };
      }),
    [location.pathname, navigate]
  );

  return (
    <>
      {/* Top Header: Centered bigger VibeLens logo on Mobile; Brand + macOS-style Dock + API pill on Tablet/Desktop (md+) */}
      <header className="pt-4 pb-1 md:pt-3 md:pb-5 md:sticky md:top-0 z-30 px-4 sm:px-6 lg:px-8 xl:px-10 md:bg-gradient-to-b md:from-[#090C10] md:via-[#090C10]/95 md:to-transparent">
        <div className="max-w-[1560px] mx-auto transition-colors">
          <div className="relative md:h-[72px] flex items-center justify-center md:justify-between gap-3">
            {/* Brand: Centered on Mobile (< 768px), Left-aligned on Tablet/Desktop */}
            <NavLink
              to="/"
              className="flex items-center gap-3 md:gap-2.5 text-[#F1F5F9] min-w-0 py-1 md:py-0 rounded-xl focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
            >
              <BrandLogo className="w-16 h-16 md:w-14 md:h-14 shrink-0 drop-shadow-sm" />
              <div className="truncate text-left">
                <span className="text-[30px] md:text-xl font-bold tracking-tight block leading-none truncate">
                  <span className="text-[#F1F5F9]">Vibe</span>
                  <span className="text-[#4ADE80]">Lens</span>
                </span>
                <span className="text-xs md:text-[10px] font-mono uppercase tracking-[0.16em] text-[#A3B3C6] block mt-1 md:mt-0.5 truncate">
                  Decode · Analyze · Feel
                </span>
              </div>
            </NavLink>

            {/* Tablet & Desktop Navigation: React Bits macOS-style magnifying Dock (md: 768px+) */}
            <nav
              aria-label="Primary navigation"
              className="hidden md:block relative w-[280px] lg:w-[320px] h-[72px] shrink-0"
            >
              <Dock
                items={dockItems}
                position="top"
                theme="dark"
                baseItemSize={44}
                magnification={60}
                panelHeight={60}
                gap={10}
                roundness={0.5}
                accentColor="#38BDF8"
                badgeColor="#ff1244"
                style={{ top: 6 }}
              />
            </nav>

            {/* Live API Status Pill: Shown on Tablet/Desktop */}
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
      </header>

      {/* Mobile View (< 768px): Floating Bottom Dock */}
      <nav
        aria-label="Primary mobile navigation"
        className="md:hidden fixed bottom-2 inset-x-0 z-40 pointer-events-none pb-safe-dock"
      >
        <div className="relative w-full h-[80px] pointer-events-none">
          <Dock
            items={dockItems}
            position="bottom"
            theme="dark"
            baseItemSize={44}
            magnification={58}
            panelHeight={62}
            gap={10}
            roundness={0.5}
            accentColor="#38BDF8"
            badgeColor="#ff1244"
            style={{ bottom: 8 }}
          />
        </div>
      </nav>
    </>
  );
}
