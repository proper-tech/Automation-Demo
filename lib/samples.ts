// Sample listings, clients and viewings an agent can load to try the app, and remove again with one tap.
// Every sample row's id starts with "demo-". That keeps samples apart from real records: the Facebook automation,
// the chatbot, the public pages and the broker's numbers leave them out, and removing them touches nothing else.
import crypto from "crypto";
import path from "path";
import sharp from "sharp";
import { insert, query, type Query, type Row, tx } from "./db";
import { deleteUploads } from "./uploads";

export const SAMPLE_PREFIX = "demo-";
export const isSample = (id: string) => id.startsWith(SAMPLE_PREFIX);

const DAY = 86_400_000;
const PHOTO = path.join(process.cwd(), "public", "login-penthouse-wide.jpg");
// Parts of the one photo the app ships with: left, top and width, as shares of the picture.
const CROPS = [[0, 0.1, 0.5], [0.25, 0.25, 0.5], [0.5, 0.1, 0.5], [0.45, 0.35, 0.4], [0.05, 0.4, 0.42], [0.6, 0.3, 0.4], [0.15, 0, 0.6]];

async function photos(): Promise<Buffer[]> {
  const { width = 0, height = 0 } = await sharp(PHOTO).metadata();
  return Promise.all(CROPS.map(([x, y, w]) => {
    const cw = Math.round(width * w);
    const ch = Math.min(height, Math.round(cw * 0.7));
    return sharp(PHOTO)
      .extract({ left: Math.min(Math.round(width * x), width - cw), top: Math.min(Math.round(height * y), height - ch), width: cw, height: ch })
      .resize(1000).jpeg({ quality: 76 }).toBuffer();
  }));
}

type Home = { district: string; address: string; rooms: number; area: number; price: number; floor: string; rent?: boolean; status: "draft" | "posted" | "sold"; age: number; soldAgo?: number };
const HOMES: Home[] = [
  { district: "Хан-Уул", address: "Зайсан", rooms: 3, area: 92, price: 420e6, floor: "7/16", status: "posted", age: 6 },
  { district: "Сүхбаатар", address: "1-р хороо, төв талбайн ойролцоо", rooms: 2, area: 61, price: 318e6, floor: "4/9", status: "posted", age: 12 },
  { district: "Баянзүрх", address: "13-р хороолол", rooms: 2, area: 54, price: 1.9e6, floor: "5/12", rent: true, status: "posted", age: 3 },
  { district: "Баянгол", address: "10-р хороолол", rooms: 1, area: 36, price: 158e6, floor: "3/9", status: "draft", age: 0 },
  { district: "Хан-Уул", address: "Яармаг", rooms: 4, area: 128, price: 465e6, floor: "11/16", status: "sold", age: 40, soldAgo: 2 },
  { district: "Баянзүрх", address: "Нарантуул орчим", rooms: 3, area: 78, price: 245e6, floor: "6/12", status: "sold", age: 75, soldAgo: 35 },
  { district: "Чингэлтэй", address: "5-р хороо", rooms: 2, area: 58, price: 262e6, floor: "2/9", status: "sold", age: 110, soldAgo: 66 },
];
// The numbers can't be called on purpose: no Mongolian phone number starts with 0.
const PEOPLE = [
  { name: "Номин", phone: "00000001", need: "buy", stage: "viewing", district: "Хан-Уул", rooms: 3, budget: 450e6, source: "Facebook", age: 5, call: -1, note: "Зайсан орчим 3 өрөө хайж байна. 7-оос доош давхар бол сайн." },
  { name: "Тэмүүлэн", phone: "00000002", need: "buy", stage: "contacted", district: "Сүхбаатар", rooms: 2, budget: 330e6, source: "Чатбот", age: 3, call: 0, note: "Зээлээр авна. Урьдчилгаа бэлэн." },
  { name: "Сараа", phone: "00000003", need: "rent", stage: "new", district: "Баянзүрх", rooms: 2, budget: 2e6, source: "Чатбот", age: 1, call: 1, note: "Ирэх сараас түрээслэнэ." },
  { name: "Болд", phone: "00000004", need: "buy", stage: "new", district: "Баянгол", rooms: 1, budget: 170e6, source: "Утсаар", age: 0, call: 2, note: "Анхны байраа авах гэж байгаа." },
  { name: "Оюунаа", phone: "00000005", need: "buy", stage: "won", district: "Хан-Уул", rooms: 4, budget: 480e6, source: "Танил", age: 38, call: null, note: "Гэрээ хийсэн." },
  { name: "Ганаа", phone: "00000006", need: "buy", stage: "lost", district: "Чингэлтэй", rooms: 2, budget: 200e6, source: "Зарын сайт", age: 45, call: null, note: "Өөр газраас авсан." },
] as const;
const GROUPS = ["Жишээ групп: Орон сууц зарна", "Жишээ групп: УБ үл хөдлөх"];

const LIKE = `${SAMPLE_PREFIX}%`;

export async function hasSamples(ownerId: string) {
  const rows = await query(
    `SELECT 1 FROM listings WHERE owner_id = $1 AND id LIKE $2 UNION ALL SELECT 1 FROM clients WHERE owner_id = $1 AND id LIKE $2
     UNION ALL SELECT 1 FROM groups WHERE owner_id = $1 AND id LIKE $2 LIMIT 1`,
    [ownerId, LIKE],
  );
  return rows.length > 0;
}

export async function addSamples(agent: { id: string; name: string; phone: string }) {
  const pics = await photos();
  await tx(async (q) => {
    // Two taps at once must not load everything twice.
    await q(`SELECT 1 FROM agents WHERE id = $1 FOR UPDATE`, [agent.id]);
    if ((await q(`SELECT 1 FROM listings WHERE owner_id = $1 AND id LIKE $2 LIMIT 1`, [agent.id, LIKE])).length) return;
    await remove(q, agent.id); // leftovers, when the agent deleted the sample listings one by one
    const id = () => SAMPLE_PREFIX + crypto.randomUUID();
    const now = Date.now();
    const ago = (days: number, hours = 0) => new Date(now - days * DAY - hours * 3_600_000).toISOString();
    // A whole hour, so a sample viewing reads like one an agent would plan.
    const ahead = (hours: number) => new Date(Math.ceil(now / 3_600_000) * 3_600_000 + hours * 3_600_000).toISOString();

    const listingIds: string[] = [];
    for (const [i, h] of HOMES.entries()) {
      const images: string[] = [];
      for (let n = 0; n < 3; n++) {
        const name = `${crypto.randomUUID()}.jpg`;
        await q(`INSERT INTO uploads (name, content_type, data) VALUES ($1, 'image/jpeg', $2)`, [name, pics[(i + n * 2) % pics.length]]);
        images.push(name);
      }
      const row: Row = {
        id: id(), ownerId: agent.id, title: `${h.district}, ${h.rooms} өрөө байр (жишээ)`, dealType: h.rent ? "rent" : "sale", propertyType: "apartment",
        status: h.status, price: h.price, currency: "MNT", district: h.district, address: h.address, areaSqm: h.area, rooms: h.rooms, bathrooms: h.rooms > 2 ? 2 : 1,
        floor: h.floor, yearBuilt: 2021,
        description: "Энэ бол апп-ыг туршихад зориулсан жишээ зар. Наранд харсан, дулаан, гэрэлтэй байр. Сургууль, цэцэрлэг, дэлгүүр ойрхон, граждтай.",
        features: ["Тагттай", "Лифттэй", "Зогсоолтой"], images, agentName: agent.name, agentPhone: agent.phone,
        createdAt: ago(h.age, 2), updatedAt: ago(h.soldAgo ?? h.age, 1),
        postedAt: h.status === "draft" ? null : ago(h.age, 1),
        ...(h.status === "sold" ? { soldPrice: h.price, commissionPct: 3, soldAt: ago(h.soldAgo!, 1) } : {}),
      };
      await insert(q, "listings", row);
      listingIds.push(row.id);
    }

    const clientIds: string[] = [];
    for (const p of PEOPLE) {
      const row: Row = {
        id: id(), ownerId: agent.id, name: `${p.name} (жишээ)`, phone: p.phone, need: p.need, stage: p.stage, propertyType: "apartment", budget: p.budget,
        district: p.district, rooms: p.rooms, source: p.source, createdAt: ago(p.age, 3), updatedAt: ago(p.age, 3),
        nextFollowUp: p.call === null ? null : p.call < 0 ? ago(-p.call) : p.call === 0 ? ahead(0) : ahead(24 * p.call),
      };
      await insert(q, "clients", row);
      await q(`INSERT INTO client_notes (client_id, at, text) VALUES ($1, $2, $3)`, [row.id, row.createdAt, p.note]);
      clientIds.push(row.id);
    }

    const viewing = (listing: number, client: number, at: string, status: string, feedback = "") =>
      insert(q, "viewings", { id: id(), ownerId: agent.id, listingId: listingIds[listing], clientId: clientIds[client], at, status, note: "", feedback, createdAt: ago(4) });
    await viewing(0, 0, ahead(1), "scheduled");
    await viewing(1, 1, ahead(25), "scheduled");
    await viewing(0, 1, ago(2), "done", "Зохион байгуулалт таалагдсан, үнийг бодож үзнэ.");
    await viewing(4, 4, ago(8), "done", "Маш их таалагдсан.");
    await viewing(5, 5, ago(37), "done");
    await viewing(6, 5, ago(68), "done");

    for (const [i, name] of GROUPS.entries()) {
      const groupId = id();
      await insert(q, "groups", { id: groupId, ownerId: agent.id, name, url: `https://www.facebook.com/groups/agentpro-jishee-${i + 1}`, createdAt: ago(30) });
      for (const [listing, days] of [[1, 9], [4, 20], [5, 40], [6, 70]]) {
        await insert(q, "shares", { id: id(), agentId: agent.id, listingId: listingIds[listing], groupId, groupName: name, postUrl: "", sharedAt: ago(days, i) });
      }
    }
  });
}

// The samples, and what the agent planned or shared with a sample listing. Returns the photos to delete.
async function remove(q: Query, ownerId: string): Promise<string[]> {
  const args = [ownerId, LIKE];
  await q(`DELETE FROM viewings WHERE owner_id = $1 AND (id LIKE $2 OR listing_id LIKE $2)`, args);
  await q(`DELETE FROM shares WHERE agent_id = $1 AND (id LIKE $2 OR listing_id LIKE $2)`, args);
  await q(`DELETE FROM groups WHERE owner_id = $1 AND id LIKE $2`, args);
  await q(`DELETE FROM clients WHERE owner_id = $1 AND id LIKE $2`, args);
  const rows = await q(`DELETE FROM listings WHERE owner_id = $1 AND id LIKE $2 RETURNING images`, args);
  return rows.flatMap((r) => r.images as string[]);
}

export async function removeSamples(ownerId: string) {
  await deleteUploads(await tx((q) => remove(q, ownerId)));
}
