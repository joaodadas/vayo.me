import { createHash, createHmac, randomBytes } from "node:crypto";
import { connect } from "./store";
import type { Pool, PoolClient } from "pg";

export const web = process.env.VAYO_VERCEL_ORIGIN || "";
export const issuer = process.env.ACERVO_MCP_ORIGIN || "";
export const audience = issuer + "/mcp";
const scope = "links";
const cimd = "https://chatgpt.com/oauth/client.json";
const callback = "https://chatgpt.com/connector_platform_oauth_redirect";
const digest = (s: string) =>
  createHash("sha256").update(s).digest("base64url");
const fresh = () => randomBytes(32).toString("base64url");
const sign = (s: string) =>
  createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
    .update("acervo/oauth/" + s)
    .digest("base64url");
let pool: Pool | undefined;
export const database = () => (pool ??= connect());

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};
export function json(
  data: unknown,
  status = 200,
  extra: Record<string, string> = {},
) {
  return Response.json(data, { status, headers: { ...headers, ...extra } });
}
const fail = (error = "invalid_request", status = 400) =>
  json({ error }, status);
export function rightHost(req: Request, origin: string) {
  return (
    !!origin &&
    origin === "https://" + req.headers.get("host") &&
    new URL(req.url).hostname === new URL(origin).hostname &&
    !!web &&
    !!issuer &&
    web !== issuer &&
    process.env.VERCEL === "1" &&
    process.env.VERCEL_ENV === "production" &&
    !!process.env.VAYO_PROTECTED_PROJECT &&
    process.env.VERCEL_PROJECT_ID === process.env.VAYO_PROTECTED_PROJECT &&
    !!process.env.ACERVO_MCP_DATABASE &&
    !!process.env.BETTER_AUTH_SECRET
  );
}
export function protectedResource(req: Request) {
  if (!rightHost(req, issuer)) return fail("not_found", 404);
  return json({
    resource: audience,
    resource_name: "Acervo",
    authorization_servers: [issuer],
    scopes_supported: [scope],
    bearer_methods_supported: ["header"],
  });
}
export function metadata(req: Request) {
  if (!rightHost(req, issuer)) return fail("not_found", 404);
  return json({
    issuer,
    authorization_endpoint: web + "/oauth/authorize",
    token_endpoint: issuer + "/oauth/token",
    registration_endpoint: issuer + "/oauth/register",
    client_id_metadata_document_supported: true,
    authorization_response_iss_parameter_supported: true,
    token_endpoint_auth_methods_supported: ["none"],
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    scopes_supported: [scope],
  });
}
function validRedirect(uri: string) {
  return (
    uri === callback ||
    /^https:\/\/chatgpt\.com\/connector\/oauth\/[A-Za-z0-9_-]{8,160}$/.test(uri)
  );
}
function validClient(id: string, uri: string) {
  return (
    validRedirect(uri) &&
    ((id === cimd && uri === callback) || id === "acv_" + sign(uri))
  );
}
export async function register(req: Request) {
  if (!rightHost(req, issuer)) return fail("not_found", 404);
  const d = await req.json().catch(() => null);
  if (
    !Array.isArray(d?.redirect_uris) ||
    d.redirect_uris.length !== 1 ||
    typeof d.redirect_uris[0] !== "string" ||
    !validRedirect(d.redirect_uris[0])
  )
    return fail("invalid_redirect_uri");
  const uri = d.redirect_uris[0];
  return json(
    {
      client_id: "acv_" + sign(uri),
      client_name: "ChatGPT",
      redirect_uris: [uri],
      response_types: ["code"],
      grant_types: ["authorization_code", "refresh_token"],
      token_endpoint_auth_method: "none",
      scope,
    },
    201,
  );
}
export function parseGrant(p: URLSearchParams) {
  const client = p.get("client_id") || "",
    uri = p.get("redirect_uri") || "",
    challenge = p.get("code_challenge") || "",
    state = p.get("state") || "";
  if (
    !validClient(client, uri) ||
    p.get("response_type") !== "code" ||
    !state ||
    state.length > 4096 ||
    p.get("code_challenge_method") !== "S256" ||
    !/^[a-zA-Z0-9_-]{43}$/.test(challenge)
  )
    return null;
  if (p.has("resource") && p.get("resource") !== audience) return null;
  if (
    (p.get("scope") || scope)
      .split(" ")
      .some((s) => s !== scope && s !== "offline_access")
  )
    return null;
  return { client, uri, challenge, state };
}
export async function authorize(req: Request) {
  if (!rightHost(req, web)) return fail("not_found", 404);
  const url = new URL(req.url),
    grant = parseGrant(url.searchParams);
  if (!grant) return fail();
  const cookie = "__Host-acervo-consent";
  if (req.method === "GET") {
    const nonce = fresh(),
      proof = sign(nonce + url.search);
    return new Response(
      `<!DOCTYPE html><html lang="pt-BR"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Conectar Acervo</title>
<style>body{font:17px/1.5 system-ui;color:#191919;max-width:30em;margin:12vh auto;padding:0 24px}h1{font-size:1.6em}button{padding:.8em 1.25em;margin:.5em .5em 0 0;border-radius:10px;border:0;font:inherit;cursor:pointer}button:first-of-type{color:white;background:#171717}</style>
<h1>Conectar o ChatGPT ao Acervo?</h1><p>O ChatGPT poderá consultar os links e pastas da coleção, salvar links, criar pastas e editar ou mover os itens. Não poderá excluir links nem fazer compras.</p>
<form method="post"><input type="hidden" name="proof" value="${proof}"><button name="answer" value="yes">Autorizar ChatGPT</button><button name="answer" value="no">Cancelar</button></form></html>`,
      {
        headers: {
          ...headers,
          "Content-Type": "text/html; charset=utf-8",
          // A no-referrer form POST can send Origin: null. Keep the origin
          // for our own POST, without sending the query to an external site.
          "Referrer-Policy": "same-origin",
          "Content-Security-Policy":
            "default-src 'none'; base-uri 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
          "Set-Cookie":
            cookie +
            "=" +
            nonce +
            "; Max-Age=300; HttpOnly; Secure; SameSite=Lax; Path=/",
        },
      },
    );
  }
  const nonce = req.headers
    .get("cookie")
    ?.split(/;\s*/)
    .find((x) => x.startsWith(cookie + "="))
    ?.slice(cookie.length + 1);
  if (!nonce || req.headers.get("origin") !== web) {
    console.warn("Consent rejected", !nonce ? "cookie" : "origin");
    return fail("access_denied", 403);
  }
  const body = new URLSearchParams(await req.text());
  if (body.get("proof") !== sign(nonce + url.search)) {
    console.warn("Consent rejected", "proof");
    return fail("access_denied", 403);
  }
  const redirect = new URL(grant.uri);
  redirect.searchParams.set("iss", issuer);
  redirect.searchParams.set("state", grant.state);
  if (body.get("answer") === "yes") {
    const code = fresh();
    await database().query(
      "insert into vayo_joao.mcp_grant(digest,kind,client_id,redirect_uri,challenge,resource,scope,expires_at) values($1,'code',$2,$3,$4,$5,$6,now()+interval '90 seconds')",
      [digest(code), grant.client, grant.uri, grant.challenge, audience, scope],
    );
    redirect.searchParams.set("code", code);
  } else redirect.searchParams.set("error", "access_denied");
  return new Response(null, {
    status: 303,
    headers: {
      ...headers,
      Location: redirect.href,
      "Set-Cookie":
        cookie + "=; Max-Age=0; HttpOnly; Secure; SameSite=Lax; Path=/",
    },
  });
}

type Grant = {
  client_id: string;
  redirect_uri: string;
  challenge: string | null;
};
async function issue(conn: PoolClient, g: Grant) {
  const access = fresh(),
    refresh = fresh();
  await conn.query(
    "insert into vayo_joao.mcp_grant(digest,kind,client_id,redirect_uri,resource,scope,expires_at) values ($1,'access',$3,$4,$5,$6,now()+interval '1 hour'),($2,'refresh',$3,$4,$5,$6,now()+interval '90 days')",
    [
      digest(access),
      digest(refresh),
      g.client_id,
      g.redirect_uri,
      audience,
      scope,
    ],
  );
  return json({
    access_token: access,
    refresh_token: refresh,
    token_type: "Bearer",
    expires_in: 3600,
    scope,
  });
}
export async function token(req: Request) {
  if (!rightHost(req, issuer)) return fail("not_found", 404);
  if (
    !req.headers
      .get("content-type")
      ?.startsWith("application/x-www-form-urlencoded")
  )
    return fail();
  const body = new URLSearchParams(await req.text());
  const type = body.get("grant_type"),
    client = body.get("client_id"),
    verifier = body.get("code_verifier") || "";
  const kind =
    type === "authorization_code"
      ? "code"
      : type === "refresh_token"
        ? "refresh"
        : null;
  if (!kind) return fail("unsupported_grant_type");
  const key = body.get(kind === "code" ? "code" : "refresh_token");
  if (
    !client ||
    !key ||
    key.length !== 43 ||
    (body.has("resource") && body.get("resource") !== audience)
  )
    return fail("invalid_grant");
  const c = await database().connect();
  try {
    await c.query("begin");
    const { rows } = await c.query<Grant>(
      "delete from vayo_joao.mcp_grant where digest=$1 and kind=$2 and client_id=$3 and resource=$4 and scope=$5 and expires_at>now() returning client_id,redirect_uri,challenge",
      [digest(key), kind, client, audience, scope],
    );
    const g = rows[0];
    if (
      !g ||
      !validClient(client, g.redirect_uri) ||
      (kind === "code" &&
        (g.redirect_uri !== body.get("redirect_uri") ||
          !/^[A-Za-z0-9._~-]{43,128}$/.test(verifier) ||
          digest(verifier) !== g.challenge))
    ) {
      await c.query("rollback");
      return fail("invalid_grant");
    }
    const response = await issue(c, g);
    await c.query("delete from vayo_joao.mcp_grant where expires_at<=now()");
    await c.query("commit");
    return response;
  } catch {
    await c.query("rollback").catch(() => {});
    return fail("server_error", 500);
  } finally {
    c.release();
  }
}
export async function authorized(req: Request) {
  const key = req.headers
    .get("authorization")
    ?.match(/^Bearer ([A-Za-z0-9_-]{43})$/i)?.[1];
  if (!key) return false;
  const result = await database().query(
    "select 1 from vayo_joao.mcp_grant where digest=$1 and kind='access' and resource=$2 and scope=$3 and expires_at>now()",
    [digest(key), audience, scope],
  );
  return result.rowCount === 1;
}
