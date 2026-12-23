"use client";

import { Icon } from "../dashboard/Icon";

// Light / dark switch. The choice is a cookie, so the server already sends the right colours on the
// next page load (app/layout.tsx) and the page never flashes in the wrong one. Both labels are always
// in the page and CSS shows the one that fits, so the button needs no state of its own.
export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  function toggle() {
    const root = document.documentElement;
    const theme = root.dataset.theme === "dark" ? "light" : "dark";
    root.dataset.theme = theme;
    document.cookie = `theme=${theme}; path=/; max-age=31536000; samesite=lax`;
  }
  return (
    <button type="button" className={compact ? "theme-toggle compact" : "theme-toggle"} onClick={toggle} aria-label="Бараан, цайвар өнгө солих">
      <span className="to-dark"><Icon name="moon" /> {!compact && "Бараан"}</span>
      <span className="to-light"><Icon name="sun" /> {!compact && "Цайвар"}</span>
    </button>
  );
}
