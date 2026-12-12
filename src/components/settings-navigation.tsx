"use client";

import { IconAdjustments, IconArrowLeft, IconArrowsExchange, IconChartBar, IconColumns3, IconCreditCard, IconLayoutSidebar, IconLock, IconPlanet, IconSearch, IconSettings, IconShieldLock, IconTag, IconUser, IconUsers } from "@tabler/icons-react";
import Link from "next/link";
import { useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { SettingsBackLink } from "@/components/settings-back-link";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { SettingsGroup, SettingsSectionId } from "@/lib/settings-navigation";
import { cn } from "@/lib/utils";
import { ActionTooltip } from "@/components/ui/tooltip";

const icons = {
  profile: IconUser, preferences: IconAdjustments, security: IconLock, workspace: IconSettings, spaces: IconPlanet,
  people: IconUsers, permissions: IconShieldLock, billing: IconCreditCard, usage: IconChartBar,
  spaceOverview: IconPlanet, space: IconSettings, workflow: IconColumns3, access: IconUsers, transfer: IconArrowsExchange,
  labels: IconTag, spaceLabels: IconTag, organizationTransfer: IconArrowsExchange,
};
const defaultWidth = 256;
const minimumWidth = 208;
const maximumWidth = 400;
const widthKey = "sprintler-settings-sidebar-width";
const widthEvent = "sprintler-settings-sidebar-width-change";
let sessionWidth = defaultWidth;

function clampWidth(width: number) {
  return Math.min(maximumWidth, Math.max(minimumWidth, Math.round(width)));
}

function getWidth() {
  try {
    const stored = Number(localStorage.getItem(widthKey));
    return Number.isFinite(stored) && stored > 0 ? clampWidth(stored) : sessionWidth;
  } catch {
    return sessionWidth;
  }
}

function subscribeWidth(callback: () => void) {
  window.addEventListener(widthEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(widthEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function saveWidth(width: number) {
  sessionWidth = clampWidth(width);
  try {
    localStorage.setItem(widthKey, String(sessionWidth));
  } catch {
    // Keep the current width for this session when storage is unavailable.
  }
  window.dispatchEvent(new Event(widthEvent));
}

export function SettingsNavigation({ backTo, groups, section }: {
  backTo: string; groups: SettingsGroup[]; section: SettingsSectionId;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const savedWidth = useSyncExternalStore(subscribeWidth, getWidth, () => defaultWidth);
  const [dragWidth, setDragWidth] = useState<number>();
  const width = dragWidth ?? savedWidth;
  const drag = useRef<{ pointerId: number; x: number; width: number } | null>(null);
  const query = search.trim().toLowerCase();
  const visible = groups.map((group) => ({
    ...group,
    items: group.items.filter(({ label }) => (group.name + " " + label).toLowerCase().includes(query)),
  })).filter((group) => group.items.length > 0);

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, x: event.clientX, width };
  }

  function resize(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    setDragWidth(clampWidth(start.width + event.clientX - start.x));
  }

  function finishResize(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.pointerId !== event.pointerId) return;
    drag.current = null;
    setDragWidth(undefined);
    if (event.type === "pointerup") saveWidth(start.width + event.clientX - start.x);
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    const widths = { ArrowLeft: width - 16, ArrowRight: width + 16, Home: minimumWidth, End: maximumWidth };
    if (!Object.hasOwn(widths, event.key)) return;
    event.preventDefault();
    saveWidth(widths[event.key as keyof typeof widths]);
  }

  function navigation() {
    return <>
      <div className="relative mx-3.5 mb-3 shrink-0">
        <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Find a setting"
          placeholder="Find a setting…" className="h-8 pl-8" />
      </div>
      <nav aria-label="Settings sections" className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain [scrollbar-gutter:stable]">
        <div className="grid gap-5 px-3.5 pt-2 pb-4">
          {visible.map(({ name, items }) => <div key={name}>
            <h2 className="mb-1 wrap-anywhere px-2 text-xs font-medium text-muted-foreground">{name}</h2>
            <ul className="grid gap-0.5">
              {items.map((item) => {
                const Icon = item.section ? icons[item.section] : undefined;
                const current = item.section === section;
                return <li key={item.href}><Link href={item.href} aria-current={current ? "page" : item.current ? "location" : undefined}
                  onClick={() => { setSearch(""); setOpen(false); }}
                  className={cn("flex min-h-8 min-w-0 items-center gap-2 rounded-md px-2 text-sm hover:bg-foreground/5 focus-visible:outline-2 focus-visible:outline-ring", (current || item.current) && "bg-foreground/7 font-medium")}>
                  {Icon && <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
                  <span className="truncate">{item.label}</span>
                </Link></li>;
              })}
            </ul>
          </div>)}
          {visible.length === 0 && <p className="px-2 text-sm text-muted-foreground" role="status">No settings match.</p>}
        </div>
      </nav>
    </>;
  }

  return (
    <>
      <aside id="settings-sidebar" style={{ width }} className="relative min-h-0 shrink-0 flex-col py-2" aria-label="Settings navigation">
        <SettingsBackLink href={backTo} className={buttonVariants({ variant: "outline", size: "sm", className: "mx-3.5 mb-3 shrink-0 self-start justify-start" })}>
          <IconArrowLeft aria-hidden /> Back to app
        </SettingsBackLink>
        {navigation()}
        <ActionTooltip label="Drag to resize the settings sidebar" side="right" render={<div role="separator" tabIndex={0} aria-orientation="vertical" aria-controls="settings-sidebar"
          aria-label="Resize settings sidebar" aria-valuemin={minimumWidth} aria-valuemax={maximumWidth} aria-valuenow={width}
          onPointerDown={startResize} onPointerMove={resize} onPointerUp={finishResize}
          onLostPointerCapture={finishResize} onPointerCancel={finishResize} onKeyDown={resizeWithKeyboard}
          className={cn("absolute inset-y-2 -right-1 z-10 w-2 cursor-col-resize touch-none outline-none before:absolute before:inset-y-0 before:left-1/2 before:w-px hover:before:bg-foreground/35 focus-visible:before:bg-ring",
            dragWidth !== undefined && "before:bg-foreground/50")} />} />
      </aside>
      <Sheet open={open} onOpenChange={setOpen}>
        <header className="flex h-11 shrink-0 items-center gap-1.5 border-b bg-background px-3 lg:hidden">
          <SheetTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Open settings navigation" />}>
            <IconLayoutSidebar aria-hidden />
          </SheetTrigger>
          <span className="text-sm font-medium">Settings</span>
          <SettingsBackLink href={backTo} className={buttonVariants({ variant: "ghost", size: "sm", className: "ml-auto text-muted-foreground" })}>
            Back to app
          </SettingsBackLink>
        </header>
        <SheetContent side="left" className="min-h-0 gap-3 bg-sidebar data-[side=left]:w-[min(17rem,85vw)]">
          <SheetHeader className="shrink-0 border-b">
            <SheetTitle>Settings navigation</SheetTitle>
            <SheetDescription className="sr-only">Choose a settings page.</SheetDescription>
          </SheetHeader>
          {navigation()}
        </SheetContent>
      </Sheet>
    </>
  );
}
