// Deleting an agent's account and everything that belongs to it.
import { deleteAllKeys } from "./aiKeys";
import { deactivatePage } from "./bot";
import { getPageForAgent, listPages, removeMembership } from "./fbPages";
import { toObject, tx } from "./db";
import { deleteOpens } from "./linkOpens";
import type { Listing } from "./listings";
import { type Agent, AuthError, isAdmin, listAgents, passwordMatches } from "./session";
import { deleteUploads } from "./uploads";

const notLastAdmin = (everyone: Agent[], agentId: string) => {
  const others = everyone.filter((a) => a.id !== agentId);
  if (others.length > 0 && !others.some(isAdmin)) {
    throw new AuthError("Та цорын ганц админ байна. Эхлээд Агентууд хуудсанд өөр хүнийг админ болгоно уу.");
  }
};

export async function deleteAccount(agentId: string, password: unknown) {
  if (!(await passwordMatches(agentId, password))) throw new AuthError("Нууц үг буруу байна");
  notLastAdmin(await listAgents(), agentId);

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

  await deleteAllKeys(agentId);
  // Last, so a failure above leaves an account that can try again. Deleting the agent's row also deletes
  // their sessions, links, listings, clients, viewings, groups, shares, tasks, goals, nearby prices and usage
  // (ON DELETE CASCADE).
  const gone = await tx(async (q) => {
    const everyone = await q(`SELECT * FROM agents ORDER BY id FOR UPDATE`);
    notLastAdmin(everyone.map((r) => toObject<Agent>(r)), agentId);
    const listings = await q(`SELECT id, images FROM listings WHERE owner_id = $1`, [agentId]);
    await q(`DELETE FROM agents WHERE id = $1`, [agentId]);
    return listings.map((r) => toObject<Pick<Listing, "id" | "images">>(r));
  });
  await deleteUploads(gone.flatMap((l) => l.images));
  await deleteOpens(gone.map((l) => l.id));
}
