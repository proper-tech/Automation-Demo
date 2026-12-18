import { appCredentials, redirectUri, REQUIRED_SCOPES } from "@/lib/auth";

export const dynamic = "force-dynamic";

// GET → is Facebook Login set up? Never returns the app secret.
export async function GET(req: Request) {
  return Response.json({
    configured: Boolean(appCredentials()),
    redirectUri: redirectUri(req),
    scopes: REQUIRED_SCOPES,
  });
}
