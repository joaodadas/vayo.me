import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

function connection() {
  const config = process.env.VAYO_DATABASE;
  if (!config) return process.env.DATABASE_URL || "";
  const { host, port, user, password, database, ca } = JSON.parse(config);
  return new Pool({
    host, port, user, password, database,
    ssl: { ca, rejectUnauthorized: true },
    max: 2,
    idleTimeoutMillis: 10000,
    connectionTimeoutMillis: 8000,
    allowExitOnIdle: true,
  });
}

export const db = drizzle(connection(), { schema });
