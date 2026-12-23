// AI replies for the Messenger chatbot: Gemini, Claude or ChatGPT.
// A Page uses either the app's own key (paid with the agent's monthly credits) or a key the agent
// brought (lib/aiKeys.ts, no credits). lib/ai.ts is the separate, listing-description feature.
import { getKey } from "./aiKeys";
import { BotConfig, PROVIDERS, Provider } from "./botConfig";

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type AiReply = { text: string; model: string; inputTokens: number; outputTokens: number; costUsd: number };
export type AiAccess = { provider: Provider; apiKey: string; model: string; own: boolean };

// One reply through the app's own key costs this many of the agent's monthly credits.
export const CHATBOT_CREDITS = 1;

// *_API_URL exist so tests can point the app at a mock server.
const base = (v: string | undefined, d: string) => (v || d).replace(/\/$/, "");
const GEMINI_URL = base(process.env.GEMINI_API_URL, "https://generativelanguage.googleapis.com");
const ANTHROPIC_URL = base(process.env.ANTHROPIC_API_URL, "https://api.anthropic.com");
const OPENAI_URL = base(process.env.OPENAI_API_URL, "https://api.openai.com");

// Small, cheap models: enough for short answers from the agent's own text.
export const DEFAULT_MODEL: Record<Provider, string> = {
  gemini: "gemini-3.5-flash-lite",
  anthropic: "claude-haiku-5-5",
  openai: "gpt-6-luna",
};
// Give up on a stuck AI call well before the webhook's own 60 second limit.
const AI_TIMEOUT_MS = 20_000;
const MAX_TOKENS = 2048;

// Rough USD per million tokens [input, output]; only used for the cost shown in the usage ledger.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
const DEFAULT_PRICE: [number, number] = [0.3, 2.5];

const platformKey = (p: Provider) =>
  (p === "gemini" ? process.env.GEMINI_API_KEY : p === "anthropic" ? process.env.ANTHROPIC_API_KEY : undefined)?.trim() || "";
const platformModel = (p: Provider) =>
  (p === "gemini" ? process.env.BOT_GEMINI_MODEL : p === "anthropic" ? process.env.BOT_ANTHROPIC_MODEL : undefined)?.trim() ||
  DEFAULT_MODEL[p];

// Which providers the app itself has a key for.
export function availableProviders() {
  return { gemini: Boolean(platformKey("gemini")), anthropic: Boolean(platformKey("anthropic")) };
}

export function pickProvider(preferred: string): Provider | null {
  for (const p of [preferred, process.env.BOT_AI_PROVIDER?.trim(), "gemini", "anthropic"]) {
    if ((p === "gemini" || p === "anthropic") && platformKey(p)) return p;
  }
  return null;
}

// Which key and model answer for this Page. Throws with a message meant for the agent.
export async function resolveAi(config: BotConfig, pageAgentIds: string[]): Promise<AiAccess> {
  if (config.aiKey === "own") {
    const name = PROVIDERS.find((p) => p.id === config.aiProvider)?.name;
    if (!config.aiProvider || !name) throw new Error("Ямар AI ашиглахаа сонгоно уу");
    const key = pageAgentIds.includes(config.aiKeyOwner) ? await getKey(config.aiKeyOwner, config.aiProvider) : null;
    if (!key) throw new Error(`${name}-ийн API түлхүүрээ оруулна уу`);
    return { provider: config.aiProvider, apiKey: key, model: config.aiModel || DEFAULT_MODEL[config.aiProvider], own: true };
  }
  const provider = pickProvider(config.aiProvider);
  if (!provider) throw new Error("Апп-ын AI тохируулаагүй байна. Өөрийн API түлхүүрээ оруулна уу");
  return { provider, apiKey: platformKey(provider), model: platformModel(provider), own: false };
}

function cost(model: string, input: number, output: number) {
  const [inPrice, outPrice] = PRICES[model] ?? DEFAULT_PRICE;
  return Number(((input * inPrice + output * outPrice) / 1_000_000).toFixed(5));
}

const authHeaders = (provider: Provider, key: string): Record<string, string> =>
  provider === "gemini" ? { "x-goog-api-key": key }
  : provider === "anthropic" ? { "x-api-key": key, "anthropic-version": "2023-06-01" }
  : { Authorization: `Bearer ${key}` };

async function request(provider: Provider, key: string, url: string, body?: unknown) {
  const res = await fetch(url, {
    method: body ? "POST" : "GET",
    headers: { "Content-Type": "application/json", ...authHeaders(provider, key) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ok: res.ok, data };
}

const NAMES: Record<Provider, string> = { gemini: "Gemini", anthropic: "Claude", openai: "ChatGPT" };
const fail = (provider: Provider, model: string, r: { status: number; data: { error?: { message?: string } } }) =>
  new Error(`${NAMES[provider]}${model ? ` (${model})` : ""}: [${r.status}] ${r.data?.error?.message || "алдаа"}`);

// Chat models this key can use. Doubles as the check that a key is valid.
export async function listModels(provider: Provider, key: string): Promise<string[]> {
  const url =
    provider === "gemini" ? `${GEMINI_URL}/v1beta/models?pageSize=1000`
    : provider === "anthropic" ? `${ANTHROPIC_URL}/v1/models?limit=1000`
    : `${OPENAI_URL}/v1/models`;
  const r = await request(provider, key, url);
  if (!r.ok) throw fail(provider, "", r);
  let ids: string[];
  if (provider === "gemini") {
    ids = ((r.data.models ?? []) as { name: string; supportedGenerationMethods?: string[] }[])
      .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
      .map((m) => m.name.replace(/^models\//, ""))
      // Text chat only; the 1.x and 2.x models are closed to new keys even when they are listed.
      .filter((id) => /^gemini-/.test(id) && !/^gemini-[12]\./.test(id) && !/image|tts|audio|live|embedding|robotics|computer|transcribe|translate/.test(id));
  } else {
    ids = ((r.data.data ?? []) as { id: string }[]).map((m) => m.id);
    if (provider === "openai") {
      ids = ids.filter(
        (id) => /^(gpt-[4-9]|chat-latest)/.test(id) && !/audio|realtime|image|transcribe|tts|search|codex|instruct|pro\b|\d{4}-\d{2}-\d{2}/.test(id),
      );
    }
  }
  const first = DEFAULT_MODEL[provider];
  const rest = [...new Set(ids)].filter((id) => id !== first).sort((a, b) => b.localeCompare(a, "en", { numeric: true }));
  return ids.includes(first) ? [first, ...rest] : rest;
}

// The APIs want alternating turns that start with the user.
function normalize(history: ChatTurn[], text: string): ChatTurn[] {
  const turns: ChatTurn[] = [];
  for (const t of [...history, { role: "user" as const, content: text }]) {
    if (!t.content) continue;
    const last = turns[turns.length - 1];
    if (last && last.role === t.role) last.content += `\n${t.content}`;
    else turns.push({ role: t.role, content: t.content });
  }
  while (turns.length && turns[0].role !== "user") turns.shift();
  return turns;
}

function reply(model: string, text: string, input: unknown, output: unknown): AiReply {
  const inputTokens = Number(input ?? 0);
  const outputTokens = Number(output ?? 0);
  return { text: text.trim(), model, inputTokens, outputTokens, costUsd: cost(model, inputTokens, outputTokens) };
}

async function gemini(ai: AiAccess, system: string, turns: ChatTurn[]): Promise<AiReply> {
  const r = await request("gemini", ai.apiKey, `${GEMINI_URL}/v1beta/models/${encodeURIComponent(ai.model)}:generateContent`, {
    system_instruction: { parts: [{ text: system }] },
    contents: turns.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] })),
    generationConfig: { maxOutputTokens: MAX_TOKENS },
  });
  // Google closes older models to new API keys (404): use the current default instead of going silent.
  if (r.status === 404 && ai.model !== DEFAULT_MODEL.gemini) {
    console.warn(`[bot] Gemini model ${ai.model} is not available, using ${DEFAULT_MODEL.gemini}`);
    return gemini({ ...ai, model: DEFAULT_MODEL.gemini }, system, turns);
  }
  if (!r.ok) throw fail("gemini", ai.model, r);
  const parts = (r.data?.candidates?.[0]?.content?.parts ?? []) as { text?: string }[];
  const u = r.data?.usageMetadata;
  return reply(ai.model, parts.map((p) => p.text ?? "").join(""), u?.promptTokenCount, u?.candidatesTokenCount);
}

async function anthropic(ai: AiAccess, system: string, turns: ChatTurn[]): Promise<AiReply> {
  const r = await request("anthropic", ai.apiKey, `${ANTHROPIC_URL}/v1/messages`, {
    model: ai.model, max_tokens: MAX_TOKENS, system, messages: turns,
  });
  if (!r.ok) throw fail("anthropic", ai.model, r);
  const text = ((r.data?.content ?? []) as { type?: string; text?: string }[])
    .map((b) => (b.type === "text" ? b.text ?? "" : ""))
    .join("");
  return reply(String(r.data?.model || ai.model), text, r.data?.usage?.input_tokens, r.data?.usage?.output_tokens);
}

async function openai(ai: AiAccess, system: string, turns: ChatTurn[]): Promise<AiReply> {
  const body = {
    model: ai.model,
    messages: [{ role: "system", content: system }, ...turns],
    max_completion_tokens: MAX_TOKENS * 2, // reasoning models spend part of this on thinking
  };
  const url = `${OPENAI_URL}/v1/chat/completions`;
  let r = await request("openai", ai.apiKey, url, { ...body, reasoning_effort: "low" });
  // Not every model takes this setting.
  if (r.status === 400 && /reasoning/i.test(r.data?.error?.message ?? "")) r = await request("openai", ai.apiKey, url, body);
  if (!r.ok) throw fail("openai", ai.model, r);
  return reply(ai.model, r.data?.choices?.[0]?.message?.content ?? "", r.data?.usage?.prompt_tokens, r.data?.usage?.completion_tokens);
}

export function generateReply(ai: AiAccess, system: string, history: ChatTurn[], text: string) {
  const turns = normalize(history, text);
  return ai.provider === "gemini" ? gemini(ai, system, turns)
    : ai.provider === "anthropic" ? anthropic(ai, system, turns)
    : openai(ai, system, turns);
}
