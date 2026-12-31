"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { type HelpTopic, MASCOT } from "@/lib/helpGuide";
import { RobotBody } from "../components/RobotBody";
import { Icon } from "./Icon";
import { still } from "./ui";

// The mascot out of his button: walks along the bottom of the window, hops onto cards, points at buttons.
// He only moves himself and shows a hint. He never clicks, types or changes anything on the page.
const W = 64;
const H = 94;
const FIRST_MS = 2_500;
const EVERY_MS = 50_000; // between walks
const QUIET_MS = 6_000; // since the person last clicked, typed or scrolled
const AWAY_MS = 5 * 60_000; // nobody is there: stay home
const HELLO = "helper.hello";

type Pose = "stand" | "walk" | "jump" | "sit" | "point" | "wave" | "held" | "cheer";
type Spot = { sel: string; say: string; sit?: boolean };

// What he visits on his own, and what he says there. Only spots that are on screen are used.
const SPOTS: Spot[] = [
  { sel: ".top-new", say: "Шинэ зараа эндээс оруулна." },
  { sel: ".kpi-peek", say: "Энэ сарын оноо тань. Дарвал дэлгэрэнгүй гарна.", sit: true },
  { sel: ".jobs .job", say: "Энэ ажлыг дуусгаад «Болсон» дараарай." },
  { sel: ".first-steps li", say: "Гурван алхам л байна. Хамт хийе!" },
  { sel: ".listing", say: "Сайхан зурагтай зарыг хүн илүү анзаардаг.", sit: true },
  { sel: ".post-card", say: "Постоо эндээс сонгож хараарай.", sit: true },
  { sel: ".big-switch", say: "Чатботоо эндээс асааж, унтраана." },
  { sel: ".people .person", say: "Дарвал ярианыг нь харна." },
  { sel: ".sub-nav a:last-child", say: "Энэ хуудсыг үзсэн үү?" },
  { sel: ".page-head .btn.primary", say: "Эндээс эхэлнэ." },
  { sel: ".page .card", say: "Энд жаахан сууя.", sit: true },
];
// Where he can land when he is dropped.
const LEDGES = ".card, .listing, .job, .post-card, .kpi-peek, .next-view, .talk, .person";

class Stopped extends Error {}

const seen = (el: Element) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
const find = (sel: string) => [...document.querySelectorAll<HTMLElement>(sel)].find(seen);
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export type Guide = { topic: HelpTopic; key: number };

export function Roamer({ dock, chatOpen, calm, guide, onOut, onAsk }: {
  dock: React.RefObject<HTMLButtonElement | null>; chatOpen: boolean; calm: boolean; guide: Guide | null;
  onOut: (out: boolean) => void; onAsk: () => void;
}) {
  const path = usePathname();
  const router = useRouter();
  const [out, setOut] = useState(false);
  const [line, setLine] = useState("");
  const me = useRef<HTMLDivElement>(null);
  const bubble = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLSpanElement>(null);
  const at = useRef({ x: 0, y: 0 });
  const run = useRef(0); // every new action takes the next number; the one before it stops
  const isOut = useRef(false);
  const guiding = useRef(false);
  const perch = useRef<{ el: HTMLElement; dx: number; below: boolean; sit: boolean; ringed: boolean } | null>(null);
  const lastSpot = useRef("");
  const lastTrip = useRef(0);
  const touched = useRef(0);
  const now = useRef({ chatOpen, calm });
  now.current = { chatOpen, calm };

  // ---- Where things are ----
  const floor = () => {
    const nav = document.querySelector(".top-nav")?.getBoundingClientRect();
    return (nav && nav.top > window.innerHeight / 2 ? nav.top : window.innerHeight) - H - 4; // on a phone the menu is the floor
  };
  const ceiling = () => document.querySelector(".topbar")?.getBoundingClientRect().bottom ?? 0;
  const doorstep = () => {
    const r = dock.current?.getBoundingClientRect();
    return r ? { x: r.left + r.width / 2 - W / 2, y: r.top + r.height / 2 - H / 2 } : { x: window.innerWidth - W - 20, y: floor() };
  };

  // ---- Drawing: straight to the page, without a React render for each frame ----
  function place(x: number, y: number) {
    at.current = { x, y };
    if (me.current) me.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    if (bubble.current) {
      const b = bubble.current;
      const w = b.offsetWidth;
      const under = y - b.offsetHeight - 10 < 8;
      b.style.transform = `translate(${clamp(x + W / 2 - w / 2, 8, document.documentElement.clientWidth - w - 8) - x}px, ${under ? H + 8 : -b.offsetHeight - 8}px)`;
    }
  }
  useEffect(() => place(at.current.x, at.current.y), [line, out]);
  function pose(p: Pose, dir?: "up" | "down") {
    if (!me.current) return;
    me.current.dataset.pose = p;
    me.current.dataset.dir = dir ?? "";
  }
  const face = (right: boolean) => { if (me.current) me.current.dataset.face = right ? "right" : "left"; };
  function mark(el: HTMLElement | null) {
    const s = ring.current;
    if (!s) return;
    s.hidden = !el;
    if (!el) return;
    const r = el.getBoundingClientRect();
    Object.assign(s.style, { left: `${r.left - 6}px`, top: `${r.top - 6}px`, width: `${r.width + 12}px`, height: `${r.height + 12}px` });
  }

  // ---- Moves ----
  const check = (id: number) => { if (run.current !== id) throw new Stopped(); };
  const wait = async (id: number, ms: number) => { await new Promise((ok) => setTimeout(ok, ms)); check(id); };
  const animate = (id: number, ms: number, frame: (k: number) => void) => new Promise<void>((ok, stop) => {
    if (still()) { frame(1); return ok(); }
    let start = 0;
    const step = (t: number) => {
      if (run.current !== id) return stop(new Stopped());
      start ||= t;
      const k = Math.min(1, (t - start) / ms);
      frame(k);
      if (k < 1) requestAnimationFrame(step); else ok();
    };
    requestAnimationFrame(step);
  });
  async function walk(id: number, x: number) {
    const from = at.current.x;
    const far = Math.abs(x - from);
    if (far < 4) return;
    face(x > from);
    pose("walk");
    await animate(id, (far / Math.max(150, far / 3.5)) * 1000, (k) => place(from + (x - from) * k, at.current.y));
    pose("stand");
  }
  async function hop(id: number, x: number, y: number) {
    const from = { ...at.current };
    if (Math.abs(x - from.x) > 4) face(x > from.x);
    pose("jump");
    await animate(id, 420 + Math.abs(y - from.y) * 0.5, (k) => place(from.x + (x - from.x) * k, from.y + (y - from.y) * k - 200 * k * (1 - k)));
    pose("stand");
  }
  async function leave(id: number) {
    if (isOut.current) return;
    const d = doorstep();
    isOut.current = true;
    setOut(true);
    onOut(true);
    place(d.x, d.y);
    await hop(id, d.x - 84, floor());
  }
  async function home(id: number) {
    setLine("");
    mark(null);
    perch.current = null;
    guiding.current = false;
    if (!isOut.current) return;
    const d = doorstep();
    if (Math.abs(at.current.y - floor()) > 2) await hop(id, clamp(at.current.x, 8, d.x - 70), floor());
    await walk(id, d.x - 70);
    await hop(id, d.x, d.y);
    isOut.current = false;
    lastTrip.current = Date.now();
    setOut(false);
    onOut(false);
  }
  async function start(work: (id: number) => Promise<void>) {
    const id = ++run.current;
    try {
      await work(id);
    } catch (e) {
      if (!(e instanceof Stopped)) throw e;
    }
  }
  const goHome = () => start(home);

  // Stands on top of an element, or under it and points up when there is no room above.
  function spotOn(p: NonNullable<typeof perch.current>) {
    const r = p.el.getBoundingClientRect();
    return { x: clamp(r.left + p.dx, 8, window.innerWidth - W - 8), y: p.below ? r.bottom + 8 : r.top - H + (p.sit ? 24 : 4) };
  }
  async function climb(id: number, el: HTMLElement, sit: boolean, ringed: boolean) {
    const r = el.getBoundingClientRect();
    const below = r.top - H < ceiling();
    const dx = !ringed && r.width > W * 3 ? r.width * (0.25 + Math.random() * 0.5) - W / 2 : r.width / 2 - W / 2;
    const p = { el, dx, below, sit: sit && !below, ringed };
    const to = spotOn(p);
    await walk(id, clamp(to.x + (to.x > at.current.x ? -40 : 40), 8, window.innerWidth - W - 8));
    await hop(id, spotOn(p).x, spotOn(p).y);
    perch.current = p;
    if (p.sit) pose("sit"); else pose("point", below ? "up" : "down");
    // The element gives a little under his weight.
    if (!still()) el.animate([{ translate: "0 0" }, { translate: below ? "0 -4px" : "0 5px" }, { translate: "0 0" }], { duration: 320, easing: "ease-out" });
    if (ringed) mark(el);
  }

  async function wander(id: number) {
    const high = ceiling();
    const low = floor() + H;
    const near = SPOTS.flatMap((s) => {
      const el = [...document.querySelectorAll<HTMLElement>(s.sel)].find((e) => {
        const r = e.getBoundingClientRect();
        return seen(e) && r.left >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= low && (r.top - H >= high || r.bottom + H + 8 <= low);
      });
      return el ? [{ ...s, el }] : [];
    });
    const fresh = near.filter((s) => s.sel !== lastSpot.current);
    const pick = (fresh.length ? fresh : near)[Math.floor(Math.random() * (fresh.length || near.length))];
    await leave(id);
    if (pick) {
      lastSpot.current = pick.sel;
      await climb(id, pick.el, Boolean(pick.sit), false);
      setLine(pick.say);
      await wait(id, 6_500);
    } else {
      await walk(id, Math.max(8, at.current.x - 220));
      pose("wave");
      await wait(id, 2_500);
    }
    await home(id);
  }

  async function say(id: number, p: Pose, text: string, ms: number) {
    await leave(id);
    pose(p);
    setLine(text);
    await wait(id, ms);
    await home(id);
  }

  // ---- "Show me": goes to the page of a help topic and points at the real button ----
  useEffect(() => {
    const show = guide?.topic.show;
    if (!guide || !show) return;
    let target: HTMLElement | undefined;
    const pressed = () => goHome();
    start(async (id) => {
      guiding.current = true;
      setLine("");
      mark(null);
      perch.current = null;
      if (show.href && show.href !== window.location.pathname) router.push(show.href);
      for (let i = 0; i < 35; i++) {
        if (!show.href || window.location.pathname === show.href) target = find(show.sel);
        if (target) break;
        await wait(id, 200);
      }
      if (!target) return say(id, "wave", "Энэ товч одоо энд алга. Алхмуудыг над дээр дарж дахин уншаарай.", 7_000);
      const r = target.getBoundingClientRect();
      if (r.top < ceiling() + 8 && !target.closest(".topbar") || r.bottom > floor()) target.scrollIntoView({ block: "center", behavior: still() ? "auto" : "smooth" });
      target.addEventListener("click", pressed, { once: true });
      await wait(id, 700);
      await leave(id);
      await climb(id, target, false, true);
      setLine(show.say);
      await wait(id, 14_000);
      await home(id);
    });
    return () => target?.removeEventListener("click", pressed);
  }, [guide]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- When to go out, and when to go home ----
  useEffect(() => {
    touched.current = Date.now();
    lastTrip.current = Date.now() - EVERY_MS + FIRST_MS + 12_000;
    const free = () => !document.hidden && !now.current.chatOpen && !now.current.calm && !isOut.current && !still()
      && !document.querySelector(".modal-back, details[open].more-menu, .more-panel") && !document.activeElement?.matches("input, textarea");
    const first = setTimeout(() => {
      let met = true;
      try { met = Boolean(sessionStorage.getItem(HELLO)); sessionStorage.setItem(HELLO, "1"); } catch { /* storage unavailable */ }
      if (!met && free()) start((id) => say(id, "wave", `Сайн байна уу? Намайг ${MASCOT} гэдэг. Асуух зүйл байвал над дээр дараарай.`, 7_000));
    }, FIRST_MS);
    const clock = setInterval(() => {
      const quiet = Date.now() - touched.current;
      if (free() && quiet > QUIET_MS && quiet < AWAY_MS && Date.now() - lastTrip.current > EVERY_MS) start(wander);
    }, 3_000);

    const touch = () => { touched.current = Date.now(); };
    const typing = (e: Event) => {
      touch();
      if (isOut.current && !guiding.current && (e.target as Element).matches?.("input, textarea")) goHome();
    };
    // He stays on what he stands on while the page scrolls, until it leaves the screen.
    const follow = () => {
      touch();
      const p = perch.current;
      if (!p) return;
      const to = spotOn(p);
      if (!p.el.isConnected || to.y < (p.below ? 0 : ceiling() - H / 2) || to.y > floor() + 10) return void goHome();
      place(to.x, to.y);
      if (p.ringed) mark(p.el);
    };
    const resize = () => { if (isOut.current) goHome(); };
    // Both pairs of eyes look at the mouse.
    let frame = 0;
    const look = (e: PointerEvent) => {
      if (frame || e.pointerType !== "mouse") return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        for (const el of [me.current, dock.current]) {
          if (!el) continue;
          const r = el.getBoundingClientRect();
          const dx = e.clientX - (r.left + r.width / 2);
          const dy = e.clientY - (r.top + r.height / 3);
          const d = Math.hypot(dx, dy) || 1;
          el.style.setProperty("--ex", `${((dx / d) * 5).toFixed(1)}px`);
          el.style.setProperty("--ey", `${((dy / d) * 4).toFixed(1)}px`);
        }
      });
    };
    document.addEventListener("pointerdown", touch);
    document.addEventListener("keydown", touch);
    document.addEventListener("focusin", typing);
    document.addEventListener("scroll", follow, true);
    document.addEventListener("pointermove", look);
    window.addEventListener("resize", resize);
    return () => {
      run.current++;
      clearTimeout(first);
      clearInterval(clock);
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", touch);
      document.removeEventListener("keydown", touch);
      document.removeEventListener("focusin", typing);
      document.removeEventListener("scroll", follow, true);
      document.removeEventListener("pointermove", look);
      window.removeEventListener("resize", resize);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if ((chatOpen || calm) && isOut.current && !guiding.current) goHome(); }, [chatOpen, calm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (guiding.current) return;
    // A listing was just published from the short form.
    if (path === "/dashboard/facebook" && new URLSearchParams(window.location.search).has("new") && !now.current.calm && !still()) {
      start((id) => say(id, "cheer", "Сайн байна! Зар тань бүртгэгдлээ.", 4_500));
    } else if (isOut.current) goHome();
  }, [path]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Picking him up ----
  const grab = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  function down(e: React.PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { x: e.clientX, y: e.clientY, moved: false };
  }
  function drag(e: React.PointerEvent) {
    const g = grab.current;
    if (!g) return;
    if (!g.moved && Math.hypot(e.clientX - g.x, e.clientY - g.y) < 7) return;
    if (!g.moved) {
      g.moved = true;
      run.current++;
      perch.current = null;
      guiding.current = false;
      mark(null);
      setLine("");
      pose("held");
    }
    place(clamp(e.clientX - W / 2, 0, window.innerWidth - W), clamp(e.clientY - 24, 0, floor()));
  }
  function drop() {
    const g = grab.current;
    grab.current = null;
    if (!g) return;
    if (!g.moved) {
      onAsk();
      return void goHome();
    }
    start(async (id) => {
      const { x, y } = at.current;
      const mid = x + W / 2;
      // The nearest thing under his feet, otherwise the floor.
      const under = [...document.querySelectorAll<HTMLElement>(LEDGES)]
        .map((el) => ({ el, r: el.getBoundingClientRect() }))
        .filter(({ r }) => r.width > 0 && r.left < mid && r.right > mid && r.top >= y + H - 30 && r.top - H + 24 < floor())
        .sort((a, b) => a.r.top - b.r.top)[0];
      const to = under ? under.r.top - H + 24 : floor();
      pose("jump");
      await animate(id, 180 + Math.sqrt(Math.max(0, to - y)) * 22, (k) => place(x, y + (to - y) * k * k));
      if (under) {
        perch.current = { el: under.el, dx: x - under.r.left, below: false, sit: true, ringed: false };
        if (!still()) under.el.animate([{ translate: "0 0" }, { translate: "0 6px" }, { translate: "0 0" }], { duration: 320, easing: "ease-out" });
      }
      pose(under ? "sit" : "stand");
      setLine(under ? "Эндээс сайхан харагдаж байна." : "Хөөх, хөгжилтэй байна!");
      await wait(id, under ? 9_000 : 2_500);
      await home(id);
    });
  }

  return (
    <>
      <span className="roam-ring" ref={ring} hidden aria-hidden="true" />
      <div className="roamer" ref={me} hidden={!out} data-pose="stand">
        {line && (
          <div className="roam-say" ref={bubble} role={guiding.current ? "status" : undefined}>
            <p>{line}</p>
            <button type="button" onClick={goHome} aria-label={`${MASCOT} буцаж яв`}><Icon name="close" size={16} /></button>
          </div>
        )}
        {/* The round button in the corner does the same and stays put, so this one is left out of the Tab order. */}
        <button type="button" className="roam-body" tabIndex={-1} aria-hidden="true" onMouseDown={(e) => e.preventDefault()} onPointerDown={down} onPointerMove={drag} onPointerUp={drop} onPointerCancel={() => { grab.current = null; goHome(); }}>
          <RobotBody />
        </button>
      </div>
    </>
  );
}
