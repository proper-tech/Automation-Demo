"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Icon, type IconName } from "./Icon";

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

// Hamburger that morphs into an X: the top and bottom strokes swing to the diagonals, the
// middle one fades. Same 24px grid and stroke as Icon so it lines up with the other icons.
export function MenuMorph({ open }: { open: boolean }) {
  const t = { type: "spring", stiffness: 420, damping: 30 } as const;
  return (
    <svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true" className="icon">
      <motion.line initial={false} animate={open ? { x1: 5, y1: 5, x2: 19, y2: 19 } : { x1: 3, y1: 6, x2: 21, y2: 6 }} transition={t} />
      <motion.line initial={false} x1={3} y1={12} x2={21} y2={12} animate={{ opacity: open ? 0 : 1 }} transition={{ duration: 0.15 }} />
      <motion.line initial={false} animate={open ? { x1: 5, y1: 19, x2: 19, y2: 5 } : { x1: 3, y1: 18, x2: 21, y2: 18 }} transition={t} />
    </svg>
  );
}

// Swaps one icon for another with a quick turn-and-scale, e.g. link -> check after copying.
export function SwapIcon({ name, size = 14 }: { name: IconName; size?: number }) {
  return (
    <span className="swap-icon" style={{ width: size, height: size }}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={name}
          initial={{ opacity: 0, scale: 0.4, rotate: -90 }}
          animate={{ opacity: 1, scale: 1, rotate: 0 }}
          exit={{ opacity: 0, scale: 0.4, rotate: 90 }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
        >
          <Icon name={name} size={size} />
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
