import type { PoolClient } from "pg";
import { readFileSync } from "node:fs";
import { Pool } from "pg";
import {
  create,
  edit,
  filters,
  normalize,
  inferFolder,
  suggestTitle,
  InputError,
  type Folder,
  type Item,
} from "./model";
import type { z } from "zod";

export function connect() {
  const { ca, ...conf } = JSON.parse(
    process.env.ACERVO_MCP_DATABASE ??
      readFileSync(process.env.CREDENTIALS_DIRECTORY + "/database", "utf8"),
  );
  const pool = new Pool({
    ...conf,
    max: 2,
    allowExitOnIdle: true,
    connectionTimeoutMillis: 9000,
    idleTimeoutMillis: 60000,
    ssl: {
      ca: ca || readFileSync("supabase-ca.crt", "utf8"),
      rejectUnauthorized: true,
    },
  });
  pool.on("error", () =>
    console.error("Falha de conexão inativa com o banco."),
  );
  return pool;
}
const select =
  'select i.id,i.title,i.url,f.name as folder,coalesce(i.description,\'\') as note,i.price_cents as "priceCents",i.state,i.favorite,i.source,i.created_at as "createdAt" from vayo_joao.item i join vayo_joao.folder f on f.id=i.folder_id';
async function folderId(c: PoolClient, name: string) {
  const sql = "select id from vayo_joao.folder where lower(name)=lower($1)";
  const existing = await c.query(sql, [name]);
  if (existing.rows.length) return existing.rows[0].id;
  await c.query(
    "insert into vayo_joao.folder(name) values($1) on conflict do nothing",
    [name],
  );
  return (await c.query(sql, [name])).rows[0].id;
}
export class Store {
  constructor(public c: PoolClient) {}
  async folders(): Promise<Folder[]> {
    return (
      await this.c.query(
        "select f.name,count(i.id)::int as count from vayo_joao.folder f left join vayo_joao.item i on i.folder_id=f.id and i.state='quero' group by f.id order by count(i.id) desc,f.created_at,f.name",
      )
    ).rows;
  }
  async list(args: z.input<typeof filters>) {
    const f = filters.parse(args);
    const result = await this.c.query<Item>(
      select +
        " where ($1::text is null or lower(f.name)=lower($1)) and ($2::text is null or i.state=$2) and ($3::boolean is null or i.favorite=$3) and strpos(lower(concat_ws(' ',i.title,i.url,i.description,f.name)),lower($4::text))>0 order by i.created_at desc,i.id limit $5 offset $6",
      [f.folder, f.state, f.favorite, f.q || "", f.limit ?? 30, f.offset ?? 0],
    );
    return result.rows;
  }
  async save(input: unknown, source: "milo" | "web") {
    const data = create.parse(input),
      url = normalize(data.url);
    await this.c.query(
      "select pg_advisory_xact_lock(hashtextextended($1,42))",
      [url],
    );
    const old = (await this.c.query<Item>(select + " where i.url=$1", [url]))
      .rows[0];
    if (old) return { added: false, item: old };
    const title = data.title || suggestTitle(url);
    const folder = await folderId(
      this.c,
      data.folder || inferFolder([title, url, data.note].join(" ")),
    );
    const saved = await this.c.query(
      "insert into vayo_joao.item(folder_id,title,url,description,price_cents,favorite,source) values($1,$2,$3,$4,$5,$6,$7) returning id",
      [
        folder,
        title,
        url,
        data.note || "",
        data.priceCents,
        data.favorite ?? false,
        source,
      ],
    );
    return { added: true, item: await this.read(saved.rows[0].id) };
  }
  async read(id: string, lock = false) {
    const item = (
      await this.c.query<Item>(
        select + " where i.id=$1" + (lock ? " for update of i" : ""),
        [id],
      )
    ).rows[0];
    if (!item) throw new InputError("Esse link não está na coleção.");
    return item;
  }
  async update(input: unknown) {
    const data = edit.parse(input);
    if (Object.keys(data).length < 2)
      throw new InputError("Escolha a alteração.");
    const original = await this.read(data.id, true);
    const next = {
      ...original,
      ...Object.fromEntries(
        Object.entries(data).filter(([, v]) => v !== undefined),
      ),
    };
    const folder = await folderId(this.c, next.folder);
    await this.c.query(
      "update vayo_joao.item set folder_id=$1,title=$2,description=$3,price_cents=$4,favorite=$5,state=$6,updated_at=now() where id=$7",
      [
        folder,
        next.title,
        next.note,
        next.priceCents,
        next.favorite,
        next.state,
        data.id,
      ],
    );
    return this.read(data.id);
  }
}
export async function transaction<T>(
  pool: Pool,
  fn: (s: Store) => Promise<T>,
  test = false,
) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const result = await fn(new Store(c));
    await c.query(test ? "rollback" : "commit");
    return result;
  } catch (e) {
    await c.query("rollback").catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}
