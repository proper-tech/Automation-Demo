"use client";

import { Icon } from "./Icon";

// Small pieces shared by the home, chatbot, Facebook and KPI pages.

const TINTS = ["#ffd0c2", "#ffe39a", "#c9dcff", "#cdeedd", "#e6d6fb"];

// A circle with the person's first letter; the colour stays the same for the same person.
export function Face({ name, id = name, size = 52 }: { name: string; id?: string; size?: number }) {
  const known = !name.startsWith("Messenger хэрэглэгч");
  const tint = TINTS[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % TINTS.length];
  return (
    <span className="face" style={{ width: size, height: size, fontSize: size * 0.42, background: tint }} aria-hidden="true">
      {known ? name.trim()[0]?.toUpperCase() : <Icon name="users" size={size * 0.44} />}
    </span>
  );
}

export function BigSwitch({ on, onChange, label, disabled }: { on: boolean; onChange: (on: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="big-switch" onClick={() => onChange(!on)} disabled={disabled}>
      <span className="big-switch-track"><span /></span>
      {label}
    </button>
  );
}

// eslint-disable-next-line @next/next/no-img-element
export const Photo = ({ name, className = "" }: { name: string | null | undefined; className?: string }) => name
  ? <img className={`photo ${className}`} src={`/api/uploads/${name}`} alt="" />
  : <span className={`photo none ${className}`}><Icon name="building" size={28} /></span>;

export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
