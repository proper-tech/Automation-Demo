// The house robot from head to toe, for walking around the app (app/dashboard/Roamer.tsx).
// The parent's data-pose moves the arms and legs, and --ex/--ey the eyes (dashboard.css).
export function RobotBody() {
  return (
    <svg className="body-svg" viewBox="0 0 104 152" aria-hidden="true">
      <g className="leg leg-l"><path d="M42 118v20" stroke="#ffc93c" strokeWidth="9" strokeLinecap="round" /><path d="M34 145q0-8 9-8h4v10H34z" fill="#ff7a4d" /></g>
      <g className="leg leg-r"><path d="M62 118v20" stroke="#ffc93c" strokeWidth="9" strokeLinecap="round" /><path d="M54 145q0-8 9-8h4v10H54z" fill="#ff7a4d" /></g>
      <g className="arm arm-l"><path d="M32 100q-13 4-14 18" fill="none" stroke="#ffc93c" strokeWidth="8" strokeLinecap="round" /><circle cx="18" cy="119" r="5.5" fill="#ff7a4d" /></g>
      <g className="trunk">
        <rect x="30" y="88" width="44" height="37" rx="13" fill="#0d7a56" />
        <rect x="43" y="99" width="18" height="17" rx="3" fill="#ffe39a" />
        <path d="M52 99v17M43 107.5h18" stroke="#0d7a56" strokeWidth="2.5" />
      </g>
      <g className="arm arm-r"><path d="M72 100q13 4 14 18" fill="none" stroke="#ffc93c" strokeWidth="8" strokeLinecap="round" /><circle cx="86" cy="119" r="5.5" fill="#ff7a4d" /></g>
      <g className="head">
        <path d="M52 14V6" stroke="#ffc93c" strokeWidth="4" strokeLinecap="round" />
        <circle cx="52" cy="5" r="5" fill="#ff7a4d" />
        <path d="M52 12 96 46v6H8v-6z" fill="#ff7a4d" />
        <rect x="16" y="44" width="72" height="50" rx="14" fill="#ffc93c" />
        <rect x="24" y="47" width="56" height="26" rx="13" fill="#fff" />
        <g className="look"><g className="robot-eyes"><circle cx="42" cy="60" r="5.5" fill="#10231c" /><circle cx="62" cy="60" r="5.5" fill="#10231c" /></g></g>
        <path className="smile" d="M44 82q8 7 16 0" fill="none" stroke="#10231c" strokeWidth="4" strokeLinecap="round" />
      </g>
    </svg>
  );
}
