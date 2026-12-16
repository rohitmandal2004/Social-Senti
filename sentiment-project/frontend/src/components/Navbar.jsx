import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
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

// Silky critically-damped dual-edge metallic glide
const LEAD_EDGE_SPRING = { response: 0.30, zeta: 0.94 };
const TRAIL_EDGE_SPRING = { response: 0.38, zeta: 0.96 };
const VERTICAL_WOBBLE_SPRING = { response: 0.34, zeta: 0.92 };

/**
 * Pure GPU-composited Dual-Edge Liquid Water Indicator.
 *
 * When moving between buttons, the leading edge surges toward the destination
 * while the trailing edge flows smoothly behind it, stretching a single
 * continuous glossy water/slime capsule across buttons with volume-conserving
 * vertical thinning (scaleY) and zero SVG filter lag (locked 60/120/144fps).
 */
function useSlimeDropletIndicator(activeIndex) {
  const containerRef = useRef(null);
  const itemRefs = useRef([]);
  const bodyElRef = useRef(null);
  const shineElRef = useRef(null);
  const glowElRef = useRef(null);

  const stateRef = useRef({
    initialized: false,
    targetLeft: 0,
    targetRight: 84,
    left: 0,
    vLeft: 0,
    right: 84,
    vRight: 0,
    scaleY: 1,
    vScaleY: 0,
    movingRight: true,
    rafId: null,
    lastTs: 0,
  });

  const applyTransform = useCallback((x, w, sy) => {
    const sx = Math.max(w / 100, 0.15).toFixed(4);
    const syStr = Math.max(sy, 0.78).toFixed(4);
    const transform = `translate3d(${x.toFixed(2)}px, 0, 0) scale3d(${sx}, ${syStr}, 1)`;

    if (bodyElRef.current) {
      bodyElRef.current.style.opacity = "1";
      bodyElRef.current.style.transform = transform;
    }
    if (shineElRef.current) {
      shineElRef.current.style.opacity = "1";
      shineElRef.current.style.transform = transform;
    }
    if (glowElRef.current) {
      glowElRef.current.style.opacity = "1";
      glowElRef.current.style.transform = transform;
    }
  }, []);

  const stepSpring = useCallback(
    (ts) => {
      const s = stateRef.current;
      if (!bodyElRef.current) {
        s.rafId = null;
        return;
      }

      const rawDt = s.lastTs ? Math.min((ts - s.lastTs) / 1000, 0.032) : 1 / 60;
      s.lastTs = ts;

      // 4 sub-steps per frame for ultra-smooth curves at any monitor refresh rate
      const subSteps = 4;
      const dt = rawDt / subSteps;

      const leftCfg = s.movingRight ? TRAIL_EDGE_SPRING : LEAD_EDGE_SPRING;
      const rightCfg = s.movingRight ? LEAD_EDGE_SPRING : TRAIL_EDGE_SPRING;
      const omegaL = (2 * Math.PI) / leftCfg.response;
      const omegaR = (2 * Math.PI) / rightCfg.response;
      const omegaY = (2 * Math.PI) / VERTICAL_WOBBLE_SPRING.response;

      for (let step = 0; step < subSteps; step++) {
        const aLeft =
          -omegaL * omegaL * (s.left - s.targetLeft) -
          2 * leftCfg.zeta * omegaL * s.vLeft;
        s.vLeft += aLeft * dt;
        s.left += s.vLeft * dt;

        const aRight =
          -omegaR * omegaR * (s.right - s.targetRight) -
          2 * rightCfg.zeta * omegaR * s.vRight;
        s.vRight += aRight * dt;
        s.right += s.vRight * dt;

        // Volume-conserving vertical squeeze when water stretches horizontally
        const curW = Math.max(s.right - s.left, 24);
        const targetW = Math.max(s.targetRight - s.targetLeft, 24);
        const stretch = Math.max(0, (curW - targetW) / targetW);
        const targetSY = Math.max(0.84, 1 - Math.min(stretch, 1.5) * 0.11);

        const aY =
          -omegaY * omegaY * (s.scaleY - targetSY) -
          2 * VERTICAL_WOBBLE_SPRING.zeta * omegaY * s.vScaleY;
        s.vScaleY += aY * dt;
        s.scaleY += s.vScaleY * dt;
      }

      const curX = Math.min(s.left, s.right);
      const curW = Math.max(Math.abs(s.right - s.left), 24);
      applyTransform(curX, curW, s.scaleY);

      const settled =
        Math.abs(s.left - s.targetLeft) < 0.15 &&
        Math.abs(s.vLeft) < 1.2 &&
        Math.abs(s.right - s.targetRight) < 0.15 &&
        Math.abs(s.vRight) < 1.2 &&
        Math.abs(s.scaleY - 1) < 0.004 &&
        Math.abs(s.vScaleY) < 0.05;

      if (settled) {
        s.left = s.targetLeft;
        s.right = s.targetRight;
        s.vLeft = 0;
        s.vRight = 0;
        s.scaleY = 1;
        s.vScaleY = 0;
        s.lastTs = 0;
        s.rafId = null;
        applyTransform(s.targetLeft, s.targetRight - s.targetLeft, 1);
      } else {
        s.rafId = requestAnimationFrame(stepSpring);
      }
    },
    [applyTransform]
  );

  const syncTarget = useCallback(
    (instant = false) => {
      const btn = itemRefs.current[activeIndex];
      if (!btn) return;

      const nextLeft = btn.offsetLeft;
      const nextW = btn.offsetWidth;
      if (nextW <= 0) return;
      const nextRight = nextLeft + nextW;

      const s = stateRef.current;
      s.movingRight = nextLeft >= s.left;
      s.targetLeft = nextLeft;
      s.targetRight = nextRight;

      const prefersReduced =
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ??
        false;

      if (!s.initialized || instant || prefersReduced) {
        s.initialized = true;
        s.left = nextLeft;
        s.right = nextRight;
        s.vLeft = 0;
        s.vRight = 0;
        s.scaleY = 1;
        s.vScaleY = 0;
        applyTransform(nextLeft, nextW, 1);
        return;
      }

      if (!s.rafId) {
        s.lastTs = 0;
        s.rafId = requestAnimationFrame(stepSpring);
      }
    },
    [activeIndex, applyTransform, stepSpring]
  );

  useEffect(() => {
    syncTarget(false);
  }, [activeIndex, syncTarget]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(() => syncTarget(true));
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (stateRef.current.rafId) {
        cancelAnimationFrame(stateRef.current.rafId);
        stateRef.current.rafId = null;
      }
    };
  }, [syncTarget]);

  return { containerRef, itemRefs, bodyElRef, shineElRef, glowElRef };
}

function SlimeIndicatorTrack({ slime, insetClass = "top-1 bottom-1" }) {
  return (
    <>
      {/* Soft ambient crimson reflection underneath the flowing water */}
      <span
        ref={slime.glowElRef}
        aria-hidden="true"
        style={{ opacity: 0, transformOrigin: "left center" }}
        className={`pointer-events-none absolute ${insetClass} left-0 w-[100px] rounded-full bg-[#38BDF8]/18 blur-[8px] will-change-transform`}
      />

      {/* Continuous glossy liquid water capsule */}
      <span
        ref={slime.bodyElRef}
        aria-hidden="true"
        style={{ opacity: 0, transformOrigin: "left center" }}
        className={`glass-droplet-pill pointer-events-none absolute ${insetClass} left-0 w-[100px] rounded-full will-change-transform`}
      />

      {/* 3D water-droplet top specular highlight */}
      <span
        ref={slime.shineElRef}
        aria-hidden="true"
        style={{ opacity: 0, transformOrigin: "left center" }}
        className={`slime-droplet-shine pointer-events-none absolute ${insetClass} left-0 w-[100px] rounded-full will-change-transform`}
      />
    </>
  );
}

export default function Navbar({ apiHealthy }) {
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((item) =>
      item.to === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(item.to)
    )
  );

  const topBarSlime = useSlimeDropletIndicator(activeIdx);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    function onKey(e) {
      if (e.key === "Escape") setMobileMenuOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  return (
    <>
      {/* Top Header: Compact responsive bar on Mobile/Tablet (< lg); Full Liquid Glass pill bar on Desktop (lg+) */}
      <header className="pt-3 pb-3 md:pb-4 sticky top-0 z-30 px-3 sm:px-6 lg:px-8 xl:px-10 bg-gradient-to-b from-[#090C10] via-[#090C10]/95 to-transparent">
        <div className="max-w-[1560px] mx-auto">
          <div className="relative min-h-[60px] lg:h-[72px] flex items-center justify-between gap-2 sm:gap-3">
            {/* Brand: Always visible */}
            <NavLink
              to="/"
              className="flex items-center gap-2.5 text-[#F1F5F9] min-w-0 py-1 rounded-xl focus-visible:outline-2 focus-visible:outline-[#38BDF8]"
            >
              <BrandLogo className="w-11 h-11 sm:w-12 sm:h-12 lg:w-14 lg:h-14 shrink-0" />
              <div className="truncate text-left">
                <span className="text-xl sm:text-2xl lg:text-xl font-bold tracking-tight block leading-none truncate">
                  <span className="text-[#F1F5F9]">Vibe</span>
                  <span className="text-[#4ADE80]">Lens</span>
                </span>
                <span className="text-[10px] font-mono uppercase tracking-[0.14em] text-[#A3B3C6] block mt-0.5 truncate">
                  Decode · Analyze · Feel
                </span>
              </div>
            </NavLink>

            {/* Desktop Navigation Pill (lg: 1024px+) */}
            <nav
              ref={topBarSlime.containerRef}
              aria-label="Primary navigation"
              className="hidden lg:flex relative items-center gap-1.5 p-2 rounded-full liquid-glass-nav"
            >
              <SlimeIndicatorTrack
                slime={topBarSlime}
                insetClass="top-2 bottom-2"
              />
              {NAV_ITEMS.map((item, idx) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  ref={(el) => {
                    topBarSlime.itemRefs.current[idx] = el;
                  }}
                  className={({ isActive }) =>
                    `relative z-10 inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-full text-sm transition-colors duration-150 whitespace-nowrap active:scale-[0.98] ${
                      isActive
                        ? "text-white font-semibold underline decoration-white/65 decoration-2 underline-offset-4"
                        : "text-[#CBD5E1] hover:text-white"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="shrink-0">{item.icon(isActive)}</span>
                      <span>{item.label}</span>
                    </>
                  )}
                </NavLink>
              ))}
            </nav>

            {/* Right Controls: Prominent Analyze CTA + Menu Button on Mobile/Tablet (< lg), API Status on Desktop */}
            <div className="flex items-center gap-2 shrink-0">
              <NavLink
                to="/"
                end
                className={({ isActive }) =>
                  `lg:hidden inline-flex items-center gap-1.5 px-3.5 min-h-[44px] rounded-full text-xs sm:text-sm font-semibold transition-colors active:scale-[0.98] ${
                    isActive
                      ? "glass-droplet-pill text-white"
                      : "bg-[#171C26] text-white border border-white/20 hover:bg-[#1E2532]"
                  }`
                }
              >
                {NAV_ITEMS[0].icon(location.pathname === "/")}
                <span>Analyze</span>
              </NavLink>

              <button
                type="button"
                aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
                aria-expanded={mobileMenuOpen}
                aria-controls="responsive-nav-menu"
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3 min-h-[44px] min-w-[44px] rounded-full bg-[#171C26] border border-white/15 text-xs font-medium text-[#E2E8F0] hover:text-white hover:border-white/30 active:scale-[0.97] transition-colors"
              >
                <svg
                  className="w-5 h-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  {mobileMenuOpen ? (
                    <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                  ) : (
                    <path d="M4 7h16M4 12h16M4 17h16" strokeLinecap="round" />
                  )}
                </svg>
                <span className="hidden sm:inline">Menu</span>
              </button>

              {/* Live API Status Pill */}
              <span
                title={
                  apiHealthy === true
                    ? "FastAPI backend connected"
                    : apiHealthy === false
                    ? "FastAPI backend offline"
                    : "Checking backend status"
                }
                className="hidden sm:inline-flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-full text-xs font-mono text-[#E2E8F0] glass-pill"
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

          {/* Accessible Tablet & Mobile Navigation Drawer (< lg) */}
          {mobileMenuOpen && (
            <nav
              id="responsive-nav-menu"
              aria-label="Mobile navigation"
              className="lg:hidden mt-2.5 rounded-2xl bg-[#11151D] border border-white/15 p-2 shadow-2xl space-y-1 animate-fade-up"
            >
              {NAV_ITEMS.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) =>
                    `flex items-center justify-between gap-3 px-4 min-h-[44px] rounded-xl text-sm transition-colors ${
                      isActive
                        ? "bg-[#1E293B] text-white font-semibold border border-white/25"
                        : "text-[#CBD5E1] hover:bg-[#171C26] hover:text-white"
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span className="inline-flex items-center gap-2.5">
                        {item.icon(isActive)}
                        <span>{item.label}</span>
                      </span>
                      {isActive && (
                        <span className="text-[10px] font-mono uppercase tracking-[0.06em] px-2 py-0.5 rounded-full bg-white/10 text-white">
                          Active
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              ))}
              <div className="sm:hidden flex items-center justify-between px-4 py-2 border-t border-white/10 text-xs font-mono text-[#A3B3C6]">
                <span>Backend Status</span>
                <span className="inline-flex items-center gap-1.5 text-white">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      apiHealthy === true
                        ? "bg-[#22C55E]"
                        : apiHealthy === false
                        ? "bg-[#FF1244]"
                        : "bg-[#F59E0B]"
                    }`}
                  />
                  {apiHealthy === true
                    ? "API Ready"
                    : apiHealthy === false
                    ? "Offline"
                    : "Checking"}
                </span>
              </div>
            </nav>
          )}
        </div>
      </header>
    </>
  );
}
