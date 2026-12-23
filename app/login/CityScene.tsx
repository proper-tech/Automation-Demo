// Ulaanbaatar on a clear day: the Bogd Khan hills, panel apartment blocks and a ger.
// The important parts sit in the bottom third, because phones only show that strip.
type Block = { x: number; y: number; w: number; h: number; wall: string; trim: string; cols: number; rows: number };

const BLOCKS: Block[] = [
  { x: 30, y: 470, w: 150, h: 330, wall: "#ffffff", trim: "#ffc93c", cols: 3, rows: 7 },
  { x: 200, y: 560, w: 200, h: 240, wall: "#ffe3a3", trim: "#ffffff", cols: 5, rows: 5 },
  { x: 430, y: 400, w: 130, h: 400, wall: "#ffffff", trim: "#12a374", cols: 3, rows: 9 },
  { x: 580, y: 530, w: 190, h: 270, wall: "#ffd0b8", trim: "#ffffff", cols: 4, rows: 6 },
];

function Building({ x, y, w, h, wall, trim, cols, rows }: Block) {
  const cw = w / cols;
  const rh = (h - 30) / rows;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={wall} />
      <rect x={x - 5} y={y - 10} width={w + 10} height={14} rx={3} fill={trim} stroke="#14231c" strokeOpacity=".08" />
      {Array.from({ length: rows * cols }, (_, i) => {
        const c = i % cols;
        const r = Math.floor(i / cols);
        return (
          <rect key={i} x={x + c * cw + cw * 0.24} y={y + 22 + r * rh} width={cw * 0.52} height={rh * 0.56} rx={2} fill={(r * 3 + c * 5) % 7 === 0 ? "#ffc93c" : "#8fd0f2"} />
        );
      })}
    </g>
  );
}

export function CityScene() {
  return (
    <svg viewBox="0 0 800 1000" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <rect width="800" height="1000" fill="#c9ebff" />
      <circle cx="610" cy="210" r="78" fill="#ffc93c" />
      <g fill="#fff">
        <path d="M90 250h190a34 34 0 0 0 0-68h-8a58 58 0 0 0-110-14 42 42 0 0 0-72 82z" />
        <path d="M470 345h150a26 26 0 0 0 0-52h-6a44 44 0 0 0-84-10 32 32 0 0 0-60 62z" />
      </g>
      <path d="M0 560 130 450l90 60 150-130 140 120 110-70 180 120v300H0z" fill="#9adcb8" />
      <path d="M0 660q200-90 420-30t380-30v250H0z" fill="#5fc494" />
      {BLOCKS.map((b) => <Building key={b.x} {...b} />)}
      <path d="M0 800q400-46 800 0v200H0z" fill="#2fae7a" />
      <path d="M560 1000q10-90 70-150h40q-20 70-10 150z" fill="#ffe3a3" />
      {/* Ger */}
      <g>
        <path d="M150 850 300 768h30l150 82z" fill="#fff" />
        <path d="M150 850 300 768h30l150 82z" fill="none" stroke="#14231c" strokeOpacity=".12" strokeWidth="2" />
        <path d="M296 770q19-20 38 0z" fill="#0a7a55" />
        <rect x="165" y="850" width="300" height="92" fill="#fff" />
        <rect x="165" y="850" width="300" height="12" fill="#ffc93c" />
        <rect x="165" y="904" width="300" height="8" fill="#ffc93c" />
        <rect x="286" y="862" width="58" height="80" rx="3" fill="#e4572e" />
        <rect x="295" y="871" width="40" height="62" rx="2" fill="none" stroke="#ffc93c" strokeWidth="3" />
        <path d="M165 850h300l15 0-15 6H165l-15-6z" fill="#e6f2ec" />
      </g>
      {/* Trees */}
      {[[70, 900], [545, 880], [735, 910]].map(([x, y]) => (
        <g key={x}>
          <rect x={x - 5} y={y} width="10" height="44" fill="#9a6b3f" />
          <path d={`M${x} ${y - 90} ${x + 38} ${y + 10}h-76z`} fill="#0a7a55" />
        </g>
      ))}
    </svg>
  );
}
