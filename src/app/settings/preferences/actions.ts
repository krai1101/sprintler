"use server";

import { cookies } from "next/headers";
import { signInPreference, spaceViewPreference } from "@/lib/preferences";
import { preferenceCookies } from "@/server/preferences";
import { getSession } from "@/server/session";

export async function savePreference(key: "signIn" | "spaceView", value: string) {
  if (key !== "signIn" && key !== "spaceView") return false;
  const schema = key === "signIn" ? signInPreference : spaceViewPreference;
  if (!schema.safeParse(value).success || !await getSession()) return false;
  (await cookies()).set(preferenceCookies[key], value, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  return true;
}
