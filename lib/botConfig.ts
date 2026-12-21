// Per-Page chatbot settings. Shared by the server and the settings page (no server-only imports here).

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
  aiProvider: "" | "gemini" | "anthropic";
  knowledge: string;
  aiRules: string;
  aiFallback: string;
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
  aiProvider: "",
  knowledge: "",
  aiRules: "",
  aiFallback: "Энэ талаар би өөрөө удахгүй хариулъя.",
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

  const provider = c.aiProvider === "gemini" || c.aiProvider === "anthropic" ? c.aiProvider : "";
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
    aiProvider: provider,
    knowledge: str(c.knowledge, LIMITS.knowledge),
    aiRules: str(c.aiRules, LIMITS.rules),
    aiFallback: str(c.aiFallback, LIMITS.reply) || d.aiFallback,
    commentEnabled: bool(c.commentEnabled, d.commentEnabled),
    commentKeywords: str(c.commentKeywords, 500),
    commentReply: str(c.commentReply, LIMITS.reply) || d.commentReply,
    commentDm: str(c.commentDm, LIMITS.reply),
  };
}

// Reasons a config cannot run yet (shown in the UI, checked before activation).
export function configProblems(c: BotConfig): string[] {
  const problems: string[] = [];
  if (!c.menuEnabled && !c.aiEnabled && !c.commentEnabled) {
    problems.push("Цэс, AI, сэтгэгдлийн хариултын аль нэгийг асаана уу.");
  }
  if (c.menuEnabled && c.menu.length === 0) problems.push("Цэсэнд дор хаяж нэг товч нэмнэ үү.");
  if (c.aiEnabled && !c.knowledge) problems.push("AI-д зориулсан мэдлэгийн текстээ оруулна уу.");
  if (c.commentEnabled && !c.commentDm) problems.push("Сэтгэгдэл бичсэн хүнд чатаар илгээх текстээ оруулна уу.");
  return problems;
}
