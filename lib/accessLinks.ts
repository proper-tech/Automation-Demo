// One-time links an admin sends to an agent: "invite" creates an account, "reset" sets a new password.
// There is no email service, so the admin copies the link into Messenger or Viber.
// Only a hash of each token is stored, so a leaked database can't be used to open an account.
import crypto from "crypto";
import { insert, query, toObject, tx } from "./db";
import { AuthError, checkNewPassword, getAgent, getAgentByEmail, hashPassword, isEmail, normEmail, signUp } from "./session";

const HOURS = { invite: 7 * 24, reset: 24 } as const;

export type LinkKind = keyof typeof HOURS;
// agentId is null for invites: that account does not exist yet.
type AccessLink = { tokenHash: string; kind: LinkKind; email: string; agentId: string | null; expiresAt: string };

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const EXPIRED = "Холбоосны хугацаа дууссан эсвэл аль хэдийн ашигласан байна. Бидэнтэй холбогдож шинийг аваарай.";

async function createLink(kind: LinkKind, email: string, agentId: string | null) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + HOURS[kind] * 3_600_000).toISOString();
  await tx(async (q) => {
    // A new link replaces the person's earlier one of the same kind.
    await q(`DELETE FROM access_links WHERE expires_at < now() OR (kind = $1 AND email = $2)`, [kind, email]);
    await insert(q, "access_links", { tokenHash: sha(token), kind, email, agentId, expiresAt });
  });
  return { token, email, expiresAt };
}

export const hasAgents = async () => (await query(`SELECT 1 FROM agents LIMIT 1`)).length > 0;

export async function createInvite(emailIn: unknown) {
  const email = normEmail(emailIn);
  if (!isEmail(email)) throw new AuthError("Имэйл хаягаа зөв оруулна уу");
  if (await getAgentByEmail(email)) throw new AuthError("Энэ имэйлтэй агент аль хэдийн бүртгэлтэй байна");
  return createLink("invite", email, null);
}

export async function createReset(agentId: unknown) {
  const agent = await getAgent(String(agentId ?? ""));
  if (!agent) throw new AuthError("Агент олдсонгүй");
  return createLink("reset", agent.email, agent.id);
}

export async function pendingInvites() {
  const rows = await query(`SELECT email, expires_at FROM access_links WHERE kind = 'invite' AND expires_at > now() ORDER BY expires_at`);
  return rows.map((r) => toObject<Pick<AccessLink, "email" | "expiresAt">>(r));
}

export async function findLink(kind: LinkKind, token: unknown) {
  if (typeof token !== "string" || !token) return null;
  const rows = await query(`SELECT * FROM access_links WHERE token_hash = $1 AND kind = $2 AND expires_at > now()`, [sha(token), kind]);
  return rows[0] ? toObject<AccessLink>(rows[0]) : null;
}

// Finds and removes the link in one step, so two requests can't both use it.
async function consumeLink(kind: LinkKind, token: unknown) {
  const hash = sha(typeof token === "string" ? token : "");
  const rows = await query(
    `DELETE FROM access_links WHERE token_hash = $1 AND kind = $2 AND expires_at > now() RETURNING *`, [hash, kind]);
  if (!rows[0]) throw new AuthError(EXPIRED);
  return toObject<AccessLink>(rows[0]);
}

export async function signUpWithInvite(input: Record<string, unknown>) {
  const link = await findLink("invite", input.token);
  if (!link) throw new AuthError(EXPIRED);
  // The invite decides the email, whatever the request says. signUp refuses a second account with the
  // same email, so the link is only used up after the account exists: a typo doesn't waste it.
  const agent = await signUp({ ...input, email: link.email });
  await consumeLink("invite", input.token).catch(() => undefined);
  return agent;
}

export async function resetPassword(token: unknown, passwordIn: unknown) {
  const password = typeof passwordIn === "string" ? passwordIn : "";
  checkNewPassword(password);
  const passwordHash = await hashPassword(password);
  const { agentId } = await consumeLink("reset", token);
  await tx(async (q) => {
    const found = await q(`UPDATE agents SET password_hash = $2 WHERE id = $1 RETURNING id`, [agentId, passwordHash]);
    if (found.length === 0) throw new AuthError(EXPIRED);
    // Whoever was logged in with the old password is logged out.
    await q(`DELETE FROM sessions WHERE agent_id = $1`, [agentId]);
  });
}
