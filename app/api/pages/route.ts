import { requireAgent } from "@/lib/session";
import { REQUIRED_SCOPES } from "@/lib/auth";
import { errorResponse, graphGet } from "@/lib/graph";

// POST { userToken } → list of Pages the user manages, with their Page Access Tokens,
// plus which of the required permissions the token is missing.
export async function POST(req: Request) {
  const agent = await requireAgent();
  if (agent instanceof Response) return agent;
  try {
    const { userToken } = await req.json();
    if (!userToken) return Response.json({ error: "Токен оруулна уу" }, { status: 400 });

    const me = await graphGet("me", userToken, { fields: "id,name" });

    const pages: unknown[] = [];
    let after: string | undefined;
    // Follow pagination (max 10 pages of results)
    for (let i = 0; i < 10; i++) {
      const params: Record<string, string> = {
        fields: "id,name,access_token,category,tasks,picture.type(square){url}",
        limit: "100",
      };
      if (after) params.after = after;
      const data = await graphGet("me/accounts", userToken, params);
      pages.push(...(data.data ?? []));
      after = data.paging?.cursors?.after;
      if (!data.paging?.next) break;
    }

    let missing: string[] = [];
    try {
      const perms = await graphGet("me/permissions", userToken);
      const granted = new Set(
        (perms.data ?? [])
          .filter((p: { status: string }) => p.status === "granted")
          .map((p: { permission: string }) => p.permission),
      );
      missing = REQUIRED_SCOPES.filter((s) => !granted.has(s));
    } catch {
      /* permission check is best-effort */
    }

    return Response.json({ me, pages, missing });
  } catch (err) {
    return errorResponse(err);
  }
}
