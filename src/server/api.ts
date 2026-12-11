import "server-only";

import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { getAuth } from "./auth";

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
  }
}

export const idSchema = z.uuid();
export const accountEmailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email("Enter a valid email address."));

export function idParam(value: string) {
  const parsed = idSchema.safeParse(value);
  if (!parsed.success) throw new ApiError(404, "Not found.");
  return parsed.data;
}

export async function apiUser(request: Request) {
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    const appUrl = process.env.BETTER_AUTH_URL;
    if (origin && (!appUrl || origin !== new URL(appUrl).origin)) {
      throw new ApiError(403, "Request origin is not allowed.");
    }
  }
  const headers = request.headers;
  const session = await getAuth().api.getSession({ headers });
  if (!session) throw new ApiError(401, "Sign in to continue.");
  return session.user;
}

export async function jsonInput<T>(request: Request, schema: z.ZodType<T>, maxBytes = 24_000) {
  if (request.headers.get("content-type")?.split(";")[0]?.trim() !== "application/json") {
    throw new ApiError(415, "Send a JSON request.");
  }
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Request body is required.");
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel();
        throw new ApiError(413, "Request is too large.");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    reader.releaseLock();
  }
  let input: unknown;
  try {
    input = JSON.parse(text);
  } catch {
    throw new ApiError(400, "Send valid JSON.");
  }
  const parsed = schema.safeParse(input);
  if (!parsed.success) throw new ApiError(400, parsed.error.issues[0]?.message ?? "Invalid request.");
  return parsed.data;
}

export function apiJson(data: unknown, status = 200) {
  return Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function apiResponse(action: () => Promise<Response>) {
  try {
    return await action();
  } catch (error) {
    if (error instanceof ApiError) return apiJson({ error: error.message }, error.status);
    unstable_rethrow(error);
    console.error("Sprintler API request failed.", error instanceof Error ? error.name : "unknown");
    return apiJson({ error: "Could not complete the request. Try again." }, 500);
  }
}
