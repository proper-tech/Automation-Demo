// "Write the description for me": Claude reads the listing facts (and a few photos)
// and writes a Mongolian title, description and feature list. All calls are metered.
import Anthropic, { CredentialsError } from "@anthropic-ai/sdk";
import { promises as fs } from "fs";
import path from "path";
import sharp from "sharp";
import { isUploadName, UPLOAD_DIR, type ListingInput } from "./listings";
import { DEAL_LABEL, formatPrice, PROPERTY_LABEL } from "./postText";
import { assertCredits, cacheGet, cacheKey, cacheSet, creditsFor, recordUsage } from "./usage";

export const TEXT_MODEL = process.env.AI_TEXT_MODEL || "claude-opus-5-5";
const MAX_PHOTOS = 3;
// Rough upper estimate used for the pre-check and the label on the button.
export const DESCRIBE_ESTIMATE = 3;

// USD per million tokens [input, output].
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20],
  "claude-sonnet-5-5": [2, 10],
  "claude-haiku-5-5": [0.1, 0.5],
};

export class AiNotConfiguredError extends Error {}

export type Draft = { title: string; description: string; features: string[] };

const SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Short headline, at most 60 characters" },
    description: { type: "string", description: "2 to 4 short paragraphs" },
    features: { type: "array", items: { type: "string" }, description: "3 to 8 short selling points" },
  },
  required: ["title", "description", "features"],
  additionalProperties: false,
};

const SYSTEM = `You write property listings for real estate agents in Mongolia.
Write in natural, warm, professional Mongolian (Cyrillic). The text is posted on Facebook, so keep it easy to read: short sentences, no hashtags, no emoji, no price or phone number (those are added separately).
Use only facts given by the agent or clearly visible in the photos. Never invent amenities, distances, schools, renovation dates or legal details. If a detail is unknown, leave it out.
If the agent already wrote a description, improve and tidy it while keeping every fact they gave.`;

function factsText(l: ListingInput) {
  const lines = [
    l.dealType && `Гүйлгээ: ${DEAL_LABEL[l.dealType]}`,
    l.propertyType && `Төрөл: ${PROPERTY_LABEL[l.propertyType]}`,
    l.title && `Агентын гарчиг: ${l.title}`,
    l.price != null && `Үнэ: ${formatPrice(l.price, l.currency || "MNT")}`,
    l.district && `Дүүрэг: ${l.district}`,
    l.address && `Хаяг: ${l.address}`,
    l.areaSqm != null && `Талбай: ${l.areaSqm} м²`,
    l.rooms != null && `Өрөө: ${l.rooms}`,
    l.bathrooms != null && `Угаалгын өрөө: ${l.bathrooms}`,
    l.floor && `Давхар: ${l.floor}`,
    l.yearBuilt != null && `Ашиглалтад орсон он: ${l.yearBuilt}`,
    l.features?.length && `Онцлог: ${l.features.join(", ")}`,
    l.description && `Агентын бичсэн тайлбар:\n${l.description}`,
  ];
  return lines.filter(Boolean).join("\n");
}

async function photoBlocks(names: string[]): Promise<Anthropic.Beta.BetaImageBlockParam[]> {
  const out: Anthropic.Beta.BetaImageBlockParam[] = [];
  for (const name of names.filter(isUploadName).slice(0, MAX_PHOTOS)) {
    try {
      // Small JPEGs keep image tokens (and cost) low; 768px is plenty to see a room.
      const buf = await sharp(path.join(UPLOAD_DIR, name))
        .rotate()
        .resize({ width: 768, height: 768, fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 75 })
        .toBuffer();
      out.push({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: buf.toString("base64") } });
    } catch {
      /* skip unreadable photo */
    }
  }
  return out;
}

export async function writeDescription(agentId: string, listing: ListingInput, images: string[], listingId: string | null) {
  const facts = factsText(listing);
  const photos = images.filter(isUploadName).slice(0, MAX_PHOTOS);
  const key = cacheKey(["describe-v1", TEXT_MODEL, facts, photos]);

  const cached = await cacheGet<Draft>(key);
  if (cached) {
    await recordUsage({
      agentId,
      feature: "describe", model: TEXT_MODEL, inputTokens: 0, outputTokens: 0,
      costUsd: 0, credits: 0, cacheHit: true, listingId,
    });
    return { draft: cached, credits: 0, cacheHit: true };
  }

  await assertCredits(agentId, DESCRIBE_ESTIMATE);

  const client = new Anthropic();
  let response: Anthropic.Beta.BetaMessage;
  try {
    response = await client.beta.messages.create({
      model: TEXT_MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: SCHEMA } },
      system: SYSTEM,
      messages: [
        {
          role: "user",
          content: [
            ...(await photoBlocks(photos)),
            { type: "text", text: `Listing facts from the agent:\n${facts || "(no facts yet)"}` },
          ],
        },
      ],
    });
  } catch (e) {
    if (e instanceof CredentialsError || e instanceof Anthropic.AuthenticationError) {
      throw new AiNotConfiguredError("AI холбогдоогүй байна. Админ ANTHROPIC_API_KEY тохируулах шаардлагатай.");
    }
    throw e;
  }

  const [inPrice, outPrice] = PRICES[response.model] ?? PRICES[TEXT_MODEL] ?? PRICES["claude-opus-5-5"];
  const u = response.usage;
  const inputTokens = u.input_tokens + (u.cache_creation_input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0);
  const costUsd = (inputTokens * inPrice + u.output_tokens * outPrice) / 1_000_000;
  const credits = creditsFor(costUsd);
  await recordUsage({
    agentId,
    feature: "describe", model: response.model, inputTokens, outputTokens: u.output_tokens,
    costUsd: Number(costUsd.toFixed(5)), credits, cacheHit: false, listingId,
  });

  if (response.stop_reason === "refusal") throw new Error("AI энэ хүсэлтийг биелүүлсэнгүй. Мэдээллээ шалгаад дахин оролдоно уу.");
  if (response.stop_reason === "max_tokens") throw new Error("AI-ийн хариу дутуу ирлээ. Дахин оролдоно уу.");
  const text = response.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  const parsed = JSON.parse(text) as Draft;
  const draft: Draft = {
    title: String(parsed.title || "").slice(0, 150),
    description: String(parsed.description || "").slice(0, 5000),
    features: (Array.isArray(parsed.features) ? parsed.features : []).map((f) => String(f).slice(0, 60)).slice(0, 12),
  };
  await cacheSet(key, draft);
  return { draft, credits, cacheHit: false };
}

// Photos named by the client must exist in our upload folder.
export async function existingUploads(names: unknown) {
  if (!Array.isArray(names)) return [];
  const ok: string[] = [];
  for (const n of names) {
    if (typeof n !== "string" || !isUploadName(n)) continue;
    try {
      await fs.access(path.join(UPLOAD_DIR, n));
      ok.push(n);
    } catch {
      /* missing */
    }
  }
  return ok;
}
