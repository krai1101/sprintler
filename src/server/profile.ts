import "server-only";

import { eq } from "drizzle-orm";
import { z } from "zod";
import { demoAccountLocked, demoUserId } from "@/lib/demo-account";
import { usernamePattern } from "@/lib/profile";
import { ApiError } from "./api";
import { getDatabase } from "./db";
import { user } from "./db/schema";

const profileFields = { name: user.name, email: user.email, image: user.image, jobTitle: user.jobTitle, username: user.username };

export const profileInput = z.object({
  name: z.string().trim().min(1, "Enter your full name.").max(80),
  jobTitle: z.string().trim().max(80),
  username: z.string().trim().toLowerCase().refine((value) => !value || usernamePattern.test(value),
    "Use 2–32 letters, numbers, or underscores for your username."),
}).strict();

export async function readProfile(userId: string) {
  const [profile] = await getDatabase().select(profileFields).from(user).where(eq(user.id, userId));
  if (!profile) throw new ApiError(404, "Profile not found.");
  return profile;
}

export function requireProfileWrite(userId: string) {
  if (userId === demoUserId) throw new ApiError(403, demoAccountLocked);
}

export async function updateProfile(userId: string, input: z.infer<typeof profileInput>) {
  requireProfileWrite(userId);
  try {
    const [profile] = await getDatabase().update(user)
      .set({ ...input, username: input.username || null, updatedAt: new Date() })
      .where(eq(user.id, userId)).returning(profileFields);
    if (!profile) throw new ApiError(404, "Profile not found.");
    return profile;
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined;
    if (cause && typeof cause === "object" && "constraint" in cause && cause.constraint === "user_username_unique") {
      throw new ApiError(409, "This username is already taken.");
    }
    throw error;
  }
}

export function setProfilePicture(userId: string, image: string | null) {
  requireProfileWrite(userId);
  return getDatabase().transaction(async (tx) => {
    const [previous] = await tx.select({ image: user.image }).from(user).where(eq(user.id, userId)).for("update");
    if (!previous) throw new ApiError(404, "Profile not found.");
    await tx.update(user).set({ image, updatedAt: new Date() }).where(eq(user.id, userId));
    return previous.image;
  });
}
