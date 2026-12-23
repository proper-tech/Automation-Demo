// Deleting an agent's account and everything that belongs to it.
import { deleteAllKeys } from "./aiKeys";
import { deactivatePage } from "./bot";
import { getPageForAgent, listPages, removeMembership } from "./fbPages";
import { deleteOpens } from "./linkOpens";
import type { Listing } from "./listings";
import { AuthError, passwordMatches } from "./session";
import { update } from "./store";
import { deleteUploads } from "./uploads";

function removeWhere<T>(name: string, match: (row: T) => boolean) {
  return update<T, T[]>(name, (rows) => {
    const gone = rows.filter(match);
    if (gone.length > 0) {
      const keep = rows.filter((r) => !match(r));
      rows.length = 0;
      for (const r of keep) rows.push(r);
    }
    return gone;
  });
}

export async function deleteAccount(agentId: string, password: unknown) {
  if (!(await passwordMatches(agentId, password))) throw new AuthError("Нууц үг буруу байна");

  for (const p of await listPages(agentId)) {
    if (p.active && p.agentIds.length === 1) {
      // Best effort: an expired token must not stop the deletion.
      try {
        const page = await getPageForAgent(agentId, p.id);
        if (page) await deactivatePage(page);
      } catch (err) {
        console.warn(`[account] could not switch off page ${p.id} on Facebook:`, err instanceof Error ? err.message : err);
      }
    }
    await removeMembership(agentId, p.id);
  }

  const listings = await removeWhere<Listing>("listings.json", (l) => l.ownerId === agentId);
  await deleteUploads(listings.flatMap((l) => l.images));
  await deleteOpens(listings.map((l) => l.id));
  for (const name of ["clients.json", "viewings.json", "groups.json", "tasks.json", "goals.json"]) {
    await removeWhere<{ ownerId: string }>(name, (r) => r.ownerId === agentId);
  }
  for (const name of ["shares.json", "comparables.json", "usage.json", "sessions.json", "access-links.json"]) {
    await removeWhere<{ agentId: string }>(name, (r) => r.agentId === agentId);
  }
  await deleteAllKeys(agentId);
  // Last, so a failure above leaves an account that can try again.
  await removeWhere<{ id: string }>("agents.json", (a) => a.id === agentId);
}
