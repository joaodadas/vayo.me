import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

// Only the unique deployment URL is behind Vercel Authentication. The browser
// must present the original host-only nonce to finish sign-in on the custom host.
export const sessionName = "__Host-acervo-session";
const flowName = "__Host-acervo-login";
const cookie = (name: string, value: string, seconds: number) =>
  name +
  "=" +
  value +
  "; Max-Age=" +
  seconds +
  "; Secure; HttpOnly; SameSite=Lax; Path=/";
export const clearSession = () => cookie(sessionName, "", 0);
const nonce = () => randomBytes(32).toString("base64url");
const read = (req: Request, name: string) =>
  req.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((v) => v.startsWith(name + "="))
    ?.slice(name.length + 1) || "";
function sign(s: string) {
  return createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
    .update("acervo/team/" + process.env.VAYO_VERCEL_ORIGIN + "/" + s)
    .digest("base64url");
}
function good(a: string, b: string) {
  return (
    /^[a-zA-Z0-9_-]{43}$/.test(a) &&
    timingSafeEqual(Buffer.from(a), Buffer.from(b))
  );
}
const deadline = (seconds: number) =>
  String(Math.floor(Date.now() / 1000) + seconds);
export function validSession(req: Request) {
  const [expires, random, mac] = read(req, sessionName).split(".");
  return (
    !!process.env.BETTER_AUTH_SECRET &&
    Number(expires) * 1000 > Date.now() &&
    !!random &&
    !!mac &&
    good(mac, sign("session/" + expires + "/" + random))
  );
}
function redirect(url: string, cookies: string[] = []) {
  const h = new Headers({
    Location: url,
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
  });
  for (const c of cookies) h.append("Set-Cookie", c);
  return new Response(null, { status: 303, headers: h });
}
function denied() {
  return new Response("Acesso restrito. Entre pela página do Acervo.", {
    status: 403,
    headers: { "Cache-Control": "no-store" },
  });
}
export function teamLogin(req: Request, returnTo = "/bookmarks") {
  const site = process.env.VAYO_VERCEL_ORIGIN;
  const id = process.env.VERCEL_URL;
  const host = req.headers.get("host");
  const url = new URL(req.url);
  if (
    !site ||
    !id ||
    !id.endsWith(".vercel.app") ||
    !process.env.BETTER_AUTH_SECRET ||
    process.env.VERCEL_ENV !== "production" ||
    !process.env.VAYO_PROTECTED_PROJECT ||
    process.env.VERCEL_PROJECT_ID !== process.env.VAYO_PROTECTED_PROJECT ||
    url.host !== host ||
    req.method !== "GET"
  )
    return denied();
  if (url.pathname === "/session/verify") {
    if (
      host !== id ||
      id === new URL(site).host ||
      id === new URL(process.env.ACERVO_MCP_ORIGIN!).host
    )
      return denied();
    const challenge = url.searchParams.get("challenge") || "";
    if (!/^[A-Za-z0-9_-]{43}$/.test(challenge)) return denied();
    const exp = deadline(90);
    return redirect(
      site +
        "/session/finish?ticket=" +
        exp +
        "." +
        sign("ticket/" + exp + "/" + challenge),
    );
  }
  if (site !== "https://" + host) return denied();
  if (url.pathname === "/session/finish") {
    const [exp, mac] = (url.searchParams.get("ticket") || "").split(".");
    const flow = read(req, flowName);
    if (
      !flow ||
      !mac ||
      !(Number(exp) * 1000 > Date.now()) ||
      !good(mac, sign("ticket/" + exp + "/" + sign("flow/" + flow)))
    )
      return denied();
    const dest = Buffer.from(flow.split(".")[1], "base64url").toString();
    if (dest !== "/bookmarks" && !dest.startsWith("/oauth/authorize?"))
      return denied();
    const lifetime = 7 * 86400,
      until = deadline(lifetime),
      random = nonce();
    return redirect(site + dest, [
      cookie(flowName, "", 0),
      cookie(
        sessionName,
        until + "." + random + "." + sign("session/" + until + "/" + random),
        lifetime,
      ),
    ]);
  }
  if (
    returnTo.length > 2550 ||
    (returnTo !== "/bookmarks" && !returnTo.startsWith("/oauth/authorize?"))
  )
    return denied();
  const flow = nonce() + "." + Buffer.from(returnTo).toString("base64url");
  return redirect(
    "https://" + id + "/session/verify?challenge=" + sign("flow/" + flow),
    [cookie(flowName, flow, 600)],
  );
}
