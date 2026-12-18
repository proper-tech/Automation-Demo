// Agent accounts and login sessions.
// Passwords are hashed with scrypt; the session cookie holds a random token and we store only its hash.
import crypto from "crypto";
import { promisify } from "util";
import { cookies } from "next/headers";
import { db } from "./db";
import { isUuid, str } from "./store";

const scrypt = promisify(crypto.scrypt) as (pw: string, salt: string, len: number) => Promise<Buffer>;

export const SESSION_COOKIE = "agent_session";
const SESSION_DAYS = 30;

export type Agent = {
  id: string;
  name: string;
  phone: string;
  email: string;
  agency: string;
  passwordHash: string;
  createdAt: string;
};
export type PublicAgent = Omit<Agent, "passwordHash">;

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const publicAgent = ({ passwordHash: _pw, ...a }: Agent): PublicAgent => a;
const normEmail = (e: unknown) => str(e, 120).toLowerCase();

async function hashPassword(pw: string) {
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

export async function signUp(input: Record<string, unknown>) {
  const email = normEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const name = str(input.name, 100);
  if (!name) throw new AuthError("Нэрээ оруулна уу");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError("Имэйл хаягаа зөв оруулна уу");
  if (password.length < 8) throw new AuthError("Нууц үг дор хаяж 8 тэмдэгт байна");
  const passwordHash = await hashPassword(password);
  const agent: Agent = {
    id: crypto.randomUUID(),
    name,
    phone: str(input.phone, 40),
    email,
    agency: str(input.agency, 100),
    passwordHash,
    createdAt: new Date().toISOString(),
  };
  const [row] = await db()<Agent[]>`
    insert into agents ${db()(agent)}
    on conflict (email) do nothing
    returning *`;
  if (!row) throw new AuthError("Энэ имэйлээр бүртгэл аль хэдийн байна. Нэвтэрнэ үү.");
  return row;
}

export async function countAgents() {
  const [{ n }] = await db()<{ n: number }[]>`select count(*)::int as n from agents`;
  return n;
}

export async function logIn(emailIn: unknown, password: unknown) {
  const email = normEmail(emailIn);
  const [agent] = await db()<Agent[]>`select * from agents where email = ${email}`;
  if (!agent || typeof password !== "string" || !(await checkPassword(password, agent.passwordHash))) {
    throw new AuthError("Имэйл эсвэл нууц үг буруу байна");
  }
  return agent;
}

export async function startSession(agentId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await db()`delete from sessions where expires_at < now()`;
  await db()`insert into sessions ${db()({ tokenHash: sha(token), agentId, expiresAt: expiresAt.toISOString() })}`;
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
  if (token) {
    await db()`delete from sessions where token_hash = ${sha(token)}`;
  }
  jar.delete(SESSION_COOKIE);
}

export async function currentAgent(): Promise<Agent | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const [agent] = await db()<Agent[]>`
    select a.* from sessions s join agents a on a.id = s.agent_id
    where s.token_hash = ${sha(token)} and s.expires_at > now()`;
  return agent ?? null;
}

export async function getAgent(id: string) {
  if (!isUuid(id)) return null;
  const [agent] = await db()<Agent[]>`select * from agents where id = ${id}`;
  return agent ?? null;
}

export async function updateProfile(id: string, input: Record<string, unknown>) {
  const newPassword = typeof input.newPassword === "string" ? input.newPassword : "";
  const newHash = newPassword ? await hashPassword(newPassword) : null;
  if (newPassword && newPassword.length < 8) throw new AuthError("Шинэ нууц үг дор хаяж 8 тэмдэгт байна");
  if (newPassword) {
    const agent = await getAgent(id);
    if (!agent || !(await checkPassword(String(input.currentPassword ?? ""), agent.passwordHash))) {
      throw new AuthError("Одоогийн нууц үг буруу байна");
    }
  }
  const patch: Partial<Agent> = {};
  if ("name" in input && str(input.name, 100)) patch.name = str(input.name, 100);
  if ("phone" in input) patch.phone = str(input.phone, 40);
  if ("agency" in input) patch.agency = str(input.agency, 100);
  if (newHash) patch.passwordHash = newHash;
  if (!Object.keys(patch).length) return getAgent(id);
  const [agent] = await db()<Agent[]>`update agents set ${db()(patch)} where id = ${id} returning *`;
  return agent ?? null;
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
