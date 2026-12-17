import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { makeServer } from "./server";
import { connect, Store, transaction } from "./store";
const pool = connect();
const rollback = process.argv[2] === "test-mcp";
async function mcp() {
  await makeServer(pool, rollback).connect(new StdioServerTransport());
}
async function test() {
  await transaction(
    pool,
    async (s) => {
      const url = "https://example.org/monitor-4k-test-" + crypto.randomUUID();
      const first = await s.save(
        { url: url + "?utm_source=teste", priceCents: 19900 },
        "milo",
      );
      if (!first.added || first.item.folder !== "Tecnologia")
        throw Error("classification");
      const dup = await s.save({ url }, "web");
      if (dup.added || dup.item.id !== first.item.id) throw Error("dedupe");
      const changed = await s.update({
        id: first.item.id,
        folder: "Pasta de teste",
        favorite: true,
        state: "comprei",
        note: "Teste",
      });
      if (
        changed.priceCents !== 19900 ||
        !changed.favorite ||
        changed.folder !== "Pasta de teste"
      )
        throw Error("edit");
      const hits = await s.list({ q: url, state: "comprei" });
      if (hits.length !== 1 || hits[0].id !== changed.id) throw Error("list");
    },
    true,
  );
  await pool.end();
  console.log(
    "PostgreSQL: insert, categoria, deduplicação, edição, busca e rollback OK",
  );
}
const mode = process.argv[2];
if (mode === "mcp" || rollback)
  mcp().catch(() => {
    console.error("Falha no MCP");
    process.exit(1);
  });
else if (mode === "test")
  test().catch((e) => {
    console.error("test failure", e.code || e.message?.slice(0, 90));
    process.exit(1);
  });
else process.exit(1);
