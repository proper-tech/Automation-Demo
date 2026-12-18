// One-click photo touch-up that runs on our own server with sharp, so it costs no AI credits:
// fixes rotation, brightens dark rooms, lifts local contrast, adds a little colour and sharpness, and resizes for Facebook.
import crypto from "crypto";
import sharp from "sharp";
import { getFile } from "./files";
import { savePhoto } from "./listings";
import { recordUsage } from "./usage";

export async function enhancePhoto(agentId: string, name: string, listingId: string | null) {
  const out = `${crypto.randomUUID()}.jpg`;
  const src = await getFile(name);
  if (!src) throw new Error("Зураг олдсонгүй");
  // Lift dark photos (typical indoor shots) more than bright ones, never darken.
  const { channels } = await sharp(src).stats();
  const mean = (channels[0].mean + channels[1].mean + channels[2].mean) / 3;
  const brightness = Math.min(1.35, Math.max(1.03, 128 / Math.max(mean, 1)));
  const body = await sharp(src)
    .rotate()
    .resize({ width: 2048, height: 2048, fit: "inside", withoutEnlargement: true })
    .clahe({ width: 128, height: 128, maxSlope: 2 })
    .modulate({ brightness, saturation: 1.1 })
    .sharpen({ sigma: 0.8 })
    .jpeg({ quality: 86, mozjpeg: true })
    .toBuffer();
  await savePhoto(agentId, out, body);
  await recordUsage({
    agentId,
    feature: "enhance", model: "local", inputTokens: 0, outputTokens: 0,
    costUsd: 0, credits: 0, cacheHit: false, listingId,
  });
  return out;
}
