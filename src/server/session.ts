import "server-only";

import { and, desc, eq, gt } from "drizzle-orm";
import { headers } from "next/headers";
import { cache } from "react";
import { getAuth } from "./auth";
import { getDatabase } from "./db";
import { session } from "./db/schema";

export const getSession = cache(async () => {
  const requestHeaders = await headers();
  return getAuth().api.getSession({ headers: requestHeaders });
});

const browsers = [
  [/(?:Edg|EdgA|EdgiOS)\//, "Edge"],
  [/(?:OPR|OPiOS)\//, "Opera"],
  [/SamsungBrowser\//, "Samsung Internet"],
  [/(?:Firefox|FxiOS)\//, "Firefox"],
  [/(?:Chrome|CriOS)\//, "Chrome"],
  [/Safari\//, "Safari"],
] as const;

const platforms = [
  [/Android/, "Android"],
  [/iPhone|iPad|iPod/, "iOS"],
  [/Windows/, "Windows"],
  [/CrOS/, "ChromeOS"],
  [/Macintosh|Mac OS X/, "macOS"],
  [/Linux/, "Linux"],
] as const;

export async function listAccountSessions(userId: string, currentSessionId: string) {
  const sessions = await getDatabase()
    .select({ id: session.id, userAgent: session.userAgent, createdAt: session.createdAt })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())))
    .orderBy(desc(eq(session.id, currentSessionId)), desc(session.createdAt));

  return sessions.map(({ id, userAgent, createdAt }) => {
    const agent = userAgent ?? "";
    const browser = browsers.find(([pattern]) => pattern.test(agent))?.[1];
    const platform = platforms.find(([pattern]) => pattern.test(agent))?.[1];
    return { id, browser, platform, createdAt: createdAt.toISOString(), current: id === currentSessionId };
  });
}
