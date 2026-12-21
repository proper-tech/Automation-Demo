"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicAgent } from "@/lib/session";
import { AgentContext } from "./AgentContext";
import { Icon, type IconName } from "./Icon";
import { motion, MotionConfig } from "motion/react";
import { Logo } from "../components/Logo";
import CountUp from "../components/reactbits/CountUp";
import { MenuMorph } from "./motion";

// Daily work only. Posting is automatic, so the manual poster and the setup pages sit under "Бусад".
const NAV: { href: string; label: string; icon: IconName; exact?: boolean }[] = [
  { href: "/dashboard", label: "Нүүр", icon: "home", exact: true },
  { href: "/dashboard/listings", label: "Миний зарууд", icon: "building" },
  { href: "/dashboard/groups", label: "Миний бүлгүүд", icon: "share" },
  { href: "/dashboard/clients", label: "Үйлчлүүлэгчид", icon: "users" },
  { href: "/dashboard/viewings", label: "Үзлэгүүд", icon: "calendar" },
];
const NAV_BOTTOM: typeof NAV = [
  { href: "/dashboard/bot", label: "Чатбот", icon: "chat" },
  { href: "/dashboard/facebook", label: "Гараар пост", icon: "send" },
  { href: "/dashboard/usage", label: "AI кредит", icon: "spark" },
  { href: "/dashboard/settings", label: "Тохиргоо", icon: "settings" },
];

export default function AppShell({ agent, children }: { agent: PublicAgent; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [credits, setCredits] = useState<number | null>(null);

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

  async function logout() {
    await fetch("/api/account/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const active = (n: (typeof NAV)[number]) => (n.exact ? path === n.href : path === n.href || path.startsWith(n.href + "/"));
  const link = (n: (typeof NAV)[number]) => (
    <Link key={n.href} href={n.href} className={active(n) ? "side-link on" : "side-link"}>
      {/* One shared indicator that slides to whichever link is active. */}
      {active(n) && <motion.span layoutId="side-indicator" className="side-indicator" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
      <Icon name={n.icon} />
      <span>{n.label}</span>
      {n.href === "/dashboard/usage" && credits !== null && (
        <span className="side-badge">
          <CountUp to={credits} mode="roll" trigger="load" duration={0.8} />
        </span>
      )}
    </Link>
  );
  const initials = agent.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <AgentContext.Provider value={agent}>
      {/* "user": motion skips movement for people who turned on Reduce motion in their OS. */}
      <MotionConfig reducedMotion="user">
      <div className="shell">
        <header className="mobilebar">
          <button className="iconbtn" onClick={() => setOpen((v) => !v)} aria-label={open ? "Цэс хаах" : "Цэс"} aria-expanded={open}>
            <MenuMorph open={open} />
          </button>
          <span className="brand-sm"><Logo /></span>
        </header>
        <aside className={open ? "sidebar open" : "sidebar"}>
          <div className="brand">
            <Logo sub={agent.agency || "Үл хөдлөх хөрөнгө"} />
          </div>
          <Link href="/dashboard/listings/new" className="side-cta">
            <Icon name="plus" /> Шинэ зар оруулах
          </Link>
          <nav className="side-nav">{NAV.map(link)}</nav>
          <div className="side-foot">
            <span className="side-group">Бусад</span>
            <nav className="side-nav">{NAV_BOTTOM.map(link)}</nav>
            <div className="me">
              <span className="avatar-sm">{initials}</span>
              <div className="me-info">
                <strong>{agent.name}</strong>
                <span>{agent.email}</span>
              </div>
              <button className="xbtn" onClick={logout} aria-label="Гарах">
                <Icon name="logout" />
                <span className="xbtn-label">Гарах</span>
              </button>
            </div>
          </div>
        </aside>
        {open && <div className="scrim" onClick={() => setOpen(false)} />}
        <div className="main">{children}</div>
      </div>
      </MotionConfig>
    </AgentContext.Provider>
  );
}
