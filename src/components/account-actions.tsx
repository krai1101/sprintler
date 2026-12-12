"use client";

import { useQueryClient } from "@tanstack/react-query";
import { IconLogout, IconAdjustmentsHorizontal, IconUser } from "@tabler/icons-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";
import { avatarColorClass } from "@/lib/avatar-color";
import { settingsHref } from "@/lib/settings-navigation";
import { cn } from "@/lib/utils";
import { ActionTooltip } from "@/components/ui/tooltip";

export function useSignOut() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setPending(true);
    setFailed(false);
    try {
      const result = await authClient.signOut();
      if (result.error) {
        setFailed(true);
        return;
      }
      queryClient.clear();
      router.replace("/sign-in");
      router.refresh();
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return { signOut, pending, failed };
}

export function AccountActions({ name, email }: { name: string; email: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const { signOut, pending, failed } = useSignOut();
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
  const color = initials ? avatarColorClass : "bg-muted text-foreground";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {failed && <p role="alert" className="text-xs text-destructive">Could not sign out.</p>}
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="ghost" size="icon" aria-label="Account menu" disabled={pending} />}>
          <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-[11px] font-semibold", color)} aria-hidden="true">
            {initials || <IconUser aria-hidden="true" />}
          </span>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64 max-w-[calc(100vw-1.5rem)] p-1.5">
          <div className="mb-1 flex items-center gap-3 px-2.5 py-3">
            <span aria-hidden="true" className={cn("grid size-10 shrink-0 place-items-center rounded-full text-sm font-semibold", color)}>{initials || <IconUser className="size-4" />}</span>
            <div className="min-w-0">
              <ActionTooltip label={name} render={<p className="truncate text-sm font-semibold">{name}</p>} />
              <ActionTooltip label={email} render={<p className="truncate text-xs text-muted-foreground">{email}</p>} />
            </div>
          </div>
          <DropdownMenuItem nativeButton={false} render={<Link href={settingsHref("preferences", pathname)} onNavigate={(event) => {
            event.preventDefault();
            router.push(settingsHref("preferences", location.pathname + location.search));
          }} />}>
            <IconAdjustmentsHorizontal aria-hidden="true" /> Personal settings
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={signOut}><IconLogout aria-hidden="true" /> Sign out</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
