import { requireAdmin } from "@/lib/session";
import { appCredentials, exchangeLongLived } from "@/lib/auth";
import { errorResponse } from "@/lib/graph";

// Admins only: agents use "Facebook-ээр нэвтрэх", which already gives a long-lived token.
// POST { userToken } → long-lived user token (~60 days).
// Page tokens fetched with a long-lived user token do not expire.
export async function POST(req: Request) {
  const agent = await requireAdmin();
  if (agent instanceof Response) return agent;
  try {
    const creds = appCredentials();
    if (!creds) {
      return Response.json(
        { error: ".env.local файлд FB_APP_ID, FB_APP_SECRET тохируулаагүй байна" },
        { status: 400 },
      );
    }
    const { userToken } = await req.json();
    if (!userToken) return Response.json({ error: "Токен оруулна уу" }, { status: 400 });

    const data = await exchangeLongLived(creds.appId, creds.appSecret, userToken);
    return Response.json({ accessToken: data.access_token, expiresIn: data.expires_in });
  } catch (err) {
    return errorResponse(err);
  }
}
