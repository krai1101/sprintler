import { resolve } from "node:path";

export function postgresConnectionString(connectionString: string, { transactionPool = false } = {}) {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("The database connection URL is invalid.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const sharedPooler = /\.pooler\.supabase\.com$/i.test(url.hostname);
  const supabase = sharedPooler || /^db\.[a-z0-9-]+\.supabase\.co$/i.test(url.hostname);

  if (supabase) {
    if (transactionPool && sharedPooler && (!url.port || url.port === "5432")) {
      url.port = "6543";
    }
    url.searchParams.set("sslmode", "verify-full");
    if (!url.searchParams.has("sslrootcert")) {
      url.searchParams.set("sslrootcert", resolve("certs/supabase-root.crt"));
    }
  } else if (!local && !url.searchParams.has("sslmode")) {
    url.searchParams.set("sslmode", "verify-full");
  }

  return url.toString();
}
