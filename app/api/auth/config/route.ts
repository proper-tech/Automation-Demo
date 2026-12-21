import { appCredentials, appOrigin, redirectUri, REQUIRED_SCOPES } from "@/lib/auth";
import { availableProviders } from "@/lib/botAi";

export const dynamic = "force-dynamic";

// GET → is Facebook Login set up? Never returns the app secret.
export async function GET(req: Request) {
  return Response.json({
    configured: Boolean(appCredentials()),
    redirectUri: redirectUri(req),
    scopes: REQUIRED_SCOPES,
    // Chatbot setup status (no secrets)
    webhookUrl: `${appOrigin(req)}/api/webhook`,
    verifyTokenSet: Boolean(process.env.FB_VERIFY_TOKEN?.trim()),
    providers: availableProviders(),
  });
}
