import { IconChevronLeft } from "@tabler/icons-react";
import type { ReactNode } from "react";
import { SettingsBackLink } from "@/components/settings-back-link";
import { SettingsNavigation } from "@/components/settings-navigation";
import type { SettingsGroup, SettingsSectionId } from "@/lib/settings-navigation";
import { cn } from "@/lib/utils";

export function SettingsLayout({ backTo, groups, section, title, backLink, wide, children }: {
  backTo: string;
  groups: SettingsGroup[];
  section: SettingsSectionId;
  title?: string;
  backLink?: { href: string; label: string; ariaLabel: string };
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="flex h-dvh min-h-0 flex-col bg-sidebar [&>aside]:hidden lg:flex-row lg:p-2 lg:pl-0 lg:[&>aside]:flex lg:[&>aside]:w-64 lg:[&>aside]:min-w-52">
      <SettingsNavigation backTo={backTo} groups={groups} section={section} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-canvas dark:bg-background lg:overflow-hidden lg:rounded-lg lg:border lg:border-sidebar-border">
        <header className={cn("h-10 min-w-0 shrink-0 items-center gap-2 border-b px-3 lg:flex lg:px-5", backLink ? "flex" : "hidden")}>
          {backLink ? <SettingsBackLink href={backLink.href} aria-label={backLink.ariaLabel}
            className="inline-flex min-h-8 min-w-0 items-center gap-1 rounded-md px-1.5 text-sm text-muted-foreground hover:bg-accent/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
            <IconChevronLeft aria-hidden className="size-4 shrink-0" />
            <span className="truncate">{backLink.label}</span>
          </SettingsBackLink> : <span className="text-sm font-semibold">Settings</span>}
        </header>
        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-4 pt-7 pb-12 [scrollbar-gutter:stable] sm:px-6 sm:pt-10 sm:pb-16">
          <div className={cn("mx-auto grid w-full gap-7 sm:gap-9", wide ? "max-w-[88rem]" : "max-w-[39rem]")}>
            {title && <header>
              <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            </header>}
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
