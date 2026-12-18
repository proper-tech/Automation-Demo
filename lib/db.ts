// PostgreSQL connection (Supabase or any Postgres), server-side only.
// DATABASE_URL: for Supabase use the "Transaction pooler" connection string (port 6543),
// which suits serverless hosting such as Vercel.
import postgres from "postgres";

// Timestamps come back as ISO strings ("2026-01-31T09:00:00.000Z"), the format the app has always used.
const iso = (x: string) => new Date(x.replace(" ", "T").replace(/([+-]\d\d)$/, "$1:00")).toISOString();

function connect() {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL тохируулаагүй байна. DEPLOY.md-г үзнэ үү (DATABASE_URL is not set, see DEPLOY.md).");
  }
  const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return postgres(url, {
    // Supabase's transaction pooler does not keep prepared statements between requests.
    prepare: false,
    ssl: local ? false : "require",
    // A serverless function serves one request at a time; a few connections are plenty.
    max: Number(process.env.DATABASE_POOL_SIZE || 3),
    idle_timeout: 20,
    connection: { TimeZone: "UTC" },
    transform: { ...postgres.camel, json: false, undefined: null },
    types: {
      isoTime: { to: 1184, from: [1184, 1114], serialize: (x: string) => x, parse: iso },
    },
    onnotice: () => undefined,
  });
}

type Sql = ReturnType<typeof connect>;
const g = globalThis as unknown as { __sql?: Sql };

// One pool per server process (kept across hot reloads in development).
export function db(): Sql {
  return (g.__sql ??= connect());
}
