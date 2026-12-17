import { teamLogin, validSession } from "server/src/lib/team";
import { authorize } from "../../../../../../integrations/mcp/src/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  if (!validSession(req)) return teamLogin(req, "/oauth/authorize" + new URL(req.url).search);
  return authorize(req);
}
export function POST(req: Request) {
  if (!validSession(req)) return new Response(null, { status: 403 });
  return authorize(req);
}
