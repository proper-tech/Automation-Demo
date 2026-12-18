"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

const BIG_KEY = "ui.bigText";

export default function TopNav() {
  const path = usePathname();
  const [big, setBig] = useState(false);
  const [credits, setCredits] = useState<{ remaining: number; allowance: number } | null>(null);

  useEffect(() => {
    try {
      setBig(localStorage.getItem(BIG_KEY) === "1");
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("big", big);
  }, [big]);

  // Refresh the balance on every page change and whenever an AI action reports new usage.
  useEffect(() => {
    const load = () =>
      fetch("/api/usage", { cache: "no-store" })
        .then((r) => r.json())
        .then((u) => setCredits({ remaining: u.remaining, allowance: u.allowance }))
        .catch(() => undefined);
    load();
    window.addEventListener("usage-changed", load);
    return () => window.removeEventListener("usage-changed", load);
  }, [path]);

  function toggleBig() {
    const next = !big;
    setBig(next);
    try {
      localStorage.setItem(BIG_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  const tab = (href: string, label: string, active: boolean) => (
    <Link href={href} className={active ? "navlink on" : "navlink"}>
      {label}
    </Link>
  );

  return (
    <nav className="topnav">
      <div className="topnav-in">
        {tab("/dashboard", "🏠 Миний зарууд", path === "/dashboard" || /^\/dashboard\/(?!usage)/.test(path))}
        {tab("/", "📣 Facebook пост", path === "/")}
        {tab("/dashboard/usage", "💳 Кредит", path === "/dashboard/usage")}
        <span className="spacer" />
        {credits && (
          <Link href="/dashboard/usage" className="credits" title="Энэ сард үлдсэн AI кредит">
            AI кредит: <strong>{credits.remaining}</strong> / {credits.allowance}
          </Link>
        )}
        <button className={big ? "bigtoggle on" : "bigtoggle"} onClick={toggleBig} aria-pressed={big}>
          {big ? "Энгийн үсэг" : "А+ Том үсэг"}
        </button>
      </div>
    </nav>
  );
}
