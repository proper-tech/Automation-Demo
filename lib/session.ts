// Agent accounts and login sessions.
// Passwords are hashed with scrypt; the session cookie holds a random token and we store only its hash.
import crypto from "crypto";
import { promisify } from "util";
import { cookies } from "next/headers";
import { insert, patch, query, toObject, tx } from "./db";
import { str } from "./input";
import { LIMITS } from "./limits";

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: string, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "agent_session";
const SESSION_DAYS = 30;

// "admin" runs the service (invites, roles, system setup); "agent" does the daily work;
// "broker" is an agent who also sees the results of their branch (lib/branches.ts).
export const ROLES = ["admin", "broker", "agent"] as const;
export type Role = (typeof ROLES)[number];

export type Agent = {
  id: string;
  name: string;
  phone: string;
  email: string;
  agency: string;
  passwordHash: string;
  createdAt: string;
  role: Role;
  branchId: string | null;
};
export type PublicAgent = Omit<Agent, "passwordHash" | "role"> & { role: Role };

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const publicAgent = ({ passwordHash: _pw, ...a }: Agent): PublicAgent => ({ ...a, role: roleOf(a) });
export const normEmail = (e: unknown) => str(e, 120).toLowerCase();

export async function hashPassword(pw: string) {
  const salt = crypto.randomBytes(16).toString("hex");
  return `scrypt:${salt}:${(await scrypt(pw, salt, 64)).toString("hex")}`;
}

async function checkPassword(pw: string, stored: string) {
  const [, salt, hex] = stored.split(":");
  if (!salt || !hex) return false;
  const got = await scrypt(pw, salt, 64);
  const want = Buffer.from(hex, "hex");
  return want.length === got.length && crypto.timingSafeEqual(got, want);
}

export class AuthError extends Error {}

// Emails in ADMIN_EMAILS are always admins, whatever is stored. That is how the first admin of an existing
// database gets in, and it can't be undone from the app by mistake.
export function isFixedAdmin(agent: { email: string }) {
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return admins.includes(agent.email);
}

export const roleOf = (agent: { email: string; role: Role }): Role =>
  isFixedAdmin(agent) ? "admin" : agent.role;
export const isAdmin = (agent: { email: string; role: Role }) => roleOf(agent) === "admin";

// The branch whose results this person may see: brokers, and admins who put themselves in a branch.
export const managedBranch = (agent: { email: string; role: Role; branchId: string | null }) =>
  roleOf(agent) === "agent" ? null : agent.branchId;

// Changes an account's role, branch or both. The accounts are locked while the rules are checked, so two admins
// changing each other at the same moment can't leave the service without one.
export function setAccess(actorId: string, id: string, change: { role?: Role; branchId?: string | null }) {
  return tx(async (q) => {
    const rows = (await q(`SELECT * FROM agents WHERE id IN ($1, $2) ORDER BY id FOR UPDATE`, [actorId, id])).map((r) => toObject<Agent>(r));
    const actor = rows.find((a) => a.id === actorId);
    if (!actor || !isAdmin(actor)) throw new AuthError("Та админ биш байна");
    const target = rows.find((a) => a.id === id);
    if (!target) throw new AuthError("Агент олдсонгүй");
    if (change.role !== undefined) {
      if (id === actorId) throw new AuthError("Өөрийн эрхийг өөрчлөх боломжгүй. Өөр админаас хүснэ үү.");
      if (change.role !== "admin" && isFixedAdmin(target)) throw new AuthError("Энэ хүний админ эрх серверийн ADMIN_EMAILS тохиргоонд бичигдсэн тул эндээс хасах боломжгүй");
    }
    if (change.branchId && (await q(`SELECT 1 FROM branches WHERE id = $1 FOR SHARE`, [change.branchId])).length === 0) {
      throw new AuthError("Салбар олдсонгүй");
    }
    const next = { ...target, ...change };
    if (roleOf(next) === "broker" && !next.branchId) {
      throw new AuthError(change.role ? "Эхлээд салбарыг нь сонгоно уу. Брокер зөвхөн өөрийн салбарыг харна." : "Брокер заавал салбартай байна. Эхлээд эрхийг нь өөрчилнө үү.");
    }
    return toObject<Agent>((await patch(q, "agents", { id }, change))!);
  });
}

// Every account with its number of active listings, oldest first (for admins).
export async function listAgents() {
  const rows = await query(
    `SELECT a.*, (SELECT count(*)::int FROM listings l WHERE l.owner_id = a.id AND l.status <> 'sold' AND l.id NOT LIKE 'demo-%') AS listings
     FROM agents a ORDER BY a.created_at, a.id`,
  );
  return rows.map((r) => toObject<Agent & { listings: number }>(r));
}

export function checkNewPassword(password: string) {
  if (password.length < LIMITS.passwordMin) throw new AuthError(`Нууц үг дор хаяж ${LIMITS.passwordMin} тэмдэгт байна`);
  if (password.length > LIMITS.passwordMax) throw new AuthError(`Нууц үг ${LIMITS.passwordMax} тэмдэгтээс урт байж болохгүй`);
}

export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= LIMITS.email;

// role comes from our own code, never from the form that was sent in.
export async function signUp(input: Record<string, unknown>, role: Role = "agent") {
  const email = normEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const name = str(input.name, LIMITS.agentName);
  if (!name) throw new AuthError("Нэрээ оруулна уу");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError("Имэйл хаягаа зөв оруулна уу");
  checkNewPassword(password);
  if (email.length > LIMITS.email) throw new AuthError(`Имэйл ${LIMITS.email} тэмдэгтээс урт байж болохгүй`);
  const passwordHash = await hashPassword(password);
  const row = await insert(query, "agents", {
    id: crypto.randomUUID(),
    name,
    phone: str(input.phone, LIMITS.phone),
    email,
    agency: str(input.agency, LIMITS.agency),
    passwordHash,
    createdAt: new Date().toISOString(),
    role,
  }, "ON CONFLICT (email) DO NOTHING");
  if (!row) throw new AuthError("Энэ имэйлээр бүртгэл аль хэдийн байна. Нэвтэрнэ үү.");
  return toObject<Agent>(row);
}

export async function logIn(emailIn: unknown, password: unknown) {
  const email = normEmail(emailIn);
  const agent = await getAgentByEmail(email);
  if (!agent || typeof password !== "string" || !(await checkPassword(password, agent.passwordHash))) {
    throw new AuthError("Имэйл эсвэл нууц үг буруу байна");
  }
  return agent;
}

export async function startSession(agentId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await query(`DELETE FROM sessions WHERE expires_at < now()`);
  await insert(query, "sessions", { tokenHash: sha(token), agentId, expiresAt: expiresAt.toISOString() });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && !process.env.ALLOW_HTTP_COOKIES,
    path: "/",
    expires: expiresAt,
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await query(`DELETE FROM sessions WHERE token_hash = $1`, [sha(token)]);
  jar.delete(SESSION_COOKIE);
}

export async function currentAgent(): Promise<Agent | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const rows = await query(
    `SELECT a.* FROM sessions s JOIN agents a ON a.id = s.agent_id WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [sha(token)],
  );
  return rows[0] ? toObject<Agent>(rows[0]) : null;
}

export async function getAgent(id: string) {
  const rows = await query(`SELECT * FROM agents WHERE id = $1`, [id]);
  return rows[0] ? toObject<Agent>(rows[0]) : null;
}

export async function getAgentByEmail(email: string) {
  const rows = await query(`SELECT * FROM agents WHERE email = $1`, [email]);
  return rows[0] ? toObject<Agent>(rows[0]) : null;
}

export async function passwordMatches(id: string, password: unknown) {
  const agent = await getAgent(id);
  return Boolean(agent && typeof password === "string" && (await checkPassword(password, agent.passwordHash)));
}

export async function updateProfile(id: string, input: Record<string, unknown>) {
  const newPassword = typeof input.newPassword === "string" ? input.newPassword : "";
  const newHash = newPassword ? await hashPassword(newPassword) : null;
  if (newPassword && newPassword.length < LIMITS.passwordMin) throw new AuthError(`Шинэ нууц үг дор хаяж ${LIMITS.passwordMin} тэмдэгт байна`);
  if (newPassword.length > LIMITS.passwordMax) throw new AuthError(`Шинэ нууц үг ${LIMITS.passwordMax} тэмдэгтээс урт байж болохгүй`);
  if (newPassword) {
    const agent = await getAgent(id);
    if (!agent || !(await checkPassword(String(input.currentPassword ?? ""), agent.passwordHash))) {
      throw new AuthError("Одоогийн нууц үг буруу байна");
    }
  }
  const changes: Partial<Agent> = {};
  if ("name" in input && str(input.name, LIMITS.agentName)) changes.name = str(input.name, LIMITS.agentName);
  if ("phone" in input) changes.phone = str(input.phone, LIMITS.phone);
  if ("agency" in input) changes.agency = str(input.agency, LIMITS.agency);
  if (newHash) changes.passwordHash = newHash;
  const row = await patch(query, "agents", { id }, changes);
  return row && toObject<Agent>(row);
}

// ---- Who is calling an API route? ----------------------------------------------

export type Caller = { agent: Agent; automation: false } | { agent: null; automation: true };

// An agent's browser session, or the Facebook automation using AUTOMATION_API_KEY
// ("Authorization: Bearer <key>"), which may read every agent's listings.
export async function caller(req: Request): Promise<Caller | null> {
  const key = process.env.AUTOMATION_API_KEY?.trim();
  const auth = req.headers.get("authorization") ?? "";
  if (key && auth.startsWith("Bearer ")) {
    const given = Buffer.from(auth.slice(7).trim());
    const want = Buffer.from(key);
    if (given.length === want.length && crypto.timingSafeEqual(given, want)) return { agent: null, automation: true };
  }
  const agent = await currentAgent();
  return agent ? { agent, automation: false } : null;
}

export const unauthorized = () => Response.json({ error: "Нэвтэрнэ үү" }, { status: 401 });

export async function requireAgent(): Promise<Agent | Response> {
  return (await currentAgent()) ?? unauthorized();
}

export async function requireAdmin(): Promise<Agent | Response> {
  const agent = await requireAgent();
  if (agent instanceof Response || isAdmin(agent)) return agent;
  return Response.json({ error: "Энэ үйлдэл зөвхөн админд нээлттэй" }, { status: 403 });
}
