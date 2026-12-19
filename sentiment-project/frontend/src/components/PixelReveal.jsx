import { useEffect, useMemo, useState } from "react";

const COLS = 10;
const ROWS = 12;
const TOTAL_TILES = COLS * ROWS;
const TOTAL_DURATION_MS = 680;

function seededRandom(seed) {
  let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Lightweight GPU-composited pixel dissolve reveal.
 * Renders a temporary grid of square tiles that pop out pseudo-randomly to reveal content,
 * then unmounts cleanly so zero DOM overhead remains.
 */
export default function PixelReveal({ children, accentColor = "#11151D" }) {
  const prefersReduced =
    typeof window !== "undefined"
      ? window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      : false;
  const [done, setDone] = useState(prefersReduced);

  const tiles = useMemo(() => {
    return Array.from({ length: TOTAL_TILES }, (_, i) => {
      const col = i % COLS;
      const row = Math.floor(i / COLS);
      // Slight diagonal wave + deterministic jitter for an organic digital dissolve
      const wave = (col / COLS + row / ROWS) * 0.35;
      const jitter = seededRandom(i + 1) * 0.65;
      const delayMs = Math.round((wave + jitter) * 380);
      const tone = seededRandom(i + 77) > 0.5 ? "#0E131B" : "#151C28";
      return { id: i, delayMs, tone };
    });
  }, []);

  useEffect(() => {
    if (prefersReduced) return undefined;
    const timer = window.setTimeout(() => setDone(true), TOTAL_DURATION_MS);
    return () => window.clearTimeout(timer);
  }, [prefersReduced]);

  return (
    <div className="relative overflow-hidden rounded-xl">
      <div className={done ? "" : "pixel-reveal-content"}>{children}</div>

      {!done && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 grid"
          style={{
            gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
          }}
        >
          {tiles.map((tile) => (
            <span
              key={tile.id}
              className="pixel-reveal-tile"
              style={{
                backgroundColor: tile.id % 11 === 0 ? accentColor : tile.tone,
                animationDelay: `${tile.delayMs}ms`,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
