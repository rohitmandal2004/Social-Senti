import { useEffect, useId, useRef, useState } from "react";

/**
 * Accessible keyboard- and pointer-friendly help tooltip for technical metrics.
 */
export default function InfoTooltip({ label, text }) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    function handleOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    function handleEsc(e) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleEsc);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleEsc);
    };
  }, [open]);

  return (
    <span ref={wrapRef} className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={`About ${label}`}
        aria-expanded={open}
        aria-describedby={open ? tooltipId : undefined}
        onClick={() => setOpen((v) => !v)}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        className="inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-mono font-semibold text-[#A3B3C6] bg-[#171C26] border border-white/15 hover:text-white hover:border-white/35 focus-visible:outline-2 focus-visible:outline-[#38BDF8] transition-colors"
      >
        ?
      </button>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className="absolute z-40 left-1/2 -translate-x-1/2 bottom-full mb-2 w-60 sm:w-64 rounded-xl bg-[#0F172A] border border-slate-600/60 px-3 py-2.5 text-xs font-normal normal-case tracking-normal text-[#E2E8F0] shadow-xl pointer-events-none leading-relaxed text-left"
        >
          <span className="block font-semibold text-white mb-0.5">{label}</span>
          {text}
        </span>
      )}
    </span>
  );
}
