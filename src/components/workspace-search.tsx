"use client";

import { useQuery } from "@tanstack/react-query";
import { IconPlanet, IconSearch } from "@tabler/icons-react";
import Link from "next/link";
import { useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import { IssueLabelChips } from "@/components/projects/issue-labels";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/spinner";
import { ActionTooltip } from "@/components/ui/tooltip";
import { apiRequest, errorMessage } from "@/lib/http";
import type { CustomIssueType } from "@/lib/issue-catalog";
import { issuePath, spacePath } from "@/lib/organization-paths";
import { workspaceQueryKey } from "@/lib/project-queries";
import { issueKey } from "@/lib/project-types";
import { useDebouncedValue } from "@/lib/use-debounced-value";

type SearchResults = {
  spaces: { id: string; name: string; key: string }[];
  issues: { id: string; number: number; title: string; spaceKey: string; labels: Pick<CustomIssueType, "id" | "name" | "color" | "icon">[] }[];
};

export function WorkspaceSearch({ userId, workspaceId, organization, triggerClass }: {
  userId: string; workspaceId: string; organization: string; triggerClass: string;
}) {
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <ActionTooltip label="Search issues and spaces" render={<DialogTrigger render={
        <Button variant="ghost" size="icon-sm" className={triggerClass} aria-label="Search issues and spaces"><IconSearch className="size-3.5" aria-hidden /></Button>
      } />} />
      <DialogContent initialFocus={input} className="top-[min(12dvh,6rem)] translate-y-0 gap-0 overflow-hidden p-0 sm:max-w-xl">
        <DialogTitle className="sr-only">Search issues and spaces</DialogTitle>
        <DialogDescription className="sr-only">Search this organization by title, name, or key.</DialogDescription>
        {open && <SearchBody key={workspaceId} userId={userId} workspaceId={workspaceId} organization={organization} input={input} close={() => setOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}

function SearchBody({ userId, workspaceId, organization, input, close }: {
  userId: string; workspaceId: string; organization: string; input: RefObject<HTMLInputElement | null>; close: () => void;
}) {
  const [value, setValue] = useState("");
  const results = useRef<HTMLDivElement>(null);
  const query = value.trim();
  const ready = useDebouncedValue(query, 180) === query;
  const { data: matches, error, refetch, isFetching } = useQuery({
    queryKey: [...workspaceQueryKey(userId, workspaceId), "search", query],
    queryFn: ({ signal }) => apiRequest<SearchResults>(`/api/workspaces/${workspaceId}/search?` + new URLSearchParams({ q: query }), { signal }),
    enabled: query.length >= 2 && ready,
  });

  function moveFocus(event: KeyboardEvent) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    const links = Array.from(results.current?.querySelectorAll<HTMLAnchorElement>("a") ?? []);
    if (!links.length) return;
    if (event.key === "Enter" && event.target === input.current) {
      event.preventDefault();
      links[0].click();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const index = links.findIndex((link) => link === event.target);
    if (index === -1 && event.target !== input.current) return;
    event.preventDefault();
    const next = index === -1 && event.key === "ArrowUp" ? links.length - 1 : index + (event.key === "ArrowDown" ? 1 : -1);
    if (next === -1) input.current?.focus();
    else links[Math.min(Math.max(next, 0), links.length - 1)].focus();
  }

  return (
    <div className="flex min-h-0 flex-col" onKeyDown={moveFocus}>
      <div className="flex items-center gap-3 border-b py-2 pr-12 pl-4">
        <IconSearch aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <Input ref={input} value={value} maxLength={120} autoComplete="off" aria-label="Search by title or key"
          placeholder="Search issues and spaces…" onChange={(event) => setValue(event.target.value)}
          className="h-9 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 dark:bg-transparent" />
      </div>
      <div ref={results} className="max-h-[min(24rem,60dvh)] overflow-y-auto p-2">
        {query.length < 2 ? <p className="px-2 py-3 text-sm text-muted-foreground">Enter a title, name, or key.</p> :
          error && !isFetching ? <div className="flex items-center justify-between gap-3 px-2 py-2">
            <p role="alert" className="text-sm text-destructive">{errorMessage(error)}</p>
            <Button size="sm" variant="outline" onClick={() => void refetch()}>Retry</Button>
          </div> : !matches ? <LoadingStatus label="Searching" className="py-6" /> :
          matches.issues.length || matches.spaces.length ? <>
            {matches.issues.length > 0 && <ResultsGroup label="Issues">
              {matches.issues.map((issue) => <ResultLink key={issue.id} href={issuePath(organization, issue.spaceKey, issue.number, issue.title)}
                label={issue.title} identifier={issueKey(issue.spaceKey, issue.number)} close={close}>
                  <IssueLabelChips labels={issue.labels} limit={1} />
                </ResultLink>)}
            </ResultsGroup>}
            {matches.spaces.length > 0 && <ResultsGroup label="Spaces">
              {matches.spaces.map((space) => <ResultLink key={space.id} href={spacePath(organization, space.key)}
                label={space.name} identifier={space.key} close={close}><IconPlanet aria-hidden className="size-4 shrink-0 text-muted-foreground" /></ResultLink>)}
            </ResultsGroup>}
          </> : <p role="status" className="px-2 py-3 text-sm text-muted-foreground">No matching issues or spaces.</p>}
      </div>
    </div>
  );
}

function ResultsGroup({ label, children }: { label: string; children: ReactNode }) {
  return <section aria-label={label} className="py-1">
    <h2 className="px-2 pb-1 text-xs font-medium text-muted-foreground">{label}</h2>
    <ul>{children}</ul>
  </section>;
}

function ResultLink({ label, identifier, href, children, close }: {
  label: string; identifier: string; href: string; children: ReactNode; close: () => void;
}) {
  return <li>
    <Link href={href} onNavigate={close} className="flex min-h-9 items-center gap-2 rounded-md px-2 text-sm outline-none hover:bg-muted focus:bg-muted">
      {children}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="shrink-0 font-mono text-xs text-muted-foreground">{identifier}</span>
    </Link>
  </li>;
}
