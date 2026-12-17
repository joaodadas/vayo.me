import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { authorized, database, issuer, json, rightHost } from "./oauth";
import { makeServer } from "./server";

const discovery = new Set([
  "initialize",
  "ping",
  "notifications/initialized",
  "tools/list",
  "resources/list",
  "resources/templates/list",
  "prompts/list",
]);
export async function mcpRequest(req: Request) {
  if (!rightHost(req, issuer)) return json({ error: "not_found" }, 404);
  const origin = req.headers.get("origin");
  if (origin && origin !== issuer && origin !== "https://chatgpt.com")
    return json({ error: "invalid_origin" }, 403);
  if (req.method !== "POST")
    return json({ error: "method_not_allowed" }, 405, { Allow: "POST" });
  if (Number(req.headers.get("content-length")) > 131072)
    return json({ error: "too_large" }, 413);
  const msg = await req.json().catch(() => null);
  if (!msg || Array.isArray(msg) || typeof msg.method !== "string")
    return json({ error: "invalid_request" }, 400);
  if (!discovery.has(msg.method) && !(await authorized(req))) {
    const challenge =
      'Bearer resource_metadata="' +
      issuer +
      '/.well-known/oauth-protected-resource/mcp", scope="links"';
    return json({ error: "invalid_token" }, 401, {
      "WWW-Authenticate": challenge,
    });
  }
  const server = makeServer(database(), false, true);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });
  try {
    await server.connect(transport);
    const r = await transport.handleRequest(req, { parsedBody: msg });
    r.headers.set("Cache-Control", "no-store");
    return r;
  } finally {
    await server.close();
  }
}
