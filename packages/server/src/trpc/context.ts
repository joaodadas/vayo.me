import type { Context as HonoContext } from "hono";
import { auth } from "../lib/auth";
import { privateSession } from "../lib/private-session";

export type CreateContextOptions = {
  context: HonoContext;
};

export async function createContext({ context }: CreateContextOptions) {
  const session = privateSession(context.req.raw) ?? await auth.api.getSession({
    headers: context.req.raw.headers,
  });
  return {
    session,
  };
}

export type Context = Awaited<ReturnType<typeof createContext>>;
