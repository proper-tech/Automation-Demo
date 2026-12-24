"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import type { PublicAgent } from "@/lib/session";
import { AgentContext } from "./AgentContext";
import { Icon, type IconName } from "./Icon";
import { motion, MotionConfig } from "motion/react";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import CountUp from "../components/reactbits/CountUp";
import { Loading } from "./Loading";
import { MenuMorph } from "./motion";
import { ReminderWatcher } from "./ShareReminder";

// Daily work only. Posting is automatic, so the manual poster and the setup pages sit under "Бусад".
const NAV: { href: string; label: string; icon: IconName; exact?: boolean }[] = [
  { href: "/dashboard", label: "Нүүр", icon: "home", exact: true },
  { href: "/dashboard/listings", label: "Миний зарууд", icon: "building" },
  { href: "/dashboard/groups", label: "ФБ Группууд", icon: "share" },
  { href: "/dashboard/clients", label: "Үйлчлүүлэгчид", icon: "users" },
  { href: "/dashboard/viewings", label: "Үзлэгүүд", icon: "calendar" },
];
// How the work is going.
const NAV_RESULTS: typeof NAV = [
  { href: "/dashboard/goal", label: "Сарын зорилго", icon: "target" },
  { href: "/dashboard/tasks", label: "Хийх ажлууд", icon: "todo" },
  { href: "/dashboard/activity", label: "Сүүлийн үйлдлүүд", icon: "clock" },
  { href: "/dashboard/progress", label: "Зарын явц", icon: "pulse" },
  { href: "/dashboard/stats", label: "Статистик", icon: "chart" },
];
// Set up once, opened rarely: folded away so the daily entries fit on a laptop screen.
const NAV_BOTTOM: typeof NAV = [
  { href: "/dashboard/bot", label: "Чатбот", icon: "chat" },
  { href: "/dashboard/facebook", label: "Гараар пост", icon: "send" },
  { href: "/dashboard/usage", label: "AI кредит", icon: "spark" },
  { href: "/dashboard/settings", label: "Тохиргоо", icon: "settings" },
];

// Phones: the screens used every day, always visible at the bottom. Everything else is behind "Цэс".
const TABS: { href: string; label: string; icon: IconName; exact?: boolean }[] = [
  { href: "/dashboard", label: "Нүүр", icon: "home", exact: true },
  { href: "/dashboard/listings", label: "Зарууд", icon: "building" },
  { href: "/dashboard/listings/new", label: "Шинэ зар", icon: "plus" },
  { href: "/dashboard/viewings", label: "Үзлэг", icon: "calendar" },
];

// Admins run the service, so their menu holds only that. "Агентаар ажиллах" switches to the agent's menu
// for admins who also have their own listings.
const ADMIN_NAV: typeof NAV = [
  { href: "/dashboard/agents", label: "Агентууд", icon: "users" },
  { href: "/dashboard/system", label: "Систем", icon: "key" },
  { href: "/dashboard/settings", label: "Тохиргоо", icon: "settings" },
];

export default function AppShell({ agent, asAgent, children }: { agent: PublicAgent; asAgent: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const admin = agent.role === "admin";
  const adminView = admin && !asAgent;
  // Login always leads to /dashboard, which is an agent's day. An admin's start page is the agent list.
  const toAdminHome = adminView && path === "/dashboard";
  useEffect(() => {
    if (toAdminHome) router.replace("/dashboard/agents");
  }, [toAdminHome, router]);

  function switchView() {
    document.cookie = `view=${adminView ? "agent" : "admin"}; path=/; max-age=31536000; samesite=lax`;
    router.push(adminView ? "/dashboard" : "/dashboard/agents");
    router.refresh();
  }
  const [open, setOpen] = useState(false);
  // null: follow the page (open while one of its pages is on screen). A click decides from then on.
  const [moreOpen, setMoreOpen] = useState<boolean | null>(null);
  const [credits, setCredits] = useState<number | null>(null);

  useEffect(() => setOpen(false), [path]);

  // Escape closes whatever is open on top. Clicking elsewhere closes a listing's "Бусад" menu.
  useEffect(() => {
    const menus = () => document.querySelectorAll<HTMLDetailsElement>("details.more-menu[open]");
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const dialog = document.querySelector<HTMLElement>(".modal-back");
      if (dialog) dialog.click(); // every dialog closes when its backdrop is clicked
      else menus().forEach((m) => { m.open = false; m.querySelector("summary")?.focus(); });
      setOpen(false);
    };
    const onClick = (e: MouseEvent) => menus().forEach((m) => { if (!m.contains(e.target as Node)) m.open = false; });
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  // Credit balance: refresh on navigation and whenever an AI action reports new usage.
  useEffect(() => {
    if (adminView) return; // the balance is not in the admin menu
    const load = () =>
      fetch("/api/usage", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((u) => u && setCredits(u.remaining))
        .catch(() => undefined);
    load();
    window.addEventListener("usage-changed", load);
    return () => window.removeEventListener("usage-changed", load);
  }, [path, adminView]);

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
  const inOthers = NAV_BOTTOM.some(active);
  const showOthers = moreOpen ?? inOthers;
  const initials = agent.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase();

  return (
    <AgentContext.Provider value={agent}>
      {/* "user": motion skips movement for people who turned on Reduce motion in their OS. */}
      <MotionConfig reducedMotion="user">
      <div className="shell">
        <header className="mobilebar">
          <span className="brand-sm"><Logo /></span>
          <ThemeToggle compact />
        </header>
        <aside className={open ? "sidebar open" : "sidebar"}>
          <div className="brand">
            <Logo sub={agent.agency || "Үл хөдлөх хөрөнгө"} />
          </div>
          {!adminView && (
            <Link href="/dashboard/listings/new" className="side-cta">
              <Icon name="plus" /> Шинэ зар оруулах
            </Link>
          )}
          {/* Centred between the button and the account row. */}
          <div className="side-mid">
            {adminView ? (
              <nav className="side-nav">{ADMIN_NAV.map(link)}</nav>
            ) : (
              <>
                <nav className="side-nav">{NAV.map(link)}</nav>
                <span className="side-group">Миний үр дүн</span>
                <nav className="side-nav">{NAV_RESULTS.map(link)}</nav>
                <button className="side-link side-more" onClick={() => setMoreOpen(!showOthers)} aria-expanded={showOthers}>
                  <Icon name="chevron" /> <span>Бусад</span>
                </button>
                {showOthers && <nav className="side-nav">{NAV_BOTTOM.map(link)}</nav>}
              </>
            )}
            {admin && (
              <button className="side-switch" onClick={switchView}>
                {adminView ? "Агентаар ажиллах" : "Админ хэсэг рүү буцах"}
              </button>
            )}
          </div>
          <div className="side-foot">
            <div className="me">
              <span className="avatar-sm">{initials}</span>
              <div className="me-info">
                <strong>{agent.name}</strong>
                <span>{agent.email}</span>
              </div>
            </div>
            <div className="side-buttons">
              <ThemeToggle />
              <button className="theme-toggle" onClick={logout}><Icon name="logout" /> Гарах</button>
            </div>
          </div>
        </aside>
        {open && <div className="scrim" onClick={() => setOpen(false)} />}
        <div className="main">
          {!adminView && <ReminderWatcher />}
          {toAdminHome ? <Loading rows={2} narrow /> : children}
        </div>
        <nav className={adminView ? "tabbar four" : "tabbar"} aria-label="Үндсэн цэс">
          {(adminView ? ADMIN_NAV : TABS).map((t) => {
            const isNew = path === "/dashboard/listings/new";
            const on = !open && (t.href === "/dashboard/listings" && isNew ? false : active(t));
            return (
              <Link key={t.href} href={t.href} className={on ? "on" : ""} aria-current={on ? "page" : undefined} onClick={() => setOpen(false)}>
                <Icon name={t.icon} size={24} />
                {t.label}
              </Link>
            );
          })}
          <button className={open ? "on" : ""} onClick={() => setOpen((v) => !v)} aria-expanded={open}>
            <MenuMorph open={open} />
            {open ? "Хаах" : "Цэс"}
          </button>
        </nav>
      </div>
      </MotionConfig>
    </AgentContext.Provider>
  );
}
