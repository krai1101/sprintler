"use client";

import { useQuery } from "@tanstack/react-query";
import { IconArchive, IconCheck, IconChevronDown, IconDots, IconEdit, IconLayoutSidebar, IconLayoutSidebarLeftExpand, IconList, IconPlus } from "@tabler/icons-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { useSignOut } from "@/components/account-actions";
import { Brand } from "@/components/brand";
import { OrganizationMark } from "@/components/organization-mark";
import { NewProjectButton } from "@/components/projects/project-form";
import { WorkspaceSearch } from "@/components/workspace-search";
import { WorkspaceSidebarControls } from "@/components/workspace-sidebar-controls";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { ActionTooltip } from "@/components/ui/tooltip";
import { lastOrganizationCookie, newOrganizationPath, organizationPath, parseIssuePath, parseSpacePath, spaceKeyPattern, spacePath } from "@/lib/organization-paths";
import { apiRequest } from "@/lib/http";
import { workspaceQueryKey } from "@/lib/project-queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { settingsHref, settingsOrigin } from "@/lib/settings-navigation";
import { recentSpaceLimit, useRecentSpaces } from "@/lib/use-recent-spaces";
import { cn } from "@/lib/utils";

type Workspace = { id: string; slug: string; name: string };
type Project = { id: string; key: string; name: string };
const topIconClass = "text-muted-foreground hover:bg-transparent hover:text-foreground aria-expanded:bg-transparent";
const sidebarMinimum = 208;
const sidebarDefault = 224;
const sidebarMaximum = 400;
const sidebarWidthKey = "sprintler-sidebar-width";
const sidebarResizeEvent = "sprintler-sidebar-resize";
let sessionSidebarWidth = sidebarDefault;

function clampSidebarWidth(width: number) {
  return Math.min(sidebarMaximum, Math.max(sidebarMinimum, width));
}

function subscribeToSidebarWidth(callback: () => void) {
  window.addEventListener(sidebarResizeEvent, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(sidebarResizeEvent, callback);
    window.removeEventListener("storage", callback);
  };
}

function savedSidebarWidth() {
  try {
    const stored = Number(localStorage.getItem(sidebarWidthKey));
    return stored > 0 ? clampSidebarWidth(stored) : sessionSidebarWidth;
  } catch {
    return sessionSidebarWidth;
  }
}

function saveSidebarWidth(width: number) {
  sessionSidebarWidth = clampSidebarWidth(width);
  try {
    localStorage.setItem(sidebarWidthKey, String(sessionSidebarWidth));
  } catch {
    // Resizing still works for the current session when storage is unavailable.
  }
  window.dispatchEvent(new Event(sidebarResizeEvent));
}

function ExpandSidebarButton({ ref, onClick }: { ref: RefObject<HTMLButtonElement | null>; onClick: () => void }) {
  return <ActionTooltip label="Expand sidebar" render={<Button ref={ref} variant="ghost" size="icon-sm" className={topIconClass}
    aria-label="Expand organization navigation" aria-expanded="false" aria-controls="workspace-sidebar" onClick={onClick}>
    <IconLayoutSidebarLeftExpand className="size-3.5" aria-hidden />
  </Button>} />;
}

function OrganizationMenu({ active, workspaces, openSettings, create, navigate }: {
  active: Workspace; workspaces: Workspace[]; openSettings: (section: "workspace" | "people") => void;
  create: () => void; navigate?: () => void;
}) {
  const { signOut, pending, failed } = useSignOut();
  return <>
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label={"Organization menu, current organization " + active.name} disabled={pending} aria-busy={pending} className="max-w-full justify-start gap-1.5 px-1.5 text-left font-medium hover:bg-muted aria-expanded:bg-muted" />}>
        <OrganizationMark name={active.name} />
        <span className="min-w-0 flex-1 truncate">{active.name}</span>
        <IconChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-36 sm:w-56">
        <DropdownMenuItem className="min-h-8" onClick={() => openSettings("workspace")}>
          Settings
        </DropdownMenuItem>
        <DropdownMenuItem className="min-h-8" onClick={() => openSettings("people")}>
          Manage members
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="min-h-8">
            Switch organization
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="w-36 sm:w-56" sideOffset={4}>
            <DropdownMenuGroup>
              <DropdownMenuLabel>Switch organization</DropdownMenuLabel>
              {workspaces.map((workspace) => {
                const current = workspace.id === active.id;
                return <DropdownMenuItem key={workspace.id} nativeButton={false} className="min-h-8" render={
                  <Link href={organizationPath(workspace.slug) + "?open=1"} aria-current={current ? "true" : undefined} onClick={navigate} />
                }>
                  <OrganizationMark name={workspace.name} />
                  <span className="min-w-0 flex-1 truncate">{workspace.name}</span>
                  {current && <IconCheck className="size-4" aria-hidden="true" />}
                </DropdownMenuItem>;
              })}
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="min-h-8" onClick={create}><IconPlus aria-hidden /> Create organization</DropdownMenuItem>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        <DropdownMenuItem className="min-h-8" onClick={signOut}>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    {failed && <p role="alert" className="mt-1 text-xs text-destructive">Could not sign out.</p>}
  </>;
}

export function WorkspaceShell({ userId, workspace, workspaces, projects, canCreateProject, canRead, canWrite, children }: {
  userId: string; workspace: Workspace; workspaces: Workspace[]; projects: Project[]; canCreateProject: boolean;
  canRead: boolean; canWrite: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [desktopNavigation, setDesktopNavigation] = useState(true);
  const [mobileNavigation, setMobileNavigation] = useState(false);
  const [dragWidth, setDragWidth] = useState<number>();
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [spaceSearch, setSpaceSearch] = useState("");
  const [spacesExpanded, setSpacesExpanded] = useState(true);
  const storedWidth = useSyncExternalStore(subscribeToSidebarWidth, savedSidebarWidth, () => sidebarDefault);
  const sidebarWidth = dragWidth ?? storedWidth;
  const contentRef = useRef<HTMLElement>(null);
  const expandButtonRef = useRef<HTMLButtonElement>(null);
  const inlineExpandButtonRef = useRef<HTMLButtonElement>(null);
  const resizeHandleRef = useRef<HTMLDivElement>(null);
  const resizeDrag = useRef<{ pointerId: number; x: number; width: number } | null>(null);
  const base = organizationPath(workspace.slug);
  const issueSpace = parseIssuePath(pathname)?.space;
  const pathKey = issueSpace ?? parseSpacePath(pathname)?.space;
  const selectedProject = projects.find((project) => pathKey === project.key);
  const missingKey = !selectedProject && pathKey && spaceKeyPattern.test(pathKey) ? pathKey : "";
  const lookupParams = new URLSearchParams({ key: missingKey });
  const activeLookup = useQuery({
    queryKey: [...workspaceQueryKey(userId, workspace.id), "spaces-by-key", missingKey],
    enabled: canRead && Boolean(missingKey),
    queryFn: ({ signal }) => apiRequest<{ projects: Project[] }>(`/api/workspaces/${workspace.id}/projects?${lookupParams}`, { signal }),
  });
  const activeProject = selectedProject ?? activeLookup.data?.projects[0];
  const contentPath = activeProject ? spacePath(workspace.slug, activeProject.key) : pathname;
  const recentIds = useRecentSpaces(activeProject?.id);
  const missingIds = recentIds.filter((id) => id !== activeProject?.id && !projects.some((project) => project.id === id)
    && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)).slice(0, 40).sort().join(",");
  const recentLookup = useQuery({
    queryKey: [...workspaceQueryKey(userId, workspace.id), "recent-spaces", missingIds],
    enabled: canRead && projects.length === 5 && Boolean(missingIds),
    queryFn: ({ signal }) => apiRequest<{ projects: Project[] }>(`/api/workspaces/${workspace.id}/projects?${new URLSearchParams({ ids: missingIds })}`, { signal }),
  });
  const projectById = new Map([...projects, ...recentLookup.data?.projects ?? [], ...activeProject ? [activeProject] : []].map((project) => [project.id, project]));
  const orderedIds = [...(activeProject ? [activeProject.id] : []), ...recentIds, ...projects.map(({ id }) => id)];
  const visibleProjects = [...new Set(orderedIds)].map((id) => projectById.get(id))
    .filter((project) => project !== undefined).slice(0, recentSpaceLimit);
  const createIn = pathname.startsWith(base + "/") ? activeProject : projects.length === 1 ? projects[0] : undefined;
  const spaceQuery = useDebouncedValue(spaceSearch.trim(), 200);
  const createChoices = useQuery({
    queryKey: [...workspaceQueryKey(userId, workspace.id), "space-picker", spaceQuery],
    enabled: createMenuOpen && Boolean(spaceQuery),
    queryFn: ({ signal }) => apiRequest<{ projects: Project[] }>(`/api/workspaces/${workspace.id}/projects?${new URLSearchParams({ q: spaceQuery })}`, { signal }),
  });

  useEffect(() => {
    contentRef.current?.scrollTo(0, 0);
  }, [contentPath]);

  useEffect(() => {
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = lastOrganizationCookie + "=" + workspace.id + "; Path=/; Max-Age=31536000; SameSite=Lax" + secure;
  }, [workspace.id]);

  function toggleDesktopNavigation() {
    setDesktopNavigation(!desktopNavigation);
    requestAnimationFrame(() => {
      const nextControl = desktopNavigation ? inlineExpandButtonRef.current ?? expandButtonRef.current : resizeHandleRef.current;
      nextControl?.focus({ preventScroll: true });
    });
  }

  function startResize(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeDrag.current = { pointerId: event.pointerId, x: event.clientX, width: sidebarWidth };
  }

  function resize(event: PointerEvent<HTMLDivElement>) {
    const drag = resizeDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const delta = event.clientX - drag.x;
    if (Math.abs(delta) >= 4) setDragWidth(clampSidebarWidth(drag.width + delta));
  }

  function finishResize(event: PointerEvent<HTMLDivElement>) {
    const drag = resizeDrag.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    resizeDrag.current = null;
    setDragWidth(undefined);
    if (event.type !== "pointerup") return;
    const delta = event.clientX - drag.x;
    const width = drag.width + delta;
    if (Math.abs(delta) < 4 || width < sidebarMinimum) toggleDesktopNavigation();
    else saveSidebarWidth(width);
  }

  function resizeWithKeyboard(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Enter" || event.key === " " || event.key === "Home") {
      event.preventDefault();
      toggleDesktopNavigation();
    } else if (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "End") {
      event.preventDefault();
      const width = event.key === "End" ? sidebarMaximum : sidebarWidth + (event.key === "ArrowRight" ? 16 : -16);
      if (width < sidebarMinimum) toggleDesktopNavigation();
      else saveSidebarWidth(width);
    }
  }

  function createIssue(key: string) {
    const target = spacePath(workspace.slug, key);
    if (pathname !== target) {
      router.push(target + "?create=issue");
      return;
    }
    const url = new URL(window.location.href);
    url.searchParams.set("create", "issue");
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
  }

  function issueCreation() {
    if (!canWrite || projects.length === 0) return null;
    const button = <Button variant="outline" size="icon-sm" className="bg-card text-foreground" aria-label="Create issue"
      onClick={createIn ? () => createIssue(createIn.key) : undefined}><IconEdit className="size-3.5" aria-hidden /></Button>;
    return createIn
      ? <ActionTooltip label="Create issue" render={button} />
      : <DropdownMenu onOpenChange={(open) => { setCreateMenuOpen(open); if (!open) setSpaceSearch(""); }}>
        <ActionTooltip label="Create issue" render={<DropdownMenuTrigger render={button} />} />
        <DropdownMenuContent align="end" className="max-h-72 min-w-44 overflow-y-auto">
          <input aria-label="Search spaces" placeholder="Search spaces…" maxLength={100} value={spaceSearch}
            onChange={(event) => setSpaceSearch(event.target.value)}
            onKeyDown={(event) => { if (!["Escape", "Tab", "ArrowDown", "ArrowUp"].includes(event.key)) event.stopPropagation(); }}
            className="mb-1 h-8 w-full rounded-md border bg-background px-2 text-sm" />
          {(spaceQuery ? createChoices.data?.projects ?? [] : projects).map((project) =>
            <DropdownMenuItem key={project.id} onClick={() => createIssue(project.key)}>{project.name}</DropdownMenuItem>)}
          {spaceQuery && !createChoices.data?.projects.length && <p role="status" className="px-2 py-1 text-xs text-muted-foreground">
            {createChoices.isError ? "Could not load spaces." : createChoices.isFetching ? "Searching…" : "No matching spaces."}
          </p>}
        </DropdownMenuContent>
      </DropdownMenu>;
  }

  function actions() {
    return <>
      {canRead && <WorkspaceSearch userId={userId} workspaceId={workspace.id} organization={workspace.slug}
        triggerClass="rounded-full text-muted-foreground hover:bg-sidebar-accent hover:text-foreground aria-expanded:bg-sidebar-accent" />}
      {issueCreation()}
    </>;
  }

  function navigation(mobile = false) {
    const navigate = mobile ? () => setMobileNavigation(false) : undefined;
    const spacesId = mobile ? "mobile-space-list" : "desktop-space-list";
    const navLink = "flex min-h-8 min-w-0 items-center gap-2 rounded-md px-2 text-sidebar-foreground outline-none transition-colors hover:bg-sidebar-accent/75 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-sidebar-ring dark:hover:bg-foreground/4";
    const selected = "bg-sidebar-accent font-medium text-foreground hover:bg-sidebar-accent dark:bg-foreground/6 dark:hover:bg-foreground/7";
    return <div className="flex min-h-0 flex-1 flex-col px-2.5 py-2">
      <div className="flex min-h-10 shrink-0 items-center justify-between gap-1">
        <div className="min-w-0">
          <OrganizationMenu active={workspace} workspaces={workspaces} navigate={navigate}
            openSettings={(section) => {
              navigate?.();
              router.push(settingsHref(section, location.pathname + location.search));
            }}
            create={() => {
              navigate?.();
              const from = settingsOrigin(location.pathname + location.search).href;
              router.push(newOrganizationPath + "?" + new URLSearchParams({ from }));
            }} />
        </div>
        {!mobile && <div className="flex shrink-0 items-center gap-0.5">{actions()}</div>}
      </div>
      <nav aria-label="Spaces" className="mt-4 flex min-h-0 flex-1 flex-col text-(length:--text-compact)">
        <div className="flex min-h-8 shrink-0 items-center">
          <h2 className="min-w-0 flex-1 font-medium text-muted-foreground">
            <Button type="button" variant="ghost" size="sm" className="w-full justify-start gap-1 rounded-md px-2.5 font-medium hover:bg-transparent hover:text-muted-foreground aria-expanded:bg-transparent"
              aria-expanded={spacesExpanded} aria-controls={spacesId} onClick={() => setSpacesExpanded(!spacesExpanded)}>
              Spaces <IconChevronDown aria-hidden className={cn("size-3.5", !spacesExpanded && "-rotate-90")} />
            </Button>
          </h2>
          <div className="flex shrink-0 items-center gap-0.5">
            {canCreateProject && <NewProjectButton workspaceId={workspace.id} organizationSlug={workspace.slug} compact onCreated={navigate} />}
            {canRead && <DropdownMenu>
              <ActionTooltip label="Spaces options" render={<DropdownMenuTrigger render={
                <Button variant="ghost" size="icon-sm" className="bg-clip-content p-1 text-sidebar-foreground/75 hover:text-foreground" aria-label="Spaces options"><IconDots className="size-3.5" aria-hidden /></Button>
              } />} />
              <DropdownMenuContent side="right" align="start" sideOffset={8} className="w-40">
                <DropdownMenuItem nativeButton={false} render={<Link href={base + "?status=all"} onNavigate={navigate} />}>
                  <IconList className="size-3.5" aria-hidden /> All spaces
                </DropdownMenuItem>
                <DropdownMenuItem nativeButton={false} render={<Link href={base + "?archived=1"} onNavigate={navigate} />}>
                  <IconArchive className="size-3.5" aria-hidden /> Archived spaces
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>}
          </div>
        </div>
        <ul id={spacesId} hidden={!spacesExpanded} className="mt-1 min-h-0 space-y-1 overflow-y-auto px-0.5">
          {visibleProjects.map((project) => {
            const active = activeProject?.id === project.id;
            return <li key={project.id}>
              <Link href={spacePath(workspace.slug, project.key)} onNavigate={navigate} aria-current={active ? "page" : undefined}
                className={cn(navLink, "pl-7", active && selected)}>
                <span className="min-w-0 flex-1 truncate">{project.name}</span>
              </Link>
            </li>;
          })}
        </ul>
      </nav>
    </div>;
  }

  const inlineIssueControls = !desktopNavigation && issueSpace ? {
    expand: <ExpandSidebarButton ref={inlineExpandButtonRef} onClick={toggleDesktopNavigation} />,
    actions: actions(),
  } : null;

  return (
    <div className="flex h-dvh min-h-0 bg-sidebar lg:pr-2">
      <a href="#workspace-content" className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-background focus:p-2 focus:ring-2 focus:ring-ring">Skip to organization content</a>
      <aside id="workspace-sidebar" style={{ width: sidebarWidth }} className={cn("relative hidden shrink-0 flex-col text-foreground", desktopNavigation && "lg:flex")} aria-label="Organization navigation">
        {navigation()}
        <ActionTooltip label="Drag to resize. Click to collapse." side="right" render={<div ref={resizeHandleRef} role="separator" tabIndex={0} aria-orientation="vertical" aria-controls="workspace-sidebar"
          aria-label="Resize or collapse sidebar" aria-valuemin={sidebarMinimum} aria-valuemax={sidebarMaximum} aria-valuenow={sidebarWidth}
          onPointerDown={startResize} onPointerMove={resize}
          onPointerUp={finishResize} onPointerCancel={finishResize} onLostPointerCapture={finishResize} onKeyDown={resizeWithKeyboard}
          className={cn("absolute inset-y-2 -right-1 z-10 w-2 cursor-col-resize touch-none outline-none before:absolute before:inset-y-0 before:left-1/2 before:w-px hover:before:bg-foreground/35 focus-visible:before:bg-ring",
            dragWidth !== undefined && "before:bg-foreground/50")} />} />
      </aside>
      <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col bg-canvas dark:bg-background lg:my-2 lg:overflow-hidden lg:rounded-lg lg:border lg:border-sidebar-border lg:[&:has([data-inline-sidebar-header])>[data-shell-header]]:hidden", !desktopNavigation && "lg:ml-2", dragWidth !== undefined && "select-none")}>
        <header data-shell-header className={cn("flex h-11 shrink-0 items-center justify-between gap-2 border-b px-2.5", desktopNavigation && "lg:hidden")}>
          {!desktopNavigation && <div className="hidden lg:flex"><ExpandSidebarButton ref={expandButtonRef} onClick={toggleDesktopNavigation} /></div>}
          <div className="flex shrink-0 items-center gap-1.5 lg:hidden">
            <Sheet open={mobileNavigation} onOpenChange={setMobileNavigation}>
              <SheetTrigger render={<Button variant="ghost" size="icon-sm" className={topIconClass} aria-label="Open organization navigation" />}><IconLayoutSidebar className="size-3.5" aria-hidden /></SheetTrigger>
              <SheetContent side="left" className="flex flex-col gap-0 bg-sidebar text-foreground data-[side=left]:w-[min(19rem,88vw)]">
                <SheetHeader className="shrink-0 border-b pr-12">
                  <SheetTitle>Organization navigation</SheetTitle>
                  <SheetDescription className="sr-only">Switch between organizations and spaces.</SheetDescription>
                </SheetHeader>
                {navigation(true)}
              </SheetContent>
            </Sheet>
            <Brand href={base + "?open=1"} />
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-0.5">{actions()}</div>
        </header>
        <main id="workspace-content" ref={contentRef} tabIndex={-1} className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-x-hidden overflow-y-auto">
          <WorkspaceSidebarControls.Provider value={inlineIssueControls}>{children}</WorkspaceSidebarControls.Provider>
        </main>
      </div>
    </div>
  );
}
