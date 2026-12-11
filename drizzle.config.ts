import { loadEnvConfig } from "@next/env";
import { defineConfig } from "drizzle-kit";
import { postgresConnectionString } from "./src/server/db/connection";

loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");

const connectionString = process.env.DATABASE_MIGRATION_URL || process.env.DATABASE_URL;

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
  migrations: { schema: "sprintler_migrations" },
  schemaFilter: ["sprintler"],
  ...(connectionString ? { dbCredentials: { url: postgresConnectionString(connectionString) } } : {}),
});
