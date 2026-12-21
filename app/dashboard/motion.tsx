"use client";

import { useEffect, useState } from "react";

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Counts from 0 up to `value` once, easing out. Shows the final value straight away
// for people who turned on "reduce motion" in their OS.
export function CountUp({ value, format = String, ms = 900 }: { value: number; format?: (n: number) => string; ms?: number }) {
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (reducedMotion() || value === 0) {
      setShown(value);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - Math.pow(1 - t, 3);
      // Whole numbers while counting so the digits don't flicker through decimals.
      setShown(t < 1 ? Math.round(value * eased) : value);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);

  return <>{format(shown)}</>;
}

type Segment = { key: string; label: string; value: number; href?: string };

// One horizontal bar split by listing status. Segments grow from the left on first paint (CSS).
export function StatusBar({ segments }: { segments: Segment[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0);
  return (
    <div className="statusbar">
      <div className="statusbar-track" role="img" aria-label={segments.map((s) => `${s.label}: ${s.value}`).join(", ")}>
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s, i) => (
              <span
                key={s.key}
                className={`statusbar-seg s-${s.key}`}
                style={{ flexGrow: s.value, animationDelay: `${120 + i * 90}ms` }}
              />
            ))}
      </div>
      <ul className="statusbar-legend">
        {segments.map((s) => (
          <li key={s.key}>
            <span className={`dot s-${s.key}`} />
            <span>{s.label}</span>
            <strong>
              <CountUp value={s.value} />
            </strong>
          </li>
        ))}
      </ul>
    </div>
  );
}
