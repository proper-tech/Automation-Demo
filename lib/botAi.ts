// AI replies for the Messenger chatbot. Gemini or Claude, chosen per Page.
// One server-side API key per provider serves every agent; usage is charged to the agent's AI credits.
// (lib/ai.ts is the separate, listing-description feature.)

export type ChatTurn = { role: "user" | "assistant"; content: string };
export type Provider = "gemini" | "anthropic";
export type AiReply = { text: string; model: string; inputTokens: number; outputTokens: number; costUsd: number };

// One AI reply costs this many of the agent's monthly credits.
export const CHATBOT_CREDITS = 1;

const GEMINI_URL = (process.env.GEMINI_API_URL || "https://generativelanguage.googleapis.com").replace(/\/$/, "");
const ANTHROPIC_URL = (process.env.ANTHROPIC_API_URL || "https://api.anthropic.com").replace(/\/$/, "");
const GEMINI_DEFAULT = "gemini-3.5-flash-lite";
const GEMINI_MODEL = process.env.BOT_GEMINI_MODEL?.trim() || GEMINI_DEFAULT;
// Give up on a stuck AI call well before the webhook's own 60 second limit.
const AI_TIMEOUT_MS = 20_000;
const ANTHROPIC_MODEL = process.env.BOT_ANTHROPIC_MODEL?.trim() || "claude-haiku-5-5";

// Rough USD per million tokens [input, output]; only used for the cost shown in the usage ledger.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};
const DEFAULT_PRICE: [number, number] = [0.3, 2.5];

export function availableProviders(): Record<Provider, boolean> {
  return {
    gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
    anthropic: Boolean(process.env.ANTHROPIC_API_KEY?.trim()),
  };
}

// The Page's choice if that provider is configured, else BOT_AI_PROVIDER, else whichever key exists.
export function pickProvider(preferred: string): Provider | null {
  const have = availableProviders();
  for (const p of [preferred, process.env.BOT_AI_PROVIDER?.trim(), "gemini", "anthropic"]) {
    if ((p === "gemini" || p === "anthropic") && have[p]) return p;
  }
  return null;
}

// Both APIs want alternating turns that start with the user.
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

function cost(model: string, input: number, output: number) {
  const [inPrice, outPrice] = PRICES[model] ?? DEFAULT_PRICE;
  return Number(((input * inPrice + output * outPrice) / 1_000_000).toFixed(5));
}

async function gemini(system: string, turns: ChatTurn[], model = GEMINI_MODEL): Promise<AiReply> {
  const res = await fetch(`${GEMINI_URL}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY!.trim() },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: system }] },
      contents: turns.map((t) => ({ role: t.role === "assistant" ? "model" : "user", parts: [{ text: t.content }] })),
      generationConfig: { maxOutputTokens: 2048 },
    }),
  });
  const data = await res.json().catch(() => ({}));
  // Google closes older models to new API keys (404): use the current default instead of going silent.
  if (res.status === 404 && model !== GEMINI_DEFAULT) {
    console.warn(`[bot] Gemini model ${model} is not available, using ${GEMINI_DEFAULT}`);
    return gemini(system, turns, GEMINI_DEFAULT);
  }
  if (!res.ok) throw new Error(`Gemini (${model}): ${data?.error?.message || res.status}`);
  const parts = data?.candidates?.[0]?.content?.parts ?? [];
  const inputTokens = Number(data?.usageMetadata?.promptTokenCount ?? 0);
  const outputTokens = Number(data?.usageMetadata?.candidatesTokenCount ?? 0);
  return {
    text: parts.map((p: { text?: string }) => p.text ?? "").join("").trim(),
    model,
    inputTokens,
    outputTokens,
    costUsd: cost(model, inputTokens, outputTokens),
  };
}

async function anthropic(system: string, turns: ChatTurn[]): Promise<AiReply> {
  const res = await fetch(`${ANTHROPIC_URL}/v1/messages`, {
    signal: AbortSignal.timeout(AI_TIMEOUT_MS),
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": process.env.ANTHROPIC_API_KEY!.trim(),
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({ model: ANTHROPIC_MODEL, max_tokens: 1024, system, messages: turns }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`Claude: ${data?.error?.message || res.status}`);
  const inputTokens = Number(data?.usage?.input_tokens ?? 0);
  const outputTokens = Number(data?.usage?.output_tokens ?? 0);
  const model = String(data?.model || ANTHROPIC_MODEL);
  return {
    text: (data?.content ?? [])
      .map((b: { type?: string; text?: string }) => (b.type === "text" ? b.text ?? "" : ""))
      .join("")
      .trim(),
    model,
    inputTokens,
    outputTokens,
    costUsd: cost(model, inputTokens, outputTokens),
  };
}

export function generateReply(provider: Provider, system: string, history: ChatTurn[], text: string) {
  const turns = normalize(history, text);
  return provider === "gemini" ? gemini(system, turns) : anthropic(system, turns);
}
