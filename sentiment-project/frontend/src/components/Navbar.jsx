import { useCallback, useEffect, useRef } from "react";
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

  const activeIdx = Math.max(
    0,
    NAV_ITEMS.findIndex((item) =>
      item.to === "/"
        ? location.pathname === "/"
        : location.pathname.startsWith(item.to)
    )
  );

  const topBarSlime = useSlimeDropletIndicator(activeIdx);
  const mobileBottomSlime = useSlimeDropletIndicator(activeIdx);

  return (
    <>
      {/* Crystal-clear optical water refraction filter for the Liquid Glass nav */}
      <svg
        width="0"
        height="0"
        className="absolute pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <filter
            id="liquid-water-refract"
            x="-10%"
            y="-10%"
            width="120%"
            height="120%"
            filterUnits="objectBoundingBox"
          >
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.012 0.028"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feGaussianBlur in="noise" stdDeviation="2.5" result="smoothMap" />
            <feDisplacementMap
              in="SourceGraphic"
              in2="smoothMap"
              scale="16"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
        </defs>
      </svg>

      {/* Top Header: Centered bigger VibeLens logo on Mobile; Liquid Glass capsule on Tablet/Desktop (md+) */}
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

            {/* Tablet & Desktop Navigation with Liquid Glass Capsule (md: 768px+) */}
            <nav
              ref={topBarSlime.containerRef}
              aria-label="Primary navigation"
              className="hidden md:flex relative items-center gap-1.5 p-2 rounded-full liquid-glass-nav"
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
                    `relative z-10 inline-flex items-center gap-2 px-4 lg:px-6 py-2.5 min-h-[44px] rounded-full text-sm lg:text-[15px] transition-colors duration-200 whitespace-nowrap ${
                      isActive
                        ? "text-white font-semibold underline decoration-white/65 decoration-2 underline-offset-4"
                        : "text-white/80 hover:text-white"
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

      {/* Mobile View (< 768px): Floating Liquid Glass Bottom Dock */}
      <div className="md:hidden fixed bottom-3.5 inset-x-3.5 z-40 pointer-events-none flex justify-center pb-safe-dock">
        <nav
          ref={mobileBottomSlime.containerRef}
          aria-label="Primary mobile navigation"
          className="pointer-events-auto glass-bottom-dock relative grid grid-cols-4 items-center w-full max-w-[390px] p-1.5 rounded-full"
        >
          <SlimeIndicatorTrack
            slime={mobileBottomSlime}
            insetClass="top-1.5 bottom-1.5"
          />

          {NAV_ITEMS.map((item, idx) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              ref={(el) => {
                mobileBottomSlime.itemRefs.current[idx] = el;
              }}
              className={({ isActive }) =>
                `relative z-10 flex flex-col items-center justify-center gap-0.5 py-2 px-1 min-h-[44px] rounded-full transition-colors duration-150 drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)] ${
                  isActive ? "text-white font-semibold" : "text-white/90"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {item.icon(isActive)}
                  <span className="text-[10px] leading-tight tracking-tight">
                    {item.mobileLabel}
                  </span>
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
    </>
  );
}
