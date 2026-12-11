"use client";

import Link from "next/link";
import type { ComponentProps } from "react";
import { returnToHistoryEntry } from "@/lib/history-navigation";

export function SettingsBackLink({ href, ...props }: Omit<ComponentProps<typeof Link>, "href" | "onNavigate"> & { href: string }) {
  return <Link {...props} href={href} onNavigate={(event) => {
    if (returnToHistoryEntry(href, (url) => url.pathname === "/settings" || url.pathname.startsWith("/settings/"))) {
      event.preventDefault();
    }
  }} />;
}
