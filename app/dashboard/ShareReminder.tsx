"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

// A daily "time to share" reminder in this browser. It is kept on this computer only and fires while
// the app is open in a tab (a desktop notification if allowed, and a banner at the top either way).
// Reminders with the browser closed need a server job; that comes with the hosted version.

const KEY = "share-reminder";
type Saved = { time: string; last: string };

const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local
const nowHM = () => new Date().toTimeString().slice(0, 5);

function read(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { time: typeof v.time === "string" ? v.time : "", last: typeof v.last === "string" ? v.last : "" };
  } catch {
    return { time: "", last: "" };
  }
}
function write(v: Saved) {
  localStorage.setItem(KEY, JSON.stringify(v));
  window.dispatchEvent(new Event(KEY));
}

// Mounted once in the app shell: checks every half minute and shows the reminder.
export function ReminderWatcher() {
  const router = useRouter();
  const [banner, setBanner] = useState<{ left: number } | null>(null);

  useEffect(() => {
    let busy = false;
    async function check() {
      const r = read();
      if (busy || !r.time || r.last === today() || nowHM() < r.time) return;
      busy = true;
      try {
        const res = await fetch(`/api/sharing/today?tz=${new Date().getTimezoneOffset()}`, { cache: "no-store" });
        if (!res.ok) return;
        const t = (await res.json()) as { goal: number; doneToday: number; next: unknown[] };
        write({ ...r, last: today() });
        const left = t.goal - t.doneToday;
        if (left <= 0 || t.next.length === 0) return;
        setBanner({ left });
        if ("Notification" in window && Notification.permission === "granted") {
          const n = new Notification("Зараа группуудад хуваалцах цаг боллоо", {
            body: `Өнөөдөр дахиад ${left} группт хуваалцаарай. Энд дарж эхэлнэ.`,
            tag: KEY,
          });
          n.onclick = () => {
            window.focus();
            router.push("/dashboard/share");
            setBanner(null);
            n.close();
          };
        }
      } finally {
        busy = false;
      }
    }
    check();
    const id = setInterval(check, 30_000);
    window.addEventListener(KEY, check);
    return () => {
      clearInterval(id);
      window.removeEventListener(KEY, check);
    };
  }, [router]);

  if (!banner) return null;
  return (
    <div className="reminder-bar" role="status">
      <Icon name="clock" size={16} />
      <span>Хуваалцах цаг боллоо. Өнөөдөр дахиад {banner.left} группт хуваалцаарай.</span>
      <Link href="/dashboard/share" className="btn primary sm" onClick={() => setBanner(null)}>Эхлэх</Link>
      <button className="link small" onClick={() => setBanner(null)} aria-label="Хаах">Дараа</button>
    </div>
  );
}

// The time picker on the home page.
export function ReminderSetting() {
  const [saved, setSaved] = useState<Saved | null>(null);
  const [time, setTime] = useState("10:00");
  const [perm, setPerm] = useState<NotificationPermission | "none">("default");

  useEffect(() => {
    const r = read();
    setSaved(r);
    if (r.time) setTime(r.time);
    setPerm("Notification" in window ? Notification.permission : "none");
  }, []);

  async function turnOn() {
    if ("Notification" in window && Notification.permission === "default") {
      setPerm(await Notification.requestPermission());
    }
    // Set for today only if the time is still ahead, so turning it on doesn't fire at once.
    const next = { time, last: nowHM() >= time ? today() : "" };
    write(next);
    setSaved(next);
  }
  function turnOff() {
    const next = { time: "", last: "" };
    write(next);
    setSaved(next);
  }

  if (!saved) return null;
  return (
    <div className="reminder-set">
      <Icon name="clock" size={16} />
      {saved.time ? (
        <>
          <span>Өдөр бүр <b>{saved.time}</b>-д сануулна{perm === "denied" ? " (энэ хуудсан дээр)" : ""}.</span>
          <button className="link small" onClick={turnOff}>Унтраах</button>
        </>
      ) : (
        <>
          <span>Өдөр бүр сануулах цаг:</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} aria-label="Сануулах цаг" />
          <button className="btn ghost sm" onClick={turnOn} disabled={!time}>Сануулга асаах</button>
        </>
      )}
    </div>
  );
}
