// One-time links an admin sends to an agent: "invite" creates an account, "reset" sets a new password.
// There is no email service, so the admin copies the link into Messenger or Viber.
// Only a hash of each token is stored, so a leaked database can't be used to open an account.
import crypto from "crypto";
import { AuthError, checkNewPassword, hashPassword, isEmail, normEmail, signUp, type Agent } from "./session";
import { readJson, update } from "./store";

const LINKS = "access-links.json";
const HOURS = { invite: 7 * 24, reset: 24 } as const;

export type LinkKind = keyof typeof HOURS;
// agentId is empty for invites: that account does not exist yet.
type AccessLink = { tokenHash: string; kind: LinkKind; email: string; agentId: string; expiresAt: string };

const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const alive = (l: AccessLink) => new Date(l.expiresAt).getTime() > Date.now();
const EXPIRED = "Холбоосны хугацаа дууссан эсвэл аль хэдийн ашигласан байна. Бидэнтэй холбогдож шинийг аваарай.";

async function createLink(kind: LinkKind, email: string, agentId: string) {
  const token = crypto.randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + HOURS[kind] * 3_600_000).toISOString();
  await update<AccessLink, void>(LINKS, (rows) => {
    // A new link replaces the person's earlier one of the same kind.
    const keep = rows.filter((l) => alive(l) && !(l.kind === kind && l.email === email));
    rows.length = 0;
    rows.push(...keep, { tokenHash: sha(token), kind, email, agentId, expiresAt });
  });
  return { token, email, expiresAt };
}

const agents = () => readJson<Agent[]>("agents.json", []);
export const hasAgents = async () => (await agents()).length > 0;

export async function createInvite(emailIn: unknown) {
  const email = normEmail(emailIn);
  if (!isEmail(email)) throw new AuthError("Имэйл хаягаа зөв оруулна уу");
  if ((await agents()).some((a) => a.email === email)) throw new AuthError("Энэ имэйлтэй агент аль хэдийн бүртгэлтэй байна");
  return createLink("invite", email, "");
}

export async function createReset(agentId: unknown) {
  const agent = (await agents()).find((a) => a.id === agentId);
  if (!agent) throw new AuthError("Агент олдсонгүй");
  return createLink("reset", agent.email, agent.id);
}

export async function pendingInvites() {
  return (await readJson<AccessLink[]>(LINKS, []))
    .filter((l) => l.kind === "invite" && alive(l))
    .map(({ email, expiresAt }) => ({ email, expiresAt }));
}

export async function findLink(kind: LinkKind, token: unknown) {
  if (typeof token !== "string" || !token) return null;
  const hash = sha(token);
  return (await readJson<AccessLink[]>(LINKS, [])).find((l) => l.kind === kind && l.tokenHash === hash && alive(l)) ?? null;
}

// Finds and removes the link in one step, so two requests can't both use it.
async function consumeLink(kind: LinkKind, token: unknown) {
  const hash = sha(typeof token === "string" ? token : "");
  const link = await update<AccessLink, AccessLink | null>(LINKS, (rows) => {
    const i = rows.findIndex((l) => l.kind === kind && l.tokenHash === hash && alive(l));
    return i < 0 ? null : rows.splice(i, 1)[0];
  });
  if (!link) throw new AuthError(EXPIRED);
  return link;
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
  const found = await update<Agent, boolean>("agents.json", (rows) => {
    const agent = rows.find((a) => a.id === agentId);
    if (agent) agent.passwordHash = passwordHash;
    return Boolean(agent);
  });
  if (!found) throw new AuthError(EXPIRED);
  // Whoever was logged in with the old password is logged out.
  await update<{ agentId: string }, void>("sessions.json", (rows) => {
    const keep = rows.filter((s) => s.agentId !== agentId);
    rows.length = 0;
    rows.push(...keep);
  });
}
