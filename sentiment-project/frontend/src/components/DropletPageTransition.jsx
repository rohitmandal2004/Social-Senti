import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

const ROUTE_ORDER = {
  "/": 0,
  "/batch": 1,
  "/performance": 2,
  "/how-it-works": 3,
};

function getRouteIndex(pathname) {
  if (pathname === "/") return 0;
  for (const [prefix, idx] of Object.entries(ROUTE_ORDER)) {
    if (prefix !== "/" && pathname.startsWith(prefix)) return idx;
  }
  return 0;
}

/**
 * Directional GPU-composited page transition synchronized with the navbar tab order.
 * Slides smoothly from right-to-left when advancing tabs, and left-to-right when returning.
 */
export default function DropletPageTransition({ children }) {
  const location = useLocation();
  const pageWrapRef = useRef(null);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    if (prevPathRef.current === location.pathname) return;

    const prevIdx = getRouteIndex(prevPathRef.current);
    const nextIdx = getRouteIndex(location.pathname);
    prevPathRef.current = location.pathname;

    window.scrollTo({ top: 0, behavior: "smooth" });

    const wrapEl = pageWrapRef.current;
    if (!wrapEl) return;

    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      return;
    }

    const offsetX = nextIdx >= prevIdx ? 18 : -18;

    wrapEl.getAnimations?.().forEach((a) => a.cancel());
    wrapEl.animate(
      [
        {
          opacity: 0,
          transform: `translate3d(${offsetX}px, 4px, 0)`,
        },
        {
          opacity: 1,
          transform: "translate3d(0, 0, 0)",
        },
      ],
      {
        duration: 300,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
        fill: "both",
      }
    );
  }, [location.pathname]);

  return (
    <div ref={pageWrapRef} className="relative z-10 will-change-transform">
      {children}
    </div>
  );
}
