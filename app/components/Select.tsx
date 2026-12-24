"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, type IconName } from "../dashboard/Icon";

export type SelectOption<V extends string = string> = { value: V; label: string };

type Props<V extends string> = {
  value: V;
  onChange: (value: V) => void;
  options: SelectOption<V>[];
  placeholder?: string; // shown while the value matches no option
  required?: boolean;
  disabled?: boolean;
  icon?: IconName;
  className?: string; // size and place in the page: "bigin", "cur", "fit"
  "aria-label"?: string; // only when no <label> wraps it
};

type Place = { left: number; width: number; maxHeight: number; top?: number; bottom?: number };

// The app's one dropdown. The list is drawn in <body>, so dialogs and scrolling panels can't cut it off.
// Keyboard: arrows, Home, End, Enter, Space, Escape, Tab, or type the first letters. Focus stays on the button.
export function Select<V extends string>({ value, onChange, options, placeholder = "Сонгох", required, disabled, icon, className = "", ...aria }: Props<V>) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });
  const [place, setPlace] = useState<Place | null>(null); // null = closed
  const [active, setActive] = useState(0);
  const [missing, setMissing] = useState(false); // the form was sent without a required choice
  const open = place !== null;
  const chosen = options.findIndex((o) => o.value === value);

  function show() {
    if (disabled || !button.current) return;
    const r = button.current.getBoundingClientRect();
    const below = window.innerHeight - r.bottom - 14;
    const above = r.top - 14;
    const up = below < Math.min(320, options.length * 48 + 12) && above > below;
    const width = Math.min(Math.max(r.width, 200), window.innerWidth - 16);
    setPlace({
      width,
      left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)),
      maxHeight: Math.min(360, up ? above : below),
      ...(up ? { bottom: window.innerHeight - r.top + 6 } : { top: r.bottom + 6 }),
    });
    setActive(Math.max(0, chosen));
  }
  const close = () => setPlace(null);
  function choose(i: number) {
    close();
    setMissing(false);
    if (options[i] && options[i].value !== value) onChange(options[i].value);
  }

  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      const t = e.target as Node;
      if (!list.current?.contains(t) && !button.current?.contains(t)) setPlace(null);
    };
    const shut = () => setPlace(null);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("scroll", outside, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("scroll", outside, true);
      window.removeEventListener("resize", shut);
    };
  }, [open]);

  useLayoutEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Tab") return close();
    if (e.key === "Escape") {
      if (!open) return;
      e.nativeEvent.stopImmediatePropagation(); // close the list, not the dialog around it (AppShell)
      return close();
    }
    const typing = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;
    const continuing = Date.now() - typed.current.at < 700;
    if (typing && (e.key !== " " || (continuing && typed.current.text))) {
      e.preventDefault();
      const text = (continuing ? typed.current.text : "") + e.key.toLowerCase();
      typed.current = { text, at: Date.now() };
      const i = options.findIndex((o) => o.label.toLowerCase().startsWith(text));
      if (!open) show();
      if (i >= 0) setActive(i);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(e.key)) return;
    e.preventDefault();
    if (!open) return show();
    if (e.key === "Enter" || e.key === " ") return choose(active);
    const last = options.length - 1;
    setActive((i) => (e.key === "Home" ? 0 : e.key === "End" ? last : e.key === "ArrowDown" ? Math.min(last, i + 1) : Math.max(0, i - 1)));
  }

  return (
    <span className={`select ${className}`}>
      <button
        ref={button}
        type="button"
        className="select-btn"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        aria-required={required}
        aria-invalid={missing || undefined}
        aria-describedby={missing ? `${id}-err` : undefined}
        disabled={disabled}
        onClick={() => (open ? close() : show())}
        onKeyDown={onKeyDown}
        {...aria}
      >
        {icon && <Icon name={icon} />}
        <span className={options[chosen]?.value ? "select-value" : "select-value unset"}>{options[chosen]?.label ?? placeholder}</span>
        <Icon name="chevron" size={20} />
      </button>
      {/* Stops a form that is sent without a required choice, and says so under the button. */}
      {required && (
        <input
          type="text" className="select-required" value={value} onChange={() => undefined} required tabIndex={-1} aria-hidden="true"
          onInvalid={(e) => { e.preventDefault(); setMissing(true); button.current?.focus(); }}
        />
      )}
      {missing && <span id={`${id}-err`} className="select-err" role="alert">Эндээс нэгийг сонгоно уу</span>}
      {place &&
        createPortal(
          <ul ref={list} id={id} role="listbox" className="select-list" style={place}>
            {options.map((o, i) => (
              <li
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === chosen}
                className={i === active ? "active" : ""}
                onPointerMove={() => setActive(i)}
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => { e.stopPropagation(); choose(i); }}
              >
                <span>{o.label}</span>
                {i === chosen && <Icon name="check" />}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </span>
  );
}

// { sale: "Зарна" } -> [{ value: "sale", label: "Зарна" }]
export const toOptions = <V extends string>(labels: Record<V, string>) =>
  (Object.entries(labels) as [V, string][]).map(([value, label]) => ({ value, label }));
