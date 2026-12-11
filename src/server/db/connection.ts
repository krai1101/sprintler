import { resolve } from "node:path";

export function postgresConnectionString(connectionString: string) {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    throw new Error("The database connection URL is invalid.");
  }
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const supabase = /\.pooler\.supabase\.com$|^db\.[a-z0-9-]+\.supabase\.co$/i.test(url.hostname);

  if (supabase) {
    url.searchParams.set("sslmode", "verify-full");
    if (!url.searchParams.has("sslrootcert")) {
      url.searchParams.set("sslrootcert", resolve("certs/supabase-root.crt"));
    }
  } else if (!local && !url.searchParams.has("sslmode")) {
    url.searchParams.set("sslmode", "verify-full");
  }

  return url.toString();
}
