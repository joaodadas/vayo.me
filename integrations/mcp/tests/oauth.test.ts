import assert from "node:assert/strict";
import test from "node:test";
import { createHash, randomBytes } from "node:crypto";

const web = "https://acervo.example",
  issuer = "https://agent.example";
const client_id = "https://chatgpt.com/oauth/client.json",
  redirect_uri = "https://chatgpt.com/connector_platform_oauth_redirect";
Object.assign(process.env, {
  ACERVO_MCP_ORIGIN: issuer,
  VAYO_VERCEL_ORIGIN: web,
  VERCEL: "1",
  VERCEL_ENV: "production",
  VERCEL_PROJECT_ID: "test",
  VAYO_PROTECTED_PROJECT: "test",
  BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
  ACERVO_MCP_DATABASE: JSON.stringify({ ca: "test" }),
});
const q = new URLSearchParams({
  client_id,
  redirect_uri,
  code_challenge_method: "S256",
  scope: "links",
  resource: issuer + "/mcp",
  code_challenge: createHash("sha256")
    .update(randomBytes(32))
    .digest("base64url"),
  state: "return",
  response_type: "code",
});
function request(host: string, path: string, body?: object) {
  return new Request(host + path, {
    method: body ? "POST" : "GET",
    headers: {
      host: new URL(host).host,
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
test("OAuth restringe cliente, retorno, audiência, escopo e PKCE", async () => {
  const { parseGrant, authorize, register } = await import("../src/oauth");
  assert.ok(parseGrant(q));
  for (const [k, v] of Object.entries({
    client_id: "other",
    redirect_uri: "https://other.example",
    resource: web,
    scope: "admin",
    code_challenge_method: "plain",
    code_challenge: "wrong",
  })) {
    const p = new URLSearchParams(q);
    p.set(k, v);
    assert.equal(parseGrant(p), null);
  }
  assert.equal(
    (
      await register(
        request(issuer, "/oauth/register", {
          redirect_uris: ["https://other.example"],
        }),
      )
    ).status,
    400,
  );
  assert.equal(
    (await authorize(request(issuer, "/oauth/authorize?" + q))).status,
    404,
  );
  assert.equal(
    (await authorize(request(web, "/oauth/authorize?" + q))).status,
    200,
  );
  assert.equal(
    (await authorize(request(web, "/oauth/authorize?" + q, {}))).status,
    403,
  );
});
test("o formulário de consentimento mantém a origem e exige a prova da sessão", async () => {
  const { authorize } = await import("../src/oauth");
  const url = web + "/oauth/authorize?" + q;
  const prompt = await authorize(request(web, "/oauth/authorize?" + q));
  assert.equal(prompt.headers.get("referrer-policy"), "same-origin");
  const cookie = prompt.headers.get("set-cookie")!.split(";")[0];
  const proof = (await prompt.text()).match(/name="proof" value="([^"]+)"/)![1];
  const submit = (origin: string, value: string) =>
    authorize(new Request(url, {
      method: "POST",
      headers: { host: new URL(web).host, origin, cookie },
      body: new URLSearchParams({ proof: value, answer: "no" }),
    }));
  assert.equal((await submit("null", proof)).status, 403);
  assert.equal((await submit(web, "invalid")).status, 403);
  const response = await submit(web, proof);
  assert.equal(response.status, 303);
  const dest = new URL(response.headers.get("location")!);
  assert.equal(dest.origin + dest.pathname, redirect_uri);
  assert.equal(dest.searchParams.get("error"), "access_denied");
  assert.equal(dest.searchParams.get("state"), q.get("state"));
  assert.equal(dest.searchParams.has("code"), false);
});
test("o MCP permite descobrir ferramentas sem mostrar dados", async () => {
  const { mcpRequest } = await import("../src/http");
  const call = {
    jsonrpc: "2.0",
    id: 1,
    method: "tools/call",
    params: { name: "consultar_links", arguments: {} },
  };
  assert.equal((await mcpRequest(request(web, "/mcp", call))).status, 404);
  const blocked = await mcpRequest(request(issuer, "/mcp", call));
  assert.equal(blocked.status, 401);
  assert.match(
    blocked.headers.get("WWW-Authenticate") || "",
    /resource_metadata=/,
  );
  const batch = await mcpRequest(request(issuer, "/mcp", [call]));
  assert.equal(batch.status, 400);
  const result = await mcpRequest(
    request(issuer, "/mcp", { jsonrpc: "2.0", id: 1, method: "tools/list" }),
  );
  const tools = (await result.json()).result.tools;
  assert.deepEqual(
    tools.map((t: { name: string }) => t.name),
    ["consultar_links", "salvar_link", "organizar_link"],
  );
  assert.ok(
    tools.every((t: any) => t._meta.securitySchemes[0].type === "oauth2"),
  );
});
