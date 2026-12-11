import "server-only";

import { betterAuth } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { after } from "next/server";
import { maximumPasswordLength, minimumPasswordLength } from "@/lib/auth-policy";
import { getDatabase } from "./db";
import { emailConfigured, sendEmail } from "./email";

function sendAuthEmail(to: string, subject: string, text: string) {
  after(async () => {
    try { await sendEmail(to, subject, text); }
    catch { console.error("A Sprintler authentication email could not be delivered."); }
  });
}

function createAuth() {
  const secret = process.env.BETTER_AUTH_SECRET;
  const baseURL = process.env.BETTER_AUTH_URL;

  if (!secret || secret.length < 32 || !baseURL) {
    throw new Error("BETTER_AUTH_URL and a BETTER_AUTH_SECRET of at least 32 characters are required.");
  }
  const emailEnabled = emailConfigured();

  return betterAuth({
    appName: "Sprintler",
    baseURL,
    secret,
    database: drizzleAdapter(getDatabase(), { provider: "pg" }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: minimumPasswordLength,
      maxPasswordLength: maximumPasswordLength,
      disableSignUp: process.env.NODE_ENV === "production" && !emailEnabled,
      requireEmailVerification: emailEnabled,
      ...(emailEnabled ? {
        sendResetPassword: async ({ user, url }) => {
          sendAuthEmail(user.email, "Reset your Sprintler password", "Reset your password using this link:\n\n" + url);
        },
        revokeSessionsOnPasswordReset: true,
      } : {}),
    },
    ...(emailEnabled ? {
      user: { changeEmail: { enabled: true } },
      emailVerification: {
        sendOnSignUp: true,
        sendOnSignIn: true,
        autoSignInAfterVerification: true,
        sendVerificationEmail: async ({ user, url }) => {
          sendAuthEmail(user.email, "Verify your Sprintler email", "Verify your email using this link:\n\n" + url);
        },
      },
    } : {}),
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  return (auth ??= createAuth());
}
