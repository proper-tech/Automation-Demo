// Creates the database tables (db/schema.sql) and, when Supabase Storage is configured,
// the public photo bucket. Safe to run again. Usage: npm run db:setup
import { readFile } from "fs/promises";
import postgres from "postgres";

const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("DATABASE_URL is not set. Put it in .env.local (see DEPLOY.md).");
  process.exit(1);
}
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const sql = postgres(url, { prepare: false, ssl: local ? false : "require", max: 1, onnotice: () => {} });

try {
  await sql.unsafe(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
  console.log("✓ Database tables are ready.");
} finally {
  await sql.end();
}

const base = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const bucket = process.env.SUPABASE_BUCKET?.trim() || "listing-photos";
if (base && key) {
  const res = await fetch(`${base}/storage/v1/bucket`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, apikey: key, "Content-Type": "application/json" },
    body: JSON.stringify({
      id: bucket,
      name: bucket,
      public: true,
      file_size_limit: 10 * 1024 * 1024,
      allowed_mime_types: ["image/jpeg", "image/png", "image/webp", "image/gif"],
    }),
  });
  const text = await res.text();
  if (res.ok) console.log(`✓ Created public storage bucket "${bucket}".`);
  else if (/already exists|Duplicate/i.test(text)) console.log(`✓ Storage bucket "${bucket}" already exists.`);
  else {
    console.error(`✗ Could not create storage bucket "${bucket}" (${res.status}): ${text}`);
    process.exitCode = 1;
  }
} else {
  console.log("• SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set: photos will be saved on this computer's disk (data/uploads).");
}
