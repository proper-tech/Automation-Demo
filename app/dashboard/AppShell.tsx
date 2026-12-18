"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicAgent } from "@/lib/session";
import { AgentContext } from "./AgentContext";
import { Icon, type IconName } from "./Icon";

const NAV: { href: string; label: string; icon: IconName; exact?: boolean }[] = [
  { href: "/dashboard", label: "Нүүр", icon: "home", exact: true },
  { href: "/dashboard/listings", label: "Миний зарууд", icon: "building" },
  { href: "/dashboard/clients", label: "Үйлчлүүлэгчид", icon: "users" },
  { href: "/dashboard/viewings", label: "Үзлэгүүд", icon: "calendar" },
  { href: "/dashboard/facebook", label: "Facebook пост", icon: "send" },
];
const NAV_BOTTOM: typeof NAV = [
  { href: "/dashboard/usage", label: "AI кредит", icon: "spark" },
  { href: "/dashboard/settings", label: "Тохиргоо", icon: "settings" },
];

const BIG_KEY = "ui.bigText";

export default function AppShell({ agent, children }: { agent: PublicAgent; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [big, setBig] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);

  useEffect(() => setBig(document.documentElement.classList.contains("big")), []);
  useEffect(() => setOpen(false), [path]);

  // Credit balance: refresh on navigation and whenever an AI action reports new usage.
  useEffect(() => {
    const load = () =>
      fetch("/api/usage", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((u) => u && setCredits(u.remaining))
        .catch(() => undefined);
    load();
    window.addEventListener("usage-changed", load);
    return () => window.removeEventListener("usage-changed", load);
  }, [path]);

  function toggleBig() {
    const next = !big;
    setBig(next);
    document.documentElement.classList.toggle("big", next);
    try {
      localStorage.setItem(BIG_KEY, next ? "1" : "0");
    } catch {
      /* ignore */
    }
  }

  async function logout() {
    await fetch("/api/account/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const active = (n: (typeof NAV)[number]) => (n.exact ? path === n.href : path === n.href || path.startsWith(n.href + "/"));
  const link = (n: (typeof NAV)[number]) => (
    <Link key={n.href} href={n.href} className={active(n) ? "side-link on" : "side-link"}>
      <Icon name={n.icon} />
      <span>{n.label}</span>
      {n.href === "/dashboard/usage" && credits !== null && <span className="side-badge">{credits}</span>}
    </Link>
  );
  const initials = agent.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <AgentContext.Provider value={agent}>
      <div className="shell">
        <header className="mobilebar">
          <button className="iconbtn" onClick={() => setOpen((v) => !v)} aria-label="Цэс">
            <Icon name="menu" />
          </button>
          <span className="brand-sm">Агент Про</span>
        </header>
        <aside className={open ? "sidebar open" : "sidebar"}>
          <div className="brand">
            <span className="brand-mark">
              <Icon name="key" />
            </span>
            <div>
              <strong>Агент Про</strong>
              <span>{agent.agency || "Үл хөдлөх хөрөнгө"}</span>
            </div>
          </div>
          <Link href="/dashboard/listings/new" className="side-cta">
            <Icon name="plus" /> Шинэ зар
          </Link>
          <nav className="side-nav">{NAV.map(link)}</nav>
          <div className="side-foot">
            <nav className="side-nav">{NAV_BOTTOM.map(link)}</nav>
            <button className={big ? "side-link on" : "side-link"} onClick={toggleBig} aria-pressed={big}>
              <Icon name="text" />
              <span>{big ? "Энгийн үсэг" : "Том үсэг"}</span>
            </button>
            <div className="me">
              <span className="avatar-sm">{initials}</span>
              <div className="me-info">
                <strong>{agent.name}</strong>
                <span>{agent.email}</span>
              </div>
              <button className="iconbtn" onClick={logout} title="Гарах" aria-label="Гарах">
                <Icon name="logout" />
              </button>
            </div>
          </div>
        </aside>
        {open && <div className="scrim" onClick={() => setOpen(false)} />}
        <div className="main">{children}</div>
      </div>
    </AgentContext.Provider>
  );
}
