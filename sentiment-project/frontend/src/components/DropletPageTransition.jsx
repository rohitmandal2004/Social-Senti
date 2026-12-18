import { useLayoutEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

const ROUTE_ORIGINS = [
  { prefix: "/analyze", mobileX: 16, desktopX: 36 },
  { prefix: "/batch", mobileX: 38, desktopX: 48 },
  { prefix: "/performance", mobileX: 62, desktopX: 60 },
  { prefix: "/how-it-works", mobileX: 84, desktopX: 72 },
];

function getRouteOrigin(pathname) {
  for (const route of ROUTE_ORIGINS) {
    if (pathname.startsWith(route.prefix)) return route;
  }
  return ROUTE_ORIGINS[0];
}

/**
 * Pure GPU-composited macOS Dock window-open transition.
 * Runs before paint via useLayoutEffect with transform + opacity only for 60/120fps smoothness.
 */
export default function DropletPageTransition({ children }) {
  const location = useLocation();
  const pageWrapRef = useRef(null);
  const prevPathRef = useRef(location.pathname);

  useLayoutEffect(() => {
    if (prevPathRef.current === location.pathname) return;

    prevPathRef.current = location.pathname;

    window.scrollTo({ top: 0, behavior: "instant" });

    const wrapEl = pageWrapRef.current;
    if (!wrapEl) return;

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const isMobile = window.matchMedia?.("(max-width: 767px)").matches;
    const origin = getRouteOrigin(location.pathname);
    const originX = isMobile ? origin.mobileX : origin.desktopX;
    const originY = isMobile
      ? `${Math.round(window.innerHeight * 0.85)}px`
      : "44px";
    const startY = isMobile ? 32 : -16;

    wrapEl.style.transformOrigin = `${originX}% ${originY}`;
    wrapEl.getAnimations?.().forEach((a) => a.cancel());

    const anim = wrapEl.animate(
      [
        {
          opacity: 0,
          transform: `translate3d(0, ${startY}px, 0) scale(0.84)`,
        },
        {
          opacity: 1,
          transform: "translate3d(0, 0, 0) scale(1)",
        },
      ],
      {
        duration: 500,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "none",
      }
    );

    anim.onfinish = () => {
      if (wrapEl) wrapEl.style.transformOrigin = "";
    };

    return () => {
      anim.cancel();
    };
  }, [location.pathname]);

  return (
    <div ref={pageWrapRef} className="relative z-10 will-change-transform">
      {children}
    </div>
  );
}
