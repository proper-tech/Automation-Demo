import { appCredentials, appOrigin, redirectUri, REQUIRED_SCOPES } from "@/lib/auth";
import { availableProviders } from "@/lib/botAi";
import { isAdmin, requireAgent } from "@/lib/session";

export const dynamic = "force-dynamic";

// GET → is Facebook ready to use? Admins also get the addresses and checks the setup page shows.
// Never returns a secret.
export async function GET(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  const origin = appOrigin(req);
  const verifyTokenSet = Boolean(process.env.FB_VERIFY_TOKEN?.trim());
  const isPublic = !/\/\/(localhost|127\.0\.0\.1)(:|$)/.test(origin); // Facebook can't reach a local address
  return Response.json({
    configured: Boolean(appCredentials()),
    botReady: verifyTokenSet && isPublic,
    ...(isAdmin(agent) && {
      admin: {
        redirectUri: redirectUri(req),
        scopes: REQUIRED_SCOPES,
        webhookUrl: `${origin}/api/webhook`,
        verifyTokenSet,
        isPublic,
        providers: availableProviders(),
        contactSet: Boolean(process.env.CONTACT_EMAIL?.trim()),
      },
    }),
  });
}
