import { runAutopost } from "@/lib/autopost";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Every 15 minutes (vercel.json): listings whose first attempt failed or was cut off.
// On Vercel the "schedule" trigger makes this private: only the scheduler can call it. Anywhere else an extra
// call does no harm, because it only does what is already due.
export async function POST() {
  const done = await runAutopost();
  console.log("[autopost]", JSON.stringify(done));
  return Response.json({ ok: true });
}
