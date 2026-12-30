"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { PublicAgent } from "@/lib/session";
import { AgentContext } from "./AgentContext";
import { Icon, type IconName } from "./Icon";
import { MotionConfig } from "motion/react";
import { Logo } from "../components/Logo";
import { ThemeToggle } from "../components/ThemeToggle";
import { Loading } from "./Loading";
import { NewListing } from "./NewListing";
import { ReminderWatcher } from "./ShareReminder";
import "./dashboard.css";

type Item = { href: string; label: string; icon: IconName; exact?: boolean };

// What the agent opens every day. Always in view: along the top on a computer, along the bottom on a phone.
// A phone has room for four, so there the clients are the first line behind "Бусад".
const CLIENTS: Item = { href: "/dashboard/clients", label: "Үйлчлүүлэгчид", icon: "users" };
const KPI: Item = { href: "/dashboard/kpi", label: "KPI", icon: "chart" };
const NAV: Item[] = [
  { href: "/dashboard", label: "Нүүр", icon: "home", exact: true },
  { href: "/dashboard/listings", label: "Зарууд", icon: "building" },
  CLIENTS,
  { href: "/dashboard/bot", label: "Чатбот", icon: "chat" },
  KPI,
];
// Everything else is behind "Бусад".
const WORK: Item[] = [
  CLIENTS,
  { href: "/dashboard/viewings", label: "Үзлэгүүд", icon: "calendar" },
  { href: "/dashboard/facebook", label: "Facebook пост", icon: "facebook" },
  { href: "/dashboard/groups", label: "Facebook группууд", icon: "share" },
];
const RESULTS: Item[] = [
  { href: "/dashboard/progress", label: "Зарын явц", icon: "pulse" },
  { href: "/dashboard/activity", label: "Сүүлийн үйлдлүүд", icon: "clock" },
  { href: "/dashboard/stats", label: "Улирлын тайлан", icon: "chart" },
];
// Brokers, and admins who belong to a branch (managedBranch in lib/session.ts).
// It takes the place of their own KPI in the bar, which moves behind "Бусад".
const BRANCH: Item = { href: "/dashboard/branch", label: "Салбар", icon: "branch" };
const BRANCH_NAV = NAV.map((n) => (n === KPI ? BRANCH : n));
const SETTINGS: Item = { href: "/dashboard/settings", label: "Тохиргоо", icon: "settings" };

// Admins run the service, so their menu holds only that. "Агентаар ажиллах" switches to the agent's menu
// for admins who also have their own listings.
const ADMIN_NAV: Item[] = [
  { href: "/dashboard/agents", label: "Агентууд", icon: "users" },
  { href: "/dashboard/system", label: "Систем", icon: "key" },
  SETTINGS,
];

export default function AppShell({ agent, asAgent, children }: { agent: PublicAgent; asAgent: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const admin = agent.role === "admin";
  const adminView = admin && !asAgent;
  const seesBranch = agent.role !== "agent" && agent.branchId !== null;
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
  const [adding, setAdding] = useState(false);
  const more = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);

  useEffect(() => setOpen(false), [path]);

  // Escape closes whatever is open on top. Clicking elsewhere closes the menu and a listing's "Бусад" menu.
  useEffect(() => {
    const menus = () => document.querySelectorAll<HTMLDetailsElement>("details.more-menu[open]");
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      const dialog = document.querySelector<HTMLElement>(".modal-back");
      if (dialog) return dialog.click(); // every dialog closes when its backdrop is clicked
      menus().forEach((m) => { m.open = false; m.querySelector("summary")?.focus(); });
      if (more.current) moreButton.current?.focus();
      setOpen(false);
    };
    const onClick = (e: MouseEvent) => {
      const at = e.target as Node;
      menus().forEach((m) => { if (!m.contains(at)) m.open = false; });
      if (!more.current?.contains(at) && !moreButton.current?.contains(at)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("click", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("click", onClick);
    };
  }, []);

  async function logout() {
    await fetch("/api/account/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const active = (n: Item) => (n.exact ? path === n.href : path === n.href || path.startsWith(n.href + "/"));
  const nav = adminView ? ADMIN_NAV : seesBranch ? BRANCH_NAV : NAV;
  const moreOn = open || !nav.some(active) ? "on" : !adminView && active(CLIENTS) ? "on-phone" : "";
  const link = (n: Item) => (
    <Link key={n.href} href={n.href} className={n === CLIENTS ? "clients-link" : undefined} aria-current={active(n) ? "page" : undefined} onClick={() => setOpen(false)}>
      <Icon name={n.icon} size={22} />
      {n.label}
    </Link>
  );

  return (
    <AgentContext.Provider value={agent}>
      {/* "user": motion skips movement for people who turned on Reduce motion in their OS. */}
      <MotionConfig reducedMotion="user">
      <div className="shell">
        <header className="topbar">
          <Link href="/dashboard" className="top-logo" aria-label="Агент Про, нүүр хуудас"><Logo /></Link>
          <nav className="top-nav" aria-label="Үндсэн цэс">
            {nav.map(link)}
            <button ref={moreButton} type="button" className={moreOn} aria-expanded={open} aria-controls="more" onClick={() => setOpen((v) => !v)}>
              <Icon name="dots" size={22} />
              Бусад
            </button>
          </nav>
          {!adminView && (
            <button type="button" className="pill go top-new" onClick={() => setAdding(true)} aria-label="Шинэ зар">
              <Icon name="plus" size={24} /> <span>Шинэ зар</span>
            </button>
          )}
          {open && (
            <div className="more-panel" id="more" ref={more}>
              {!adminView && (
                <div className="more-links">
                  <nav aria-label="Өдөр тутмын ажил">{WORK.map(link)}</nav>
                  <nav aria-label="Үр дүн, тохиргоо">{[...(seesBranch ? [KPI] : []), ...RESULTS, SETTINGS].map(link)}</nav>
                </div>
              )}
              <div className="more-me">
                <p><strong>{agent.name}</strong>{agent.agency && <span>{agent.agency}</span>}<span>{agent.email}</span></p>
                <div>
                  {admin && <button type="button" className="theme-toggle" onClick={switchView}>{adminView ? "Агентаар ажиллах" : "Админ хэсэг"}</button>}
                  <ThemeToggle />
                  <button type="button" className="theme-toggle" onClick={logout}><Icon name="logout" /> Гарах</button>
                </div>
              </div>
            </div>
          )}
        </header>
        <div className="main">
          {!adminView && <ReminderWatcher />}
          {toAdminHome ? <Loading rows={2} narrow /> : children}
        </div>
        {adding && <NewListing onClose={() => setAdding(false)} />}
      </div>
      </MotionConfig>
    </AgentContext.Provider>
  );
}
