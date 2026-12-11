import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { AwsClient } from "aws4fetch";
import sharp from "sharp";
import { maxProfilePictureBytes, profilePictureMimeTypes } from "@/lib/profile";
import { ApiError } from "./api";

const mimeType = "image/webp";
const imagePath = "/api/profile/picture";
const imageReference = /^\/api\/profile\/picture\?v=([a-f0-9-]{36})$/;

export function profilePicturesConfigured() {
  return Boolean(process.env.R2_ENDPOINT && process.env.R2_BUCKET_NAME && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);
}

export function uploadedPicture(image: string | null) {
  return image ? imageReference.exec(image)?.[1] : undefined;
}

export function profilePicturePath(version: string) {
  return imagePath + "?v=" + version;
}

function pictureObject(userId: string, version: string) {
  const { R2_ENDPOINT, R2_BUCKET_NAME, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ENDPOINT || !R2_BUCKET_NAME || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) {
    throw new ApiError(503, "Profile picture storage is unavailable.");
  }
  const folder = createHash("sha256").update(userId).digest("hex");
  const url = new URL(`/${encodeURIComponent(R2_BUCKET_NAME)}/profile-pictures/${folder}/${version}.webp`, R2_ENDPOINT);
  const client = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, region: "auto", service: "s3" });
  return { client, url };
}

async function readPicture(request: Request) {
  const contentType = request.headers.get("content-type");
  if (!profilePictureMimeTypes.some((type) => type === contentType)) throw new ApiError(415, "Choose a JPEG, PNG, or WebP image.");
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError(400, "Choose a profile picture.");
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxProfilePictureBytes) {
        await reader.cancel();
        throw new ApiError(413, "Choose an image smaller than 2 MB.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  try {
    const image = sharp(Buffer.concat(chunks), { limitInputPixels: 16_777_216 });
    const { format } = await image.metadata();
    if (!format || !["jpeg", "png", "webp"].includes(format)) throw new Error("Unsupported image format.");
    return await image.autoOrient().resize(256, 256, { fit: "cover" }).webp({ quality: 85 }).toBuffer();
  } catch {
    throw new ApiError(400, "Choose a valid JPEG, PNG, or WebP image.");
  }
}

export async function uploadProfilePicture(userId: string, request: Request) {
  const bytes = await readPicture(request);
  const version = randomUUID();
  const { client, url } = pictureObject(userId, version);
  const response = await client.fetch(url, { method: "PUT", body: new Uint8Array(bytes), headers: { "Content-Type": mimeType } });
  if (!response.ok) throw new ApiError(502, "Could not upload your picture. Try again.");
  return profilePicturePath(version);
}

export async function downloadProfilePicture(userId: string, version: string) {
  const { client, url } = pictureObject(userId, version);
  const response = await client.fetch(url);
  if (!response.ok || !response.body) throw new ApiError(response.status === 404 ? 404 : 502, "Could not load your picture.");
  return new Response(response.body, { headers: { "Content-Type": mimeType, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}

export async function deleteProfilePicture(userId: string, image: string | null) {
  const version = uploadedPicture(image);
  if (!version) return;
  try {
    const { client, url } = pictureObject(userId, version);
    const response = await client.fetch(url, { method: "DELETE" });
    if (!response.ok && response.status !== 404) console.error("Could not clean up a replaced profile picture.");
  } catch {
    console.error("Could not clean up a replaced profile picture.");
  }
}
