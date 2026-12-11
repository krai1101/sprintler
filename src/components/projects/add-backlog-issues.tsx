"use client";

import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { LoadingStatus } from "@/components/ui/spinner";
import { errorMessage } from "@/lib/http";
import { issueSearchQuery } from "@/lib/project-queries";
import { issueKey, sprintMoveLimit, type SprintMoveIssue } from "@/lib/project-types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { IssueLabelChips } from "./issue-labels";
import type { ProjectData, Sprint } from "./types";

export function AddBacklogIssues({ data, sprint, close, move }: {
  data: ProjectData;
  sprint: Sprint;
  close: () => void;
  move: (issues: SprintMoveIssue[], sprintId: string) => Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState(new Set<string>());
  const [busy, setBusy] = useState(false);
  const [moveError, setMoveError] = useState("");
  const query = search.trim();
  const filters = new URLSearchParams({ query, page: String(page), backlog: "1" }).toString();
  const ready = useDebouncedValue(filters, 150) === filters;
  const remote = useQuery({ ...issueSearchQuery(data, filters), enabled: ready });
  const matching = remote.data;

  async function add() {
    if (!selected.size || busy) return;
    setBusy(true);
    setMoveError("");
    try {
      await move(Array.from(selected, (id) => ({ id, fromSprintId: null })), sprint.id);
      close();
    } catch (error) {
      setMoveError(errorMessage(error));
      setSelected(new Set());
    } finally {
      setBusy(false);
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !busy) close(); }}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Add from backlog</DialogTitle>
        <DialogDescription>Move existing issues into {sprint.name}.</DialogDescription>
      </DialogHeader>
      <Input type="search" aria-label="Search backlog by title or issue key" placeholder="Search by title or issue key"
        value={search} maxLength={200} disabled={busy} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
      {remote.isError && !remote.isFetching ? <div className="flex items-center justify-between gap-2">
        <p role="alert" className="text-sm text-destructive">{errorMessage(remote.error)}</p>
        <Button size="sm" variant="outline" onClick={() => void remote.refetch()}>Retry</Button>
      </div> : !matching ? <LoadingStatus label="Searching backlog" className="py-6" />
        : matching.issues.length ? <ul className="max-h-64 divide-y overflow-y-auto rounded-md border">
          {matching.issues.map((issue) => {
            const checked = selected.has(issue.id);
            return <li key={issue.id}>
              <label className="flex min-h-9 min-w-0 items-center gap-2 px-2.5 py-1.5 hover:bg-muted/50">
                <input type="checkbox" className="size-3.5 shrink-0 accent-action" checked={checked}
                  disabled={busy || (!checked && selected.size >= sprintMoveLimit)}
                  onChange={(event) => {
                    const next = new Set(selected);
                    if (event.target.checked) next.add(issue.id);
                    else next.delete(issue.id);
                    setSelected(next);
                    setMoveError("");
                  }} />
                <span className="shrink-0 font-mono text-xs text-muted-foreground">{issueKey(data.project.key, issue.number)}</span>
                <span className="min-w-0 wrap-anywhere text-sm">{issue.title}</span>
                <span className="ml-auto hidden shrink-0 sm:block"><IssueLabelChips labels={issue.labels} limit={2} /></span>
              </label>
            </li>;
          })}
        </ul> : <p className="py-3 text-sm text-muted-foreground">{query ? "No matching backlog issues." : "No eligible issues in the backlog."}</p>}
      {(page > 1 || matching?.hasNext) && <div className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
        <Button variant="outline" size="sm" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
        Page {page}
        <Button variant="outline" size="sm" disabled={busy || !matching?.hasNext} onClick={() => setPage(page + 1)}>Next</Button>
      </div>}
      {moveError && <p role="alert" className="text-sm text-destructive">{moveError}</p>}
      <DialogFooter>
        <Button variant="outline" disabled={busy} onClick={close}>Cancel</Button>
        <Button disabled={busy || !selected.size} aria-busy={busy} onClick={add}>
          {selected.size ? `Add ${selected.size} ${selected.size === 1 ? "issue" : "issues"}` : "Add issues"}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}
