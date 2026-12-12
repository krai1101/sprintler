import "server-only";

import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { postgresConnectionString } from "./connection";
import * as schema from "./schema";

const globalDb = globalThis as typeof globalThis & {
  sprintlerDb?: ReturnType<typeof createDatabase>;
};

function createDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("DATABASE_URL is required.");

  const pool = new Pool({
    connectionString: postgresConnectionString(connectionString, { transactionPool: true }),
    max: 5,
    connectionTimeoutMillis: 5_000,
  });
  pool.on("error", () => console.error("An idle PostgreSQL connection failed."));

  return drizzle(pool, { schema });
}

export function getDatabase() {
  return (globalDb.sprintlerDb ??= createDatabase());
}
