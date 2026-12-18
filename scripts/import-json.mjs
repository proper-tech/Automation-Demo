// One-time copy of the old local JSON files (data/*.json and data/uploads/) into the database
// and photo storage. Rows that already exist are skipped, so it is safe to run again.
// Usage: npm run db:import   (run `npm run db:setup` first)
import { readFile } from "fs/promises";
import path from "path";
import postgres from "postgres";

const DATA = path.join(process.cwd(), "data");
const url = process.env.DATABASE_URL?.trim();
if (!url) {
  console.error("DATABASE_URL is not set. Put it in .env.local (see DEPLOY.md).");
  process.exit(1);
}
const local = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
const sql = postgres(url, {
  prepare: false,
  ssl: local ? false : "require",
  max: 1,
  transform: { ...postgres.camel, json: false, undefined: null },
  onnotice: () => {},
});

async function load(name, fallback = []) {
  try {
    return JSON.parse(await readFile(path.join(DATA, name), "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return fallback;
    throw e;
  }
}

async function insert(table, rows, columns) {
  let added = 0;
  for (const row of rows) {
    const value = Object.fromEntries(columns.map((c) => [c, row[c] ?? null]));
    const res = await sql`insert into ${sql(table)} ${sql(value)} on conflict do nothing returning 1`;
    added += res.length;
  }
  console.log(`  ${table}: ${added} added, ${rows.length - added} already there`);
}

const base = process.env.SUPABASE_URL?.trim().replace(/\/$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const bucket = process.env.SUPABASE_BUCKET?.trim() || "listing-photos";
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif" };

try {
  const agents = await load("agents.json");
  const agentIds = new Set(agents.map((a) => a.id));
  console.log("Importing…");
  await insert("agents", agents, ["id", "name", "phone", "email", "agency", "passwordHash", "createdAt"]);

  const listings = (await load("listings.json")).map((l) => ({
    ...l,
    ownerId: agentIds.has(l.ownerId) ? l.ownerId : null,
    features: l.features ?? [],
    images: l.images ?? [],
  }));
  await insert("listings", listings, [
    "id", "ownerId", "title", "dealType", "propertyType", "price", "currency", "district", "address", "areaSqm",
    "rooms", "bathrooms", "floor", "yearBuilt", "description", "features", "images", "agentName", "agentPhone",
    "status", "postedAt", "soldPrice", "commissionPct", "soldAt", "createdAt", "updatedAt",
  ]);

  const clients = (await load("clients.json"))
    .filter((c) => agentIds.has(c.ownerId))
    .map((c) => ({ ...c, notes: sql.json(c.notes ?? []) }));
  await insert("clients", clients, [
    "id", "ownerId", "name", "phone", "need", "propertyType", "budget", "district", "rooms", "stage", "source",
    "nextFollowUp", "notes", "createdAt", "updatedAt",
  ]);

  const viewings = (await load("viewings.json")).filter((v) => agentIds.has(v.ownerId));
  await insert("viewings", viewings, [
    "id", "ownerId", "listingId", "clientId", "at", "status", "note", "feedback", "createdAt",
  ]);

  const usage = (await load("usage.json")).filter((u) => agentIds.has(u.agentId));
  await insert("ai_usage", usage, [
    "id", "agentId", "at", "feature", "model", "inputTokens", "outputTokens", "costUsd", "credits", "cacheHit", "listingId",
  ]);

  // Photos used by a listing that has an owner.
  const photos = listings.flatMap((l) => (l.ownerId ? l.images.map((name) => ({ name, ownerId: l.ownerId })) : []));
  let copied = 0;
  for (const p of photos) {
    if (base && key) {
      let body;
      try {
        body = await readFile(path.join(DATA, "uploads", p.name));
      } catch {
        console.warn(`  ! photo ${p.name} is missing on disk, skipped`);
        continue;
      }
      const res = await fetch(`${base}/storage/v1/object/${bucket}/${p.name}`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${key}`,
          apikey: key,
          "Content-Type": TYPES[p.name.split(".").pop()] ?? "application/octet-stream",
          "x-upsert": "true",
        },
        body,
      });
      if (!res.ok) {
        console.warn(`  ! photo ${p.name} upload failed (${res.status}): ${await res.text()}`);
        continue;
      }
    }
    await sql`insert into photos ${sql(p)} on conflict do nothing`;
    copied++;
  }
  console.log(`  photos: ${copied} of ${photos.length} ${base && key ? "uploaded to Supabase Storage" : "registered (kept in data/uploads)"}`);
  console.log("✓ Done. Sessions were not copied, so everyone logs in once more.");
} finally {
  await sql.end();
}
