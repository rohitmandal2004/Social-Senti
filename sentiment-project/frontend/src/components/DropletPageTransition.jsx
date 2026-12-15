import { useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";

/**
 * Clean, subtle page fade when switching routes so all liquid slime/droplet
 * focus stays purely on the sliding navigation indicator between buttons.
 */
export default function DropletPageTransition({ children }) {
  const location = useLocation();
  const pageWrapRef = useRef(null);
  const prevPathRef = useRef(location.pathname);

  useEffect(() => {
    if (prevPathRef.current === location.pathname) return;
    prevPathRef.current = location.pathname;

    const wrapEl = pageWrapRef.current;
    if (!wrapEl) return;

    wrapEl.getAnimations?.().forEach((a) => a.cancel());
    wrapEl.animate(
      [
        { opacity: 0.35, transform: "translate3d(0, 6px, 0)" },
        { opacity: 1, transform: "translate3d(0, 0, 0)" },
      ],
      {
        duration: 220,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      }
    );
  }, [location.pathname]);

  return (
    <div ref={pageWrapRef} className="relative z-10">
      {children}
    </div>
  );
}
