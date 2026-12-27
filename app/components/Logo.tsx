// Агент Про mark: the house robot that stands for the chatbot and automatic posting,
// on a pine tile. Same drawing as app/icon.svg (the favicon).
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="logo-mark">
      <rect width="32" height="32" rx="8" fill="#075c41" />
      <path d="M7 20.5c-2.7.5-3.3 2.9-2.3 4.6M25 20.5c2.7-.5 3.3-2.9 2.3-4.6" fill="none" stroke="#ffc93c" strokeWidth="2" strokeLinecap="round" />
      <path d="M16 6.5 27.5 14.6v1.6h-23v-1.6z" fill="#ff7a4d" stroke="#ff7a4d" strokeWidth="1" strokeLinejoin="round" />
      <circle cx="16" cy="4.6" r="1.9" fill="#ff7a4d" />
      <rect x="6.5" y="14.5" width="19" height="13.5" rx="4" fill="#ffc93c" />
      <rect x="8.3" y="15.8" width="15.4" height="7.4" rx="3.7" fill="#fff" />
      <circle cx="12.9" cy="19.5" r="1.9" fill="#10231c" />
      <circle cx="19.1" cy="19.5" r="1.9" fill="#10231c" />
      <path d="M13.6 25.1q2.4 1.7 4.8 0" fill="none" stroke="#10231c" strokeWidth="1.3" strokeLinecap="round" />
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
