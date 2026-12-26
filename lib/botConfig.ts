// Per-Page chatbot settings. Shared by the server and the settings page (no server-only imports here).

export type Provider = "gemini" | "anthropic" | "openai";
// The AIs an agent can connect with their own key.
export const PROVIDERS: { id: Provider; name: string; by: string; keyUrl: string; keyHint: string }[] = [
  { id: "gemini", name: "Gemini", by: "Google", keyUrl: "https://aistudio.google.com/apikey", keyHint: "AIza..." },
  { id: "openai", name: "ChatGPT", by: "OpenAI", keyUrl: "https://platform.openai.com/api-keys", keyHint: "sk-..." },
  { id: "anthropic", name: "Claude", by: "Anthropic", keyUrl: "https://platform.claude.com/settings/keys", keyHint: "sk-ant-..." },
];
export const isProvider = (v: unknown): v is Provider => PROVIDERS.some((p) => p.id === v);

export type MenuItem = { id: string; title: string; reply: string };

export type BotConfig = {
  // Menu bot
  menuEnabled: boolean;
  greeting: string;
  menu: MenuItem[];
  operatorEnabled: boolean;
  operatorTitle: string;
  operatorReply: string;
  handoffHours: number;
  // AI chatbot
  aiEnabled: boolean;
  aiKey: "platform" | "own"; // the app's AI (credits) or the agent's own API key
  aiProvider: "" | Provider;
  aiModel: string; // own key only; empty = the provider's default
  aiKeyOwner: string; // agent whose key is used; always set by the server
  knowledge: string;
  aiRules: string;
  aiFallback: string;
  listingsEnabled: boolean; // the AI also answers "looking for a home" with listings from the database
  // Comment auto-reply
  commentEnabled: boolean;
  commentKeywords: string;
  commentReply: string;
  commentDm: string;
};

export const LIMITS = {
  menuItems: 10,
  title: 20, // Messenger quick-reply title limit
  reply: 1800, // Messenger text limit is 2000
  knowledge: 40000,
  rules: 2000,
  sources: 10, // attached documents per Page
  sourceText: 40000, // characters the AI reads from all of them together
  sourceBytes: 4 * 1024 * 1024, // Vercel accepts request bodies up to 4.5MB
};

export const DEFAULT_CONFIG: BotConfig = {
  menuEnabled: true,
  greeting: "Сайн байна уу! Доорх сэдвээс сонгоно уу.",
  menu: [],
  operatorEnabled: true,
  operatorTitle: "Агенттай холбогдох",
  operatorReply: "Баярлалаа! Би удахгүй тантай холбогдоно.",
  handoffHours: 12,
  aiEnabled: false,
  aiKey: "platform",
  aiProvider: "",
  aiModel: "",
  aiKeyOwner: "",
  knowledge: "",
  aiRules: "",
  aiFallback: "Энэ талаар би өөрөө удахгүй хариулъя.",
  listingsEnabled: true,
  commentEnabled: false,
  commentKeywords: "",
  commentReply: "Мэдээллийг чатаар илгээлээ. Messenger-ээ шалгаарай.",
  commentDm: "",
};

const str = (v: unknown, max: number, fallback = "") =>
  typeof v === "string" ? v.replace(/\u0000/g, "").slice(0, max).trim() : fallback;
const bool = (v: unknown, fallback: boolean) => (typeof v === "boolean" ? v : fallback);

// Accepts anything (stored JSON, a request body) and returns a valid config.
export function sanitizeConfig(input: unknown): BotConfig {
  const c = (input && typeof input === "object" ? input : {}) as Record<string, unknown>;
  const d = DEFAULT_CONFIG;

  const seen = new Set<string>();
  const menu: MenuItem[] = [];
  for (const raw of Array.isArray(c.menu) ? c.menu : []) {
    if (menu.length >= LIMITS.menuItems) break;
    const item = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
    const title = str(item.title, LIMITS.title);
    const reply = str(item.reply, LIMITS.reply);
    if (!title || !reply) continue;
    let id = str(item.id, 24).replace(/[^a-zA-Z0-9_-]/g, "");
    if (!id || seen.has(id)) id = Math.random().toString(36).slice(2, 10);
    seen.add(id);
    menu.push({ id, title, reply });
  }

  const model = str(c.aiModel, 100);
  const hours = Number(c.handoffHours);

  return {
    menuEnabled: bool(c.menuEnabled, d.menuEnabled),
    greeting: str(c.greeting, LIMITS.reply) || d.greeting,
    menu,
    operatorEnabled: bool(c.operatorEnabled, d.operatorEnabled),
    operatorTitle: str(c.operatorTitle, LIMITS.title) || d.operatorTitle,
    operatorReply: str(c.operatorReply, LIMITS.reply) || d.operatorReply,
    handoffHours: Number.isFinite(hours) ? Math.min(72, Math.max(1, Math.round(hours))) : d.handoffHours,
    aiEnabled: bool(c.aiEnabled, d.aiEnabled),
    aiKey: c.aiKey === "own" ? "own" : "platform",
    aiProvider: isProvider(c.aiProvider) ? c.aiProvider : "",
    aiModel: /^[\w.:-]+$/.test(model) ? model : "",
    aiKeyOwner: str(c.aiKeyOwner, 60),
    knowledge: str(c.knowledge, LIMITS.knowledge),
    aiRules: str(c.aiRules, LIMITS.rules),
    aiFallback: str(c.aiFallback, LIMITS.reply) || d.aiFallback,
    listingsEnabled: bool(c.listingsEnabled, d.listingsEnabled),
    commentEnabled: bool(c.commentEnabled, d.commentEnabled),
    commentKeywords: str(c.commentKeywords, 500),
    commentReply: str(c.commentReply, LIMITS.reply) || d.commentReply,
    commentDm: str(c.commentDm, LIMITS.reply),
  };
}

// Reasons a config cannot run yet (shown in the UI, checked before activation).
export function configProblems(c: BotConfig, hasSources = false): string[] {
  const problems: string[] = [];
  if (!c.menuEnabled && !c.aiEnabled && !c.commentEnabled) {
    problems.push("Цэс, AI, сэтгэгдлийн хариултын аль нэгийг асаана уу.");
  }
  if (c.menuEnabled && c.menu.length === 0) problems.push("Цэсэнд дор хаяж нэг товч нэмнэ үү.");
  if (c.aiEnabled && !c.knowledge && !hasSources) {
    problems.push("AI хариултад бизнесийнхээ мэдээллийг бичих эсвэл файл хавсаргана уу.");
  }
  if (c.aiEnabled && c.aiKey === "own" && !c.aiProvider) problems.push("Ямар AI ашиглахаа сонгоно уу.");
  if (c.commentEnabled && !c.commentDm) problems.push("Сэтгэгдэл бичсэн хүнд чатаар илгээх текстээ оруулна уу.");
  return problems;
}
