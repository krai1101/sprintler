"use client";

import { Form } from "@/components/ui/form";

import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { IconCalendarWeek, IconChevronDown, IconChevronRight, IconPlus } from "@tabler/icons-react";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectOptions } from "@/components/ui/select";
import { LoadingStatus } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { errorMessage } from "@/lib/http";
import { completedSprintsQuery, sprintResultsQuery } from "@/lib/project-queries";
import { issueKey, sprintMoveLimit, type SprintMoveIssue } from "@/lib/project-types";
import { AddBacklogIssues } from "./add-backlog-issues";
import { IssueList, WorkGroupHeader } from "./work-views";
import type { IssueActions } from "./issue-actions";
import type { IssuePropertyChange, IssueRow, ProjectData, ProjectMutation, Sprint } from "./types";

export type SprintDialogMode = { kind: "create" } | { kind: "edit" | "start" | "complete" | "history"; sprint: Sprint };

function today(days = 0) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export function SprintDialog({ data, mode, close, mutate, onSuccess }: {
  data: ProjectData; mode: SprintDialogMode; close: () => void; mutate: ProjectMutation; onSuccess: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [page, setPage] = useState(1);
  const record = "sprint" in mode ? mode.sprint : undefined;
  const needResults = mode.kind === "complete" || mode.kind === "history";
  const path = record ? "/sprints/" + record.id : "/sprints";

  const { data: details, error: loadError, isFetching, refetch } = useQuery({
    ...sprintResultsQuery(data, record, page), enabled: needResults && Boolean(record),
  });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mode.kind === "complete" && (!details?.previewToken || isFetching || loadError)) return;
    const form = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      if (mode.kind === "complete") {
        await mutate(path, "PATCH", { action: "complete", nextSprintId: form.get("nextSprintId") || null, previewToken: details?.previewToken });
      } else if (mode.kind === "start") {
        await mutate(path, "PATCH", { action: "start", startsOn: form.get("startsOn"), endsOn: form.get("endsOn") });
      } else if (mode.kind === "create" || mode.kind === "edit") {
        await mutate(path, mode.kind === "create" ? "POST" : "PATCH", {
          ...(mode.kind === "edit" ? { action: "plan" } : {}),
          name: form.get("name"), goal: form.get("goal"),
          startsOn: form.get("startsOn") || null, endsOn: form.get("endsOn") || null,
        });
      }
      close();
      onSuccess();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  const title = { create: "Plan a sprint", edit: "Edit sprint", start: "Start sprint", complete: "Complete sprint", history: "Sprint results" }[mode.kind];
  const planned = data.sprints.filter((sprint) => sprint.phase === "planned");

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{title}</DialogTitle><DialogDescription>{record?.name ?? data.project.name}</DialogDescription></DialogHeader>
        <Form onSubmit={submit} className="grid gap-4">
          {(mode.kind === "create" || mode.kind === "edit") && <>
            <label className="grid gap-1.5 text-sm font-medium">Name<Input name="name" defaultValue={record?.name} placeholder="Sprint 1" maxLength={80} required /></label>
            <label className="grid gap-1.5 text-sm font-medium">Goal<Textarea name="goal" defaultValue={record?.goal} maxLength={2000} /></label>
          </>}
          {!needResults && <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm font-medium">Start date<Input name="startsOn" type="date" required={mode.kind === "start"} defaultValue={record?.startsOn ?? (mode.kind === "start" ? today() : "")} /></label>
            <label className="grid gap-1.5 text-sm font-medium">End date<Input name="endsOn" type="date" required={mode.kind === "start"} defaultValue={record?.endsOn ?? (mode.kind === "start" ? today(14) : "")} /></label>
          </div>}
          {needResults && (isFetching || loadError || !details) && (loadError && !isFetching
            ? <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2">
              <p role="alert" className="text-sm text-destructive">{errorMessage(loadError)}</p>
              <Button type="button" variant="outline" size="sm" onClick={() => void refetch()}>Retry</Button>
            </div>
            : <LoadingStatus label="Loading sprint results" className="py-5" />)}
          {details && <>
            <div className="flex flex-wrap gap-2">
              <Badge variant="secondary">{details.totals.done} completed</Badge>
              <Badge variant="outline">{details.totals.total - details.totals.done} {mode.kind === "history" ? "unfinished" : "will carry over"}</Badge>
            </div>
            {details.results.length ? <ul className="max-h-56 divide-y overflow-y-auto rounded-lg border">
              {details.results.map((row) => <li key={row.issueNumber} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span><span className="mr-2 font-mono text-xs text-muted-foreground">{issueKey(data.project.key, row.issueNumber)}</span>{row.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{row.done ? "Done" : "Unfinished"}</span>
              </li>)}
            </ul> : <p className="text-sm text-muted-foreground">This sprint has no issues.</p>}
            {(page > 1 || details.hasNext) && <div className="flex items-center justify-between gap-2">
              <Button type="button" size="sm" variant="outline" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
              <span className="text-xs text-muted-foreground">Page {page}</span>
              <Button type="button" size="sm" variant="outline" disabled={busy || !details.hasNext} onClick={() => setPage(page + 1)}>Next</Button>
            </div>}
          </>}
          {mode.kind === "complete" && <div className="grid gap-1.5 text-sm font-medium">
            <label htmlFor="next-sprint">Move unfinished work to</label>
            <SelectOptions id="next-sprint" label="Move unfinished work to" name="nextSprintId" defaultValue="" options={[
              { value: "", label: "Backlog" },
              ...planned.map((sprint) => ({ value: sprint.id, label: sprint.name })),
            ]} />
          </div>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={close} disabled={busy}>{mode.kind === "history" ? "Close" : "Cancel"}</Button>
            {mode.kind !== "history" && <Button type="submit" aria-busy={busy} disabled={busy || (needResults && (!details?.previewToken || isFetching || Boolean(loadError)))}>{mode.kind === "edit" ? "Save changes" : title}</Button>}
          </div>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

const sprintDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

function sprintDateRange({ startsOn, endsOn }: Sprint) {
  return [startsOn, endsOn].filter((value) => value !== null).map((value) => sprintDate.format(new Date(value))).join(" – ");
}

function PlanningSection({ title, visible, total, actions, metadata, addIssue, addExisting, busy, initiallyExpanded = true, onExpandedChange, children }: {
  title: string; visible?: { count: number; points: number }; total?: { count: number; points: number };
  actions?: ReactNode; metadata?: ReactNode; addIssue?: () => void; addExisting?: () => void; busy: boolean; children: ReactNode;
  initiallyExpanded?: boolean; onExpandedChange?: (expanded: boolean) => void;
}) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const contentId = useId();

  return (
    <section aria-label={title} className="min-w-0">
      <WorkGroupHeader title={title} disclosure={{ expanded, contentId, toggle: () => {
        setExpanded(!expanded);
        onExpandedChange?.(!expanded);
      } }} actions={actions} details={<>
        {visible && total && <span className="flex flex-wrap gap-x-2">
          <span>{visible.count !== total.count && visible.count + " of "}{total.count} {total.count === 1 ? "issue" : "issues"}</span>
          <span>{visible.points !== total.points && visible.points + " of "}{total.points} pts</span>
        </span>}
        {metadata}
      </>} />
      <div id={contentId} hidden={!expanded}>
        {children}
        {addIssue && <div className="border-t border-border/65 px-2 pt-1">
          {addExisting ? <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="sm" aria-label={"Add issue to " + title} disabled={busy}
              className="justify-start px-3 font-medium text-muted-foreground hover:text-foreground" />}>
              <IconPlus aria-hidden /> Add issue <IconChevronDown aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-44">
              <DropdownMenuItem onClick={addIssue}>Create new issue</DropdownMenuItem>
              <DropdownMenuItem onClick={addExisting}>Add from backlog</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
            : <Button variant="ghost" size="sm" className="justify-start px-3 font-medium text-muted-foreground hover:text-foreground" aria-label={"Add issue to " + title} onClick={addIssue} disabled={busy}>
              <IconPlus aria-hidden /> Create issue
            </Button>}
        </div>}
      </div>
    </section>
  );
}

const emptyTotals = { count: 0, points: 0 };

export function PlanningView({ data, issues, filterKey, readOnly, busy, actions, create, showSprint, plan, moveSelected, addExisting, reorder, updateProperties, partialOrder }: {
  data: ProjectData; issues: IssueRow[]; filterKey: string; readOnly: boolean; busy: boolean; actions: IssueActions; partialOrder: boolean;
  create: (sprintId?: string) => void; showSprint: (mode: SprintDialogMode) => void;
  moveSelected: (issues: SprintMoveIssue[], sprintId: string | null) => Promise<boolean>;
  addExisting: (issues: SprintMoveIssue[], sprintId: string) => Promise<void>;
  plan: (id: string, sprintId: string | null) => void; reorder: (id: string, beforeId: string | null) => void;
  updateProperties: IssuePropertyChange;
}) {
  const [selection, setSelection] = useState({ filterKey, ids: new Map<string, string | null>() });
  const [addToSprint, setAddToSprint] = useState<Sprint>();
  const [showHistory, setShowHistory] = useState(false);
  const history = useInfiniteQuery({ ...completedSprintsQuery(data), enabled: showHistory });
  if (selection.filterKey !== filterKey) setSelection({ filterKey, ids: new Map() });
  const current = data.sprints.find((sprint) => sprint.phase === "active");
  const planned = data.sprints.filter((sprint) => sprint.phase === "planned");
  const live = current ? [current, ...planned] : planned;
  const completed = history.data?.pages.flatMap((page) => page.rows) ?? [];
  const ordered = [...issues].sort((left, right) => left.backlogRank - right.backlogRank || left.number - right.number);
  const groups = new Map<string | null, IssueRow[]>();
  const totals = new Map(data.planningTotals.map((total) => [total.sprintId, total]));
  for (const issue of ordered) {
    const group = groups.get(issue.sprintId) ?? [];
    group.push(issue);
    groups.set(issue.sprintId, group);
  }
  const destinations = [...live.map((sprint) => ({ id: sprint.id, name: sprint.name })), { id: null, name: "Backlog" }];
  const selectedRows = destinations.flatMap(({ id }) => groups.get(id) ?? []).filter((row) => selection.ids.get(row.id) === row.sprintId);
  const selectedIds = new Map(selectedRows.map((row) => [row.id, row.sprintId]));

  function toggle(row: IssueRow, checked: boolean) {
    const ids = new Map(selectedIds);
    if (!checked) ids.delete(row.id);
    else if (ids.size < sprintMoveLimit) ids.set(row.id, row.sprintId);
    setSelection({ filterKey, ids });
  }

  async function move(sprintId: string | null) {
    if (await moveSelected(selectedRows.map((row) => ({ id: row.id, fromSprintId: row.sprintId })), sprintId)) {
      setSelection({ filterKey, ids: new Map() });
    }
  }

  function visibleTotals(sprintId: string | null) {
    const rows = groups.get(sprintId) ?? [];
    return { count: rows.length, points: rows.reduce((sum, row) => sum + (row.points ?? 0), 0) };
  }

  function issueRows(sprintId: string | null, empty: string) {
    const rows = groups.get(sprintId) ?? [];
    if (!rows.length) {
      return <p className="px-3 py-4 text-muted-foreground">{totals.get(sprintId)?.count ? "No issues are visible in this section." : empty}</p>;
    }
    return <IssueList data={data} issues={rows} actions={actions} plan={readOnly || busy ? undefined : plan} reorder={readOnly || busy ? undefined : reorder}
      updateProperties={readOnly ? undefined : updateProperties} pending={busy} partialOrder={partialOrder}
      selection={readOnly ? undefined : { ids: selectedIds, atLimit: selectedRows.length >= sprintMoveLimit, disabled: busy, toggle }} showPoints />;
  }

  return (
    <div className="grid min-w-0 gap-4">
      <h2 className="sr-only">Sprint planning</h2>
      {!readOnly && selectedRows.length > 0 && (
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 rounded-md border bg-background p-1.5">
          <span role="status" className="px-2 font-medium">{selectedRows.length} selected{selectedRows.length === sprintMoveLimit && " (limit reached)"}</span>
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="outline" size="sm" disabled={busy} aria-busy={busy} />}>
              Move to <IconChevronDown aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent className="min-w-44">
              {destinations.map((target) => <DropdownMenuItem key={target.id ?? "backlog"} disabled={selectedRows.every((row) => row.sprintId === target.id)} onClick={() => void move(target.id)}>
                <span className="truncate">{target.name}</span>
              </DropdownMenuItem>)}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => setSelection({ filterKey, ids: new Map() })}>Clear selection</Button>
        </div>
      )}
      {live.map((sprint) => {
        const dateRange = sprintDateRange(sprint);
        const active = sprint.phase === "active";
        return (
          <PlanningSection
            key={sprint.id}
            title={sprint.name}
            visible={visibleTotals(sprint.id)}
            total={totals.get(sprint.id) ?? emptyTotals}
            busy={busy}
            metadata={<>
              {active && <span className="inline-flex items-center gap-1.5"><span aria-hidden className="size-1.5 rounded-full bg-action" />Active</span>}
              {dateRange && <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground"><IconCalendarWeek className="size-3.5" aria-hidden="true" />{dateRange}</span>}
            </>}
            actions={!readOnly && <>
              {!active && <Button variant="ghost" size="sm" disabled={busy} onClick={() => showSprint({ kind: "edit", sprint })}>Edit sprint</Button>}
              {!active && !current && <Button variant="outline" size="sm" disabled={busy} onClick={() => showSprint({ kind: "start", sprint })}>Start sprint</Button>}
              {active && <Button variant="outline" size="sm" disabled={busy} onClick={() => showSprint({ kind: "complete", sprint })}>Complete sprint</Button>}
            </>}
            addIssue={readOnly ? undefined : () => create(sprint.id)}
            addExisting={readOnly ? undefined : () => setAddToSprint(sprint)}
          >
            {sprint.goal && <p className="px-3 pt-2.5 pb-1 leading-5 whitespace-pre-wrap wrap-break-word text-muted-foreground sm:pl-8">{sprint.goal}</p>}
            {issueRows(sprint.id, readOnly || active ? "This sprint has no issues." : "Add an issue here, or assign an existing backlog issue to this sprint.")}
          </PlanningSection>
        );
      })}
      <PlanningSection title="Backlog" visible={visibleTotals(null)} total={totals.get(null) ?? emptyTotals} addIssue={readOnly ? undefined : () => create()} busy={busy}>
        {issueRows(null, "Your backlog is empty.")}
      </PlanningSection>
      {addToSprint && !readOnly && <AddBacklogIssues data={data} sprint={addToSprint} close={() => setAddToSprint(undefined)} move={addExisting} />}
      {data.completedSprintCount > 0 && <PlanningSection title="Completed sprints" initiallyExpanded={false} onExpandedChange={setShowHistory} busy={busy}
        metadata={<span className="text-xs tabular-nums text-muted-foreground">{data.completedSprintCount}</span>}>
        {history.isLoading && <LoadingStatus label="Loading completed sprints" className="py-4" />}
        {history.error && <div className="flex items-center gap-2 px-3 py-2">
          <p role="alert" className="text-sm text-destructive">{errorMessage(history.error)}</p>
          <Button size="sm" variant="outline" onClick={() => void history.refetch()}>Retry</Button>
        </div>}
        <ul className="grid gap-0.5 py-1">
          {completed.map((sprint) => <li key={sprint.id}>
            <Button variant="ghost" size="sm" className="grid h-auto min-h-10 w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-0 rounded-md px-3 py-2 text-left sm:grid-cols-[minmax(0,1fr)_auto_auto]"
              onClick={() => showSprint({ kind: "history", sprint })} aria-label={`View results for ${sprint.name}`}>
              <span className="truncate">{sprint.name}</span>
              <span className="col-start-1 row-start-2 truncate text-xs font-normal text-muted-foreground sm:col-start-2 sm:row-start-1">{sprintDateRange(sprint)}</span>
              <IconChevronRight aria-hidden className="col-start-2 row-span-2 row-start-1 text-muted-foreground sm:col-start-3 sm:row-span-1" />
            </Button>
          </li>)}
        </ul>
        {history.hasNextPage && <Button variant="ghost" size="sm" disabled={history.isFetching} onClick={() => void history.fetchNextPage()}>
          {history.isFetchingNextPage ? "Loading…" : "Load more completed sprints"}
        </Button>}
      </PlanningSection>}
    </div>
  );
}
