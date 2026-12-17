import { validSession } from "./team";
import type { auth } from "./auth";

// Browser APIs require a server-signed session and a same-origin request.
export function protectedDeployment(req: Request): boolean {
  const origin = process.env.VAYO_VERCEL_ORIGIN;
  if (
    !origin ||
    process.env.VERCEL !== "1" ||
    process.env.VERCEL_ENV !== "production"
  ) {
    return false;
  }
  if (
    process.env.VERCEL_PROJECT_ID !== process.env.VAYO_PROTECTED_PROJECT ||
    !process.env.VAYO_PROTECTED_PROJECT
  )
    return false;
  if (origin === process.env.ACERVO_MCP_ORIGIN) return false;
  if (
    origin !== "https://" + req.headers.get("host") ||
    new URL(req.url).origin !== origin
  )
    return false;
  if (!validSession(req)) return false;
  const from = req.headers.get("origin");
  if (from && from !== origin) return false;
  return (
    req.method === "GET" ||
    req.method === "HEAD" ||
    (req.method === "POST" && from === origin)
  );
}

export function privateSession(
  req: Request,
): typeof auth.$Infer.Session | null {
  const key = process.env.VAYO_GATEWAY_PROOF;
  const id = process.env.VAYO_OWNER_ID;
  const trusted = process.env.VAYO_VERCEL_ORIGIN
    ? protectedDeployment(req)
    : key && key.length >= 48 && req.headers.get("x-vayo-private") === key;
  if (!id || !trusted) {
    return null;
  }
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 3600_000);
  return {
    user: {
      id,
      name: process.env.VAYO_OWNER_NAME || id,
      email: process.env.OWNER_LOGIN || "",
      emailVerified: false,
      image: null,
      createdAt,
      updatedAt: createdAt,
    },
    session: {
      id,
      userId: id,
      token: "local",
      createdAt,
      updatedAt: createdAt,
      expiresAt,
      ipAddress: null,
      userAgent: null,
    },
  };
}
