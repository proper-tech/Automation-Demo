// Агент Про mark: a gable roof drawn as the letter "А" (the first letter of "Агент"),
// with a door under the crossbar. Same drawing as app/icon.svg (the favicon).
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo-mark">
      <rect width="32" height="32" rx="8" fill="var(--brass, #b48a45)" />
      <path d="M7.5 24.5 16 7.5l8.5 17" fill="none" stroke="#142420" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M11.2 17.2h9.6" stroke="#142420" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M14.4 24.5v-3.6h3.2v3.6" fill="none" stroke="#142420" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

export function Logo({ sub }: { sub?: string }) {
  return (
    <span className="logo">
      <LogoMark />
      <span className="logo-text">
        <strong>
          Агент<span className="logo-pro">Про</span>
        </strong>
        {sub && <span>{sub}</span>}
      </span>
    </span>
  );
}
