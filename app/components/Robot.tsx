// The house robot from the logo. It stands for the chatbot and automatic posting, and speaks as "би".
export function Robot({ size = 96, asleep = false, still = false }: { size?: number; asleep?: boolean; still?: boolean }) {
  return (
    <svg className={asleep || still ? "robot" : "robot awake"} width={size} height={size} viewBox="0 0 104 104" aria-hidden="true">
      <path className="robot-line" d="M52 14V6" strokeWidth="4" strokeLinecap="round" />
      <circle cx="52" cy="5" r="5" fill="#ff7a4d" />
      <path d="M52 12 96 46v6H8v-6z" fill="#ff7a4d" />
      <rect x="16" y="44" width="72" height="50" rx="14" fill="#ffc93c" />
      <rect x="24" y="47" width="56" height="26" rx="13" fill="#fff" />
      {asleep ? (
        <path d="M36 60q6 5 12 0M56 60q6 5 12 0" fill="none" stroke="#10231c" strokeWidth="4" strokeLinecap="round" />
      ) : (
        <g className="look"><g className="robot-eyes"><circle cx="42" cy="59" r="5.5" fill="#10231c" /><circle cx="62" cy="59" r="5.5" fill="#10231c" /></g></g>
      )}
      <path d="M44 82q8 7 16 0" fill="none" stroke="#10231c" strokeWidth="4" strokeLinecap="round" />
      <path d="M16 66c-10 2-12 10-9 16M88 66c10-2 12-10 9-16" fill="none" stroke="#ffc93c" strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}
