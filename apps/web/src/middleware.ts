import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

export function middleware(request: NextRequest) {
  // The public connector hostname has no website, media proxy or web API.
  const origin = "https://" + request.headers.get("host");
  if (
    process.env.ACERVO_MCP_ORIGIN &&
    origin === process.env.ACERVO_MCP_ORIGIN
  ) {
    const paths = [
      "/mcp",
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/mcp",
      "/.well-known/oauth-authorization-server",
      "/oauth/token",
      "/oauth/register",
    ];
    if (!paths.includes(request.nextUrl.pathname))
      return new NextResponse(null, { status: 404 });
    return NextResponse.next();
  }
  const site = process.env.VAYO_VERCEL_ORIGIN;
  if (
    site &&
    request.nextUrl.pathname === "/session/verify" &&
    request.headers.get("host") === process.env.VERCEL_URL
  )
    return NextResponse.next();
  if (site && origin === site && process.env.VERCEL_ENV === "production") {
    if (
      request.nextUrl.pathname === "/" ||
      (request.nextUrl.pathname === "/bookmarks" &&
        !request.cookies.get("__Host-acervo-session"))
    ) {
      return NextResponse.redirect(site + "/session/start");
    }
    return NextResponse.next();
  }
  if (site && origin !== site && process.env.VERCEL_ENV === "production") {
    if (request.method !== "GET")
      return new NextResponse(null, { status: 403 });
    return NextResponse.redirect(site + "/bookmarks");
  }
  const sessionCookie =
    request.cookies.get("better-auth.session_token") ||
    request.cookies.get("__Secure-better-auth.session_token");

  if (sessionCookie && request.nextUrl.pathname === "/") {
    return NextResponse.redirect(new URL("/bookmarks", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/:path*"],
};
