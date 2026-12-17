import { teamLogin } from "../../../packages/server/src/lib/team";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import test from "node:test";
import {
  privateSession,
  protectedDeployment,
} from "../../../packages/server/src/lib/private-session";

test("limites do projeto protegido e da entrada local", () => {
  const origin = "https://vayo.example";
  let cookie = "";
  const request = (method: string, from?: string, host = "vayo.example") =>
    new Request(origin + "/api/trpc", {
      method,
      headers: { cookie, host, ...(from ? { origin: from } : {}) },
    });
  const settings = {
    VERCEL_URL: "example-unique.vercel.app",
    ACERVO_MCP_ORIGIN: "https://mcp.example",
    BETTER_AUTH_SECRET: randomBytes(32).toString("hex"),
    VAYO_OWNER_ID: "owner",
    VAYO_VERCEL_ORIGIN: origin,
    VAYO_PROTECTED_PROJECT: "test",
    VERCEL_PROJECT_ID: "test",
    VERCEL_ENV: "production",
    VERCEL: "1",
  };
  const before = new Map(Object.keys(settings).map((k) => [k, process.env[k]]));
  try {
    Object.assign(process.env, settings);
    assert.equal(privateSession(request("GET")), null);
    const browser = (url: string, cookie = "") =>
      new Request(url, { headers: { host: new URL(url).host, cookie } });
    const start = teamLogin(browser(origin + "/session/start"));
    const challenge = start.headers.get("location")!;
    assert.equal(new URL(challenge).host, settings.VERCEL_URL);
    assert.equal(
      teamLogin(browser(challenge.replace(settings.VERCEL_URL, "vayo.example")))
        .status,
      403,
    );
    const verified = teamLogin(browser(challenge));
    const finish = verified.headers.get("location")!;
    assert.equal(teamLogin(browser(finish)).status, 403);
    const signed = teamLogin(
      browser(finish, start.headers.getSetCookie()[0].split(";")[0]),
    );
    assert.equal(signed.headers.get("location"), origin + "/bookmarks");
    const session = signed.headers.getSetCookie()[1].split(";")[0];
    cookie = session + "tampered";
    assert.equal(privateSession(request("GET")), null);
    cookie = session;
    assert.equal(privateSession(request("GET"))?.user.id, "owner");
    assert.ok(protectedDeployment(request("POST", origin)));
    assert.ok(!protectedDeployment(request("GET", undefined, "other.example")));
    assert.ok(!protectedDeployment(request("POST")));
    assert.ok(!protectedDeployment(request("POST", "https://other.example")));
    assert.ok(!protectedDeployment(request("GET", "https://other.example")));
    process.env.VERCEL_ENV = "preview";
    assert.equal(privateSession(request("GET")), null);
    process.env.VERCEL_ENV = "production";
    process.env.VERCEL_PROJECT_ID = "other";
    assert.equal(privateSession(request("GET")), null);
    delete process.env.VAYO_VERCEL_ORIGIN;
    assert.equal(privateSession(request("GET")), null);
  } finally {
    for (const [key, value] of before) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
