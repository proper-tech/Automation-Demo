import { resetPassword } from "@/lib/accessLinks";
import { AuthError } from "@/lib/session";

// POST { token, password } → sets a new password and ends every session of that agent.
export async function POST(req: Request) {
  try {
    const body = await req.json();
    await resetPassword(body.token, body.password);
    return Response.json({ ok: true });
  } catch (e) {
    if (e instanceof AuthError) return Response.json({ error: e.message }, { status: 400 });
    throw e;
  }
}
