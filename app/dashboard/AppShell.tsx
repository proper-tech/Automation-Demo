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
import { SampleBar } from "./Samples";
import { Face } from "./ui";
import { ReminderWatcher } from "./ShareReminder";
import "./dashboard.css";
import "./look.css";

type Item = { href: string; label: string; icon: IconName; exact?: boolean; also?: string[] };

// What the agent opens every day. Always in view: along the top on a computer, along the bottom on a phone.
const KPI: Item = { href: "/dashboard/kpi", label: "KPI", icon: "chart", also: ["/dashboard/stats"] };
const NAV: Item[] = [
  { href: "/dashboard", label: "Нүүр", icon: "home", exact: true },
  { href: "/dashboard/listings", label: "Зарууд", icon: "building", also: ["/dashboard/facebook", "/dashboard/groups", "/dashboard/progress", "/dashboard/share"] },
  { href: "/dashboard/clients", label: "Үйлчлүүлэгчид", icon: "users", also: ["/dashboard/viewings"] },
  { href: "/dashboard/bot", label: "Чатбот", icon: "chat" },
  KPI,
];
// Pages that belong together share a row of tabs under the menu. A single listing or client has no tabs.
const SECTIONS: { href: string; label: string }[][] = [
  [
    { href: "/dashboard/listings", label: "Миний зарууд" },
    { href: "/dashboard/facebook", label: "Facebook пост" },
    { href: "/dashboard/groups", label: "Группууд" },
    { href: "/dashboard/progress", label: "Зарын явц" },
  ],
  [
    { href: "/dashboard/clients", label: "Үйлчлүүлэгчид" },
    { href: "/dashboard/viewings", label: "Үзлэгүүд" },
  ],
];
// Brokers, and admins who belong to a branch (managedBranch in lib/session.ts). With samples loaded it shows a sample branch.
// It takes the place of their own KPI in the bar, which moves to the menu under their name.
const BRANCH: Item = { href: "/dashboard/branch", label: "Салбар", icon: "branch" };
const BRANCH_NAV = NAV.map((n) => (n === KPI ? BRANCH : n));
const SETTINGS: Item = { href: "/dashboard/settings", label: "Тохиргоо", icon: "settings" };
const ACTIVITY: Item = { href: "/dashboard/activity", label: "Сүүлийн үйлдлүүд", icon: "clock" };

// Admins run the service, so their menu holds only that. "Агентаар ажиллах" switches to the agent's menu
// for admins who also have their own listings.
const ADMIN_NAV: Item[] = [
  { href: "/dashboard/agents", label: "Агентууд", icon: "users" },
  { href: "/dashboard/system", label: "Систем", icon: "key" },
];

export default function AppShell({ agent, asAgent, samples, children }: { agent: PublicAgent; asAgent: boolean; samples: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const admin = agent.role === "admin";
  const adminView = admin && !asAgent;
  const seesBranch = agent.role !== "agent" && (agent.branchId !== null || samples);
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

  // Only admins can open the manual posting page now, so a Facebook token it left in an agent's browser is removed.
  useEffect(() => {
    if (admin) return;
    try {
      localStorage.removeItem("fbpp.userToken");
    } catch {
      /* storage unavailable */
    }
  }, [admin]);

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

  const active = (n: Item) => (n.exact ? path === n.href : [n.href, ...(n.also ?? [])].some((h) => path === h || path.startsWith(h + "/")));
  const nav = adminView ? ADMIN_NAV : seesBranch ? BRANCH_NAV : NAV;
  const mine = adminView ? [SETTINGS] : [...(seesBranch ? [KPI] : []), ACTIVITY, SETTINGS];
  const section = adminView ? undefined : SECTIONS.find((tabs) => tabs.some((t) => t.href === path));
  const link = (n: Item) => (
    <Link key={n.href} href={n.href} aria-current={active(n) ? "page" : undefined} onClick={() => setOpen(false)}>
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
          </nav>
          <div className="top-side">
            {!adminView && (
              <button type="button" className="pill go top-new" onClick={() => setAdding(true)} aria-label="Шинэ зар">
                <Icon name="plus" size={24} /> <span>Шинэ зар</span>
              </button>
            )}
            <button ref={moreButton} type="button" className={open || mine.some(active) ? "me-button on" : "me-button"} aria-expanded={open} aria-controls="more" aria-label="Миний цэс" title="Миний цэс" onClick={() => setOpen((v) => !v)}>
              <Face name={agent.name} id={agent.id} size={46} />
            </button>
          </div>
          {open && (
            <div className="more-panel" id="more" ref={more}>
              <nav className="more-links" aria-label="Миний цэс">{mine.map(link)}</nav>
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
        {section && (
          <nav className="sub-nav" aria-label="Хэсгийн цэс">
            {section.map((t) => <Link key={t.href} href={t.href} aria-current={t.href === path ? "page" : undefined}>{t.label}</Link>)}
          </nav>
        )}
        <div className="main">
          {samples && (!adminView || path.startsWith("/dashboard/branch")) && <SampleBar />}
          {!adminView && <ReminderWatcher />}
          {toAdminHome ? <Loading rows={2} narrow /> : children}
        </div>
        {adding && <NewListing onClose={() => setAdding(false)} />}
      </div>
      </MotionConfig>
    </AgentContext.Provider>
  );
}
