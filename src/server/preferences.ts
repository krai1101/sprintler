import "server-only";
import { cookies } from "next/headers";
import { signInPreference, spaceViewPreference, type Preferences } from "@/lib/preferences";

export const preferenceCookies = {
  signIn: "sprintler-sign-in-view",
  spaceView: "sprintler-space-view",
};

export async function readPreferences(): Promise<Preferences> {
  const store = await cookies();
  return {
    signIn: signInPreference.safeParse(store.get(preferenceCookies.signIn)?.value).data ?? "auto",
    spaceView: spaceViewPreference.safeParse(store.get(preferenceCookies.spaceView)?.value).data ?? "auto",
  };
}
