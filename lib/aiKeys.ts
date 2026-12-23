// AI API keys that agents bring themselves (Gemini, Claude, ChatGPT). Encrypted at rest;
// the browser only ever gets the last four characters back.
import type { Provider } from "./botConfig";
import { decrypt, encrypt } from "./crypto";
import { query } from "./db";

export type KeyInfo = { provider: Provider; last4: string };

export async function listKeys(agentId: string): Promise<KeyInfo[]> {
  const rows = await query(`SELECT provider, last4 FROM ai_keys WHERE agent_id = $1 ORDER BY provider`, [agentId]);
  return rows.map((r) => ({ provider: r.provider as Provider, last4: r.last4 as string }));
}

export async function getKey(agentId: string, provider: Provider): Promise<string | null> {
  const rows = await query(`SELECT key_enc FROM ai_keys WHERE agent_id = $1 AND provider = $2`, [agentId, provider]);
  return rows[0] ? decrypt(rows[0].key_enc) : null;
}

export async function saveKey(agentId: string, provider: Provider, key: string) {
  await query(
    `INSERT INTO ai_keys (agent_id, provider, key_enc, last4) VALUES ($1, $2, $3, $4)
     ON CONFLICT (agent_id, provider) DO UPDATE SET key_enc = EXCLUDED.key_enc, last4 = EXCLUDED.last4, updated_at = now()`,
    [agentId, provider, encrypt(key), key.slice(-4)],
  );
}

export async function deleteKey(agentId: string, provider: Provider) {
  await query(`DELETE FROM ai_keys WHERE agent_id = $1 AND provider = $2`, [agentId, provider]);
}

export async function deleteAllKeys(agentId: string) {
  await query(`DELETE FROM ai_keys WHERE agent_id = $1`, [agentId]);
}
