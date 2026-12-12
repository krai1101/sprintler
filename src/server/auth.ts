import "server-only";

import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { after } from "next/server";
import { maximumPasswordLength, minimumPasswordLength } from "@/lib/auth-policy";
import { demoAccountLocked, demoUserId } from "@/lib/demo-account";
import { getDatabase } from "./db";
import { emailConfigured, sendEmail } from "./email";

const sharedAccountActions = new Set([
  "/change-password", "/change-email", "/update-user", "/revoke-session", "/revoke-sessions", "/revoke-other-sessions",
]);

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
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (!sharedAccountActions.has(ctx.path)) return;
        const session = await getSessionFromCtx(ctx);
        if (session?.user.id === demoUserId) {
          throw new APIError("FORBIDDEN", { message: demoAccountLocked });
        }
      }),
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: minimumPasswordLength,
      maxPasswordLength: maximumPasswordLength,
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
