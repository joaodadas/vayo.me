import { teamLogin } from "server/src/lib/team";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export function GET(req: Request) {
  return teamLogin(req);
}
