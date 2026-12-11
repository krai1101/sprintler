export async function apiRequest<T>(path: string, options: {
  method?: string;
  json?: unknown;
  signal?: AbortSignal;
} = {}): Promise<T> {
  const response = await fetch(path, {
    method: options.method,
    signal: options.signal,
    headers: options.json === undefined ? undefined : { "Content-Type": "application/json" },
    body: options.json === undefined ? undefined : JSON.stringify(options.json),
    cache: "no-store",
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof body?.error === "string" ? body.error : "Could not complete the request. Try again.");
  return body as T;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : "Could not complete the request. Try again.";
}
