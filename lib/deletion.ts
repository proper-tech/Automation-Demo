// Data deletion: Meta's deletion callback and an agent deleting their own account.
import crypto from "crypto";
import { readJson, update } from "./store";
import { deleteListingsOf } from "./listings";
import { deleteCrmOf } from "./crm";
import { deleteUsageOf } from "./usage";

export type DeletionRequest = {
  code: string;
  // sha256 of the app-scoped Facebook user ID; we never keep the raw ID.
  fbUserHash: string;
  requestedAt: string;
  status: "completed";
  completedAt: string;
  // What was found and removed, shown on the status page.
  summary: string;
};

const FILE = "fb-deletion-requests.json";

// Facebook data is never stored on our server: the user token lives only in the agent's
// browser and Page tokens are used per request and dropped. So a deletion request from
// Meta has nothing to erase server-side. We record the request so its status page works,
// and the status explains how the browser copy is cleared.
export function recordFacebookDeletion(fbUserId: string) {
  const now = new Date().toISOString();
  const row: DeletionRequest = {
    code: crypto.randomBytes(9).toString("base64url"),
    fbUserHash: crypto.createHash("sha256").update(fbUserId).digest("hex"),
    requestedAt: now,
    status: "completed",
    completedAt: now,
    summary: "no_server_data",
  };
  return update<DeletionRequest, DeletionRequest>(FILE, (rows) => {
    rows.push(row);
    return row;
  });
}

export async function getDeletionRequest(code: string) {
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(code)) return null;
  return (await readJson<DeletionRequest[]>(FILE, [])).find((r) => r.code === code) ?? null;
}

// Removes the agent and everything they own: listings and their photos, clients,
// viewings, AI usage rows and login sessions.
export async function deleteAgentAccount(agentId: string) {
  await deleteListingsOf(agentId);
  await deleteCrmOf(agentId);
  await deleteUsageOf(agentId);
  await update<{ agentId: string }, void>("sessions.json", (rows) => {
    const keep = rows.filter((s) => s.agentId !== agentId);
    rows.length = 0;
    rows.push(...keep);
  });
  await update<{ id: string }, void>("agents.json", (rows) => {
    const i = rows.findIndex((a) => a.id === agentId);
    if (i >= 0) rows.splice(i, 1);
  });
}
