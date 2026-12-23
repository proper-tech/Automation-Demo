// Agent accounts and login sessions.
// Passwords are hashed with scrypt; the session cookie holds a random token and we store only its hash.
import crypto from "crypto";
import { promisify } from "util";
import { cookies } from "next/headers";
import { readJson, str, update } from "./store";
import { LIMITS } from "./limits";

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

type Session = { tokenHash: string; agentId: string; expiresAt: string };

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
export const publicAgent = ({ passwordHash: _pw, ...a }: Agent): PublicAgent => a;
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

// The people who run Агент Про (ADMIN_EMAILS). Only they can invite agents and make password-reset links.
export function isAdmin(agent: { email: string }) {
  const admins = (process.env.ADMIN_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  return admins.includes(agent.email);
}

export function checkNewPassword(password: string) {
  if (password.length < LIMITS.passwordMin) throw new AuthError(`Нууц үг дор хаяж ${LIMITS.passwordMin} тэмдэгт байна`);
  if (password.length > LIMITS.passwordMax) throw new AuthError(`Нууц үг ${LIMITS.passwordMax} тэмдэгтээс урт байж болохгүй`);
}

export const isEmail = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= LIMITS.email;

export async function signUp(input: Record<string, unknown>) {
  const email = normEmail(input.email);
  const password = typeof input.password === "string" ? input.password : "";
  const name = str(input.name, LIMITS.agentName);
  if (!name) throw new AuthError("Нэрээ оруулна уу");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new AuthError("Имэйл хаягаа зөв оруулна уу");
  checkNewPassword(password);
  if (email.length > LIMITS.email) throw new AuthError(`Имэйл ${LIMITS.email} тэмдэгтээс урт байж болохгүй`);
  const passwordHash = await hashPassword(password);
  return update<Agent, Agent>("agents.json", (rows) => {
    if (rows.some((a) => a.email === email)) throw new AuthError("Энэ имэйлээр бүртгэл аль хэдийн байна. Нэвтэрнэ үү.");
    const agent: Agent = {
      id: crypto.randomUUID(),
      name,
      phone: str(input.phone, LIMITS.phone),
      email,
      agency: str(input.agency, LIMITS.agency),
      passwordHash,
      createdAt: new Date().toISOString(),
    };
    rows.push(agent);
    return agent;
  });
}

export async function logIn(emailIn: unknown, password: unknown) {
  const email = normEmail(emailIn);
  const agent = (await readJson<Agent[]>("agents.json", [])).find((a) => a.email === email);
  if (!agent || typeof password !== "string" || !(await checkPassword(password, agent.passwordHash))) {
    throw new AuthError("Имэйл эсвэл нууц үг буруу байна");
  }
  return agent;
}

export async function startSession(agentId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await update<Session, void>("sessions.json", (rows) => {
    const now = Date.now();
    const keep = rows.filter((s) => new Date(s.expiresAt).getTime() > now);
    rows.length = 0;
    rows.push(...keep, { tokenHash: sha(token), agentId, expiresAt: expiresAt.toISOString() });
  });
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
    await update<Session, void>("sessions.json", (rows) => {
      const i = rows.findIndex((s) => s.tokenHash === sha(token));
      if (i >= 0) rows.splice(i, 1);
    });
  }
  jar.delete(SESSION_COOKIE);
}

export async function currentAgent(): Promise<Agent | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const s = (await readJson<Session[]>("sessions.json", [])).find((x) => x.tokenHash === sha(token));
  if (!s || new Date(s.expiresAt).getTime() < Date.now()) return null;
  return (await readJson<Agent[]>("agents.json", [])).find((a) => a.id === s.agentId) ?? null;
}

export async function getAgent(id: string) {
  return (await readJson<Agent[]>("agents.json", [])).find((a) => a.id === id) ?? null;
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
  return update<Agent, Agent | null>("agents.json", (rows) => {
    const a = rows.find((x) => x.id === id);
    if (!a) return null;
    if ("name" in input && str(input.name, LIMITS.agentName)) a.name = str(input.name, LIMITS.agentName);
    if ("phone" in input) a.phone = str(input.phone, LIMITS.phone);
    if ("agency" in input) a.agency = str(input.agency, LIMITS.agency);
    if (newHash) a.passwordHash = newHash;
    return a;
  });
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
