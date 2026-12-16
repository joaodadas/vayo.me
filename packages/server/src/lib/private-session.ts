import type { auth } from "./auth";

// Only the private Unix-socket entrypoint sets a random proof at startup.
// The public VAYØ deployment keeps its original Better Auth flow.
export function privateSession(req: Request): typeof auth.$Infer.Session | null {
  const key = process.env.VAYO_GATEWAY_PROOF;
  const id = process.env.VAYO_OWNER_ID;
  if (!id || !key || key.length < 48 || req.headers.get("x-vayo-private") !== key) {
    return null;
  }
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 3600_000);
  return {
    user: {
      id, name: process.env.VAYO_OWNER_NAME || id,
      email: process.env.OWNER_LOGIN || "", emailVerified: false,
      image: null, createdAt, updatedAt: createdAt,
    },
    session: {
      id, userId: id, token: "local", createdAt, updatedAt: createdAt, expiresAt,
      ipAddress: null, userAgent: null,
    },
  };
}
