import { KPI, type KpiKey } from "@/lib/kpiParts";

type Part = (typeof KPI)[number];

// The building is one picture rendered twice, with every window dark (kpi-tower.webp) and with every window lit
// (kpi-tower-lit.webp). One window is one point, five to a floor, and the lit picture shows only through the points earned.
// The sizes below are where the renderer put things, in pixels of the picture.
const PIC = { w: 851, h: 1700 };
const LEFT = 92, BAY = 147.36, TOP = 139.2, ROW = 69.59, GAP = 18.7;
const PENTHOUSE = { x: 100, y: 40, w: 660, h: 99 };

const FLOORS = KPI.map((k, i) => {
  const before = KPI.slice(0, i).reduce((n, x) => n + x.max / 5, 0);
  return { k, y: TOP + before * ROW + i * GAP, h: (k.max / 5) * ROW };
});
const pct = (n: number) => `${(n / PIC.h) * 100}%`;

export function Tower({ lit, full, part, onPick, children }: {
  lit: (k: KpiKey) => number; full: boolean; part: KpiKey | null; onPick: (k: KpiKey) => void; children: (k: Part) => React.ReactNode;
}) {
  return (
    <div className="tower">
      <svg viewBox={`0 0 ${PIC.w} ${PIC.h}`} aria-hidden="true">
        <clipPath id="tower-lit">
          {/* The penthouse comes on only when every window below it is lit. */}
          {full && <rect x={PENTHOUSE.x} y={PENTHOUSE.y} width={PENTHOUSE.w} height={PENTHOUSE.h} />}
          {FLOORS.flatMap(({ k, y }) => Array.from({ length: lit(k.key) }, (_, i) => (
            <rect key={`${k.key}${i}`} x={LEFT + (i % 5) * BAY} y={y + Math.floor(i / 5) * ROW} width={BAY} height={ROW} />
          )))}
        </clipPath>
        <image href="/kpi-tower.webp" width={PIC.w} height={PIC.h} />
        <image href="/kpi-tower-lit.webp" width={PIC.w} height={PIC.h} clipPath="url(#tower-lit)" />
        {part && FLOORS.map(({ k, y, h }) => k.key !== part && <rect key={k.key} className="tower-dim" x={LEFT} y={y} width={BAY * 5} height={h} />)}
      </svg>
      {FLOORS.map(({ k, y, h }) => (
        <button key={k.key} type="button" className={part && part !== k.key ? "floor dim" : "floor"} aria-pressed={part === k.key} onClick={() => onPick(k.key)} style={{ top: pct(y), height: pct(h) }}>
          <span>{children(k)}</span>
        </button>
      ))}
    </div>
  );
}
