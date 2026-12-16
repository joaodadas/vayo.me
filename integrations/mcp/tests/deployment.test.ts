import assert from "node:assert/strict";
import test from "node:test";
import { privateSession, protectedDeployment } from "../../../packages/server/src/lib/private-session";

test("limites do projeto protegido e da entrada local", () => {
  const origin = "https://vayo.example";
  const request = (method: string, from?: string, host = "vayo.example") =>
    new Request(origin + "/api/trpc", {
      method,
      headers: { host, ...(from ? { origin: from } : {}) },
    });
  const settings = {
    VAYO_OWNER_ID: "owner",
    VAYO_VERCEL_ORIGIN: origin,
    VAYO_PROTECTED_PROJECT: "test",
    VERCEL_PROJECT_ID: "test",
    VERCEL_ENV: "production",
    VERCEL: "1",
  };
  const before = new Map(Object.keys(settings).map(k => [k, process.env[k]]));
  try {
    Object.assign(process.env, settings);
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
