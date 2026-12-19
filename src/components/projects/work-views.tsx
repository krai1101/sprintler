"use client";

import { issuePath } from "@/lib/organization-paths";

import { IconArrowDown, IconArrowUp, IconChevronDown, IconChevronRight, IconDots, IconEye, IconEyeOff, IconPlus } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useState, useSyncExternalStore, type DragEvent, type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { PageLoading } from "@/components/page-loading";
import { errorMessage } from "@/lib/http";
import { issueSearchQuery } from "@/lib/project-queries";
import { issueKey, priorityLabels } from "@/lib/project-types";
import { cn } from "@/lib/utils";
import { IssueContextMenu, type IssueActions } from "./issue-actions";
import { Assignee, IssueStatusMark, Priority, issueStatusOptions, priorityOptions } from "./issue-meta";
import { IssueLabelChips } from "./issue-labels";
import { IssuePropertyPicker } from "./issue-property-picker";
import type { IssuePropertyChange, IssueRow, ProjectData } from "./types";

export const emptyFilters = { assignee: "", label: "", priority: "", status: "" };
export type Filters = typeof emptyFilters;
const dragKey = "application/x-sprintler-issue";
const boardColumnsChanged = "sprintler:board-columns-changed";

function subscribeToBoardColumns(notify: () => void) {
  window.addEventListener("storage", notify);
  window.addEventListener(boardColumnsChanged, notify);
  return () => {
    window.removeEventListener("storage", notify);
    window.removeEventListener(boardColumnsChanged, notify);
  };
}

export function WorkGroupHeader({ title, icon, details, actions, disclosure }: {
  title: string;
  icon?: ReactNode;
  details?: ReactNode;
  actions?: ReactNode;
  disclosure?: { expanded: boolean; contentId: string; toggle: () => void };
}) {
  return <header className="flex min-h-10 flex-wrap items-center gap-x-2 gap-y-1 rounded-lg bg-muted/65 px-2 py-1 sm:gap-x-3 sm:px-3">
    <h3 className="min-w-0 text-(length:--text-compact) font-medium">
      {disclosure ? <button type="button" aria-expanded={disclosure.expanded} aria-controls={disclosure.contentId}
        onClick={disclosure.toggle} className="flex min-h-7 max-w-full items-center gap-2 rounded-sm text-left outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <IconChevronDown aria-hidden className={cn("size-3.5 shrink-0 text-muted-foreground", !disclosure.expanded && "-rotate-90")} />
        {icon}<span className="truncate">{title}</span>
      </button> : <span className="flex items-center gap-2">{icon}<span className="truncate">{title}</span></span>}
    </h3>
    {details && <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground tabular-nums">{details}</div>}
    {actions && <div className="ml-auto flex flex-wrap items-center gap-1">{actions}</div>}
  </header>;
}

export function Board({ data, issues, statusTotals, partial, disabled, pending, actions, create, move }: {
  data: ProjectData; issues: IssueRow[]; disabled: boolean; pending: boolean; actions: IssueActions;
  statusTotals?: Record<string, number>; partial: boolean;
  create: (statusId: string) => void; move: (id: string, statusId: string, beforeId: string | null) => void;
}) {
  const [dragColumn, setDragColumn] = useState("");
  const preferenceKey = `sprintler-board-columns:${data.userId}:${data.project.id}`;
  const [unsavedColumns, setUnsavedColumns] = useState<{ key: string; ids: string[] }>();
  const savedColumns = useSyncExternalStore(subscribeToBoardColumns, () => {
    try { return localStorage.getItem(preferenceKey) ?? ""; } catch { return ""; }
  }, () => "");
  const hiddenIds = new Set(unsavedColumns?.key === preferenceKey ? unsavedColumns.ids : savedColumns.split(","));
  const hiddenColumns = data.statuses.filter(({ id }) => hiddenIds.has(id));
  const issuesByStatus = new Map<string, IssueRow[]>();
  for (const issue of [...issues].sort((a, b) => a.boardRank - b.boardRank || a.number - b.number)) {
    const rows = issuesByStatus.get(issue.statusId) ?? [];
    rows.push(issue);
    issuesByStatus.set(issue.statusId, rows);
  }

  function setColumnHidden(id: string, hidden: boolean) {
    const ids = data.statuses.filter((status) => status.id === id ? hidden : hiddenIds.has(status.id)).map((status) => status.id);
    try {
      localStorage.setItem(preferenceKey, ids.join(","));
      setUnsavedColumns(undefined);
      window.dispatchEvent(new Event(boardColumnsChanged));
    } catch {
      setUnsavedColumns({ key: preferenceKey, ids });
    }
  }

  function allowDrop(event: DragEvent, statusId: string) {
    if (disabled || pending || !event.dataTransfer.types.includes(dragKey)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    setDragColumn(statusId);
  }

  function drop(event: DragEvent, statusId: string, beforeId: string | null) {
    if (disabled || pending) return;
    const id = event.dataTransfer.getData(dragKey);
    if (!id) return;
    event.preventDefault();
    event.stopPropagation();
    setDragColumn("");
    if (id !== beforeId) move(id, statusId, beforeId);
  }

  return (
    <div role="region" aria-label="Issue board" tabIndex={0} className="relative grid min-h-32 w-full min-w-0 flex-1 auto-cols-[min(82vw,19rem)] grid-flow-col grid-rows-[minmax(0,1fr)] items-start gap-2.5 overflow-x-auto overflow-y-hidden pb-1 focus-visible:outline-2 focus-visible:outline-ring sm:auto-cols-[clamp(17rem,calc((100%_-_1.25rem)/3),22rem)]">
      {data.statuses.filter(({ id }) => !hiddenIds.has(id)).map((column) => {
        const rows = issuesByStatus.get(column.id) ?? [];
        const total = Math.max(rows.length, statusTotals?.[column.id] ?? 0);
        return (
          <section
            key={column.id}
            aria-label={column.name + " column"}
            onDragOver={(event) => allowDrop(event, column.id)}
            onDrop={(event) => drop(event, column.id, null)}
            className={cn("flex max-h-full min-h-20 min-w-0 flex-col rounded-lg bg-muted/40 transition-colors", dragColumn === column.id && "bg-action/8 ring-1 ring-inset ring-action/45")}
          >
            <header className="flex min-h-12 shrink-0 items-center gap-2 px-3">
              <IssueStatusMark category={column.category} name={column.name} decorative className="shrink-0" />
              <h3 className="min-w-0 truncate font-medium">{column.name}</h3>
              <span className="text-xs tabular-nums text-muted-foreground" aria-label={total + (partial && !statusTotals ? " issues loaded" : " issues")}>
                {total}{partial && !statusTotals ? " loaded" : ""}
              </span>
              <div className="ml-auto flex items-center gap-0.5">
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label={column.name + " column options"} />}><IconDots className="size-3.5" aria-hidden /></DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-36">
                    <DropdownMenuItem onClick={() => setColumnHidden(column.id, true)}><IconEyeOff aria-hidden /> Hide column</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                {!disabled && <Button variant="ghost" size="icon-xs" className="text-muted-foreground" aria-label={"Create issue in " + column.name} onClick={() => create(column.id)}><IconPlus className="size-3.5" aria-hidden /></Button>}
              </div>
            </header>
            <div tabIndex={rows.length ? 0 : undefined} aria-label={column.name + " issues"} role="group"
              className="relative grid min-h-0 flex-1 auto-rows-min grid-cols-1 content-start gap-2 overflow-y-auto px-2 pb-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
              {rows.map((issue) => (
                <IssueContextMenu key={issue.id} data={data} issue={issue} actions={actions} pending={pending}>
                <article
                  draggable={!disabled && !pending}
                  onDragStart={(event) => { event.dataTransfer.setData(dragKey, issue.id); event.dataTransfer.effectAllowed = "move"; }}
                  onDragEnd={() => setDragColumn("")}
                  onDrop={(event) => drop(event, column.id, issue.id)}
                  className="min-w-0 rounded-lg border border-border/75 bg-card shadow-xs transition-colors hover:bg-[color-mix(in_oklab,var(--card),var(--accent)_45%)]"
                >
                  <button type="button" onClick={(event) => { if (event.button === 0) actions.open(issue); }}
                    className="block w-full space-y-2 rounded-lg p-3 text-left focus-visible:outline-2 focus-visible:outline-ring">
                    <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="shrink-0 tabular-nums">{issueKey(data.project.key, issue.number)}</span>
                      {issue.parentTitle && <><IconChevronRight className="size-3 shrink-0" aria-hidden /><span className="truncate">{issue.parentTitle}</span></>}
                      <span className="ml-auto"><Assignee name={issue.assigneeName} compact /></span>
                    </span>
                    <span className="flex items-start gap-2 text-(length:--text-compact) leading-5 font-medium">
                      <IssueStatusMark category={column.category} name={column.name} className="mt-0.5 shrink-0" />
                      <span className="min-w-0 wrap-break-word">{issue.title}</span>
                    </span>
                    <span className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <span className="grid size-6 shrink-0 place-items-center rounded-full border border-border/75"><Priority value={issue.priority} /></span>
                      <IssueLabelChips labels={issue.labels} limit={3} />
                      {issue.points !== null && <Badge variant="outline" className="h-5 px-1.5">{issue.points} pts</Badge>}
                    </span>
                    <time className="block text-xs tabular-nums text-muted-foreground" dateTime={new Date(issue.createdAt).toISOString()}>Created {issueListDate.format(new Date(issue.createdAt))}</time>
                  </button>
                </article>
                </IssueContextMenu>
              ))}
            </div>
          </section>
        );
      })}
      {hiddenColumns.length > 0 && <details open className="max-h-full overflow-y-auto rounded-lg bg-muted/25 px-2 pb-2">
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-1.5 font-medium"><IconChevronDown className="size-3.5 text-muted-foreground" aria-hidden /> Hidden columns</summary>
        <ul className="grid gap-1.5">
          {hiddenColumns.map((column) => <li key={column.id}>
            <Button size="sm" variant="outline" aria-label={"Show " + column.name + " column"} onClick={() => setColumnHidden(column.id, false)}
              className="h-9 w-full justify-start rounded-lg px-2.5">
              <IssueStatusMark category={column.category} name={column.name} decorative />
              <span className="min-w-0 truncate">{column.name}</span>
              <IconEye className="ml-auto text-muted-foreground" aria-hidden />
            </Button>
          </li>)}
        </ul>
      </details>}
    </div>
  );
}

export function SearchableIssueList({ data, filters, actions, updateProperties, pending, enabled }: {
  data: ProjectData; filters: Filters; actions: IssueActions;
  updateProperties?: IssuePropertyChange; pending: boolean; enabled: boolean;
}) {
  const filterKey = JSON.stringify(filters);
  const [pagination, setPagination] = useState({ filterKey, page: 1 });
  if (pagination.filterKey !== filterKey) setPagination({ filterKey, page: 1 });
  const { page } = pagination;
  const parameters = new URLSearchParams(Object.entries(filters).filter(([, value]) => Boolean(value)));
  parameters.set("view", "issues");
  parameters.set("page", String(page));
  const search = parameters.toString();
  const remote = useQuery({ ...issueSearchQuery(data, search), enabled });
  const visible = remote.data;
  return <div className="grid gap-4">
    {remote.isError && !remote.isFetching ? <div role="alert" className="flex items-center gap-2 text-(length:--text-compact) text-destructive">{errorMessage(remote.error)}<Button variant="outline" size="sm" onClick={() => void remote.refetch()}>Retry</Button></div>
      : visible ? <IssueList data={data} issues={visible.issues} actions={actions} updateProperties={updateProperties} pending={pending} />
      : <PageLoading label="Loading issues" />}
    {(page > 1 || visible?.hasNext) && <div className="flex items-center justify-end gap-2 text-(length:--text-compact) text-muted-foreground">
      <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPagination({ filterKey, page: page - 1 })}>Previous</Button>
      Page {page}
      <Button variant="outline" size="sm" disabled={!visible?.hasNext} onClick={() => setPagination({ filterKey, page: page + 1 })}>Next</Button>
    </div>}
  </div>;
}

const issueListDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

export function IssueList({ data, issues, actions, plan, reorder, updateProperties, pending = false, selection, partialOrder = false, showPoints = false }: {
  data: ProjectData; issues: IssueRow[]; actions: IssueActions;
  plan?: (id: string, sprintId: string | null) => void;
  reorder?: (id: string, beforeId: string | null) => void;
  updateProperties?: IssuePropertyChange;
  pending?: boolean;
  selection?: { ids: ReadonlyMap<string, string | null>; atLimit: boolean; disabled: boolean; toggle: (issue: IssueRow, checked: boolean) => void };
  partialOrder?: boolean;
  showPoints?: boolean;
}) {
  const statuses = new Map(data.statuses.map((status) => [status.id, status]));
  const statusOptions = issueStatusOptions(data.statuses);
  const sprints = data.sprints.filter((sprint) => sprint.phase !== "completed");
  if (!issues.length) return <p className="rounded-xl border border-dashed bg-card px-4 py-8 text-center text-(length:--text-compact) text-muted-foreground">No issues here.</p>;

  return (
    <ul className="grid gap-0.5 py-1">
      {issues.map((issue, index) => {
        const key = issueKey(data.project.key, issue.number);
        const selected = selection?.ids.has(issue.id) ?? false;
        const status = statuses.get(issue.statusId);
        const statusMark = <IssueStatusMark name={status?.name ?? "Unknown"} category={status?.category} decorative={Boolean(updateProperties)} />;
        const planningItems = (plan || reorder) && <>
          {plan && <DropdownMenuSub>
            <DropdownMenuSubTrigger>Move to</DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="min-w-40">
              <DropdownMenuRadioGroup value={issue.sprintId ?? ""} onValueChange={(sprintId) => plan(issue.id, sprintId || null)}>
                <DropdownMenuRadioItem value="" closeOnClick>Backlog</DropdownMenuRadioItem>
                {sprints.map((sprint) => <DropdownMenuRadioItem key={sprint.id} value={sprint.id} closeOnClick>{sprint.name}</DropdownMenuRadioItem>)}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>}
          {reorder && <>
            {plan && <DropdownMenuSeparator />}
            <DropdownMenuItem disabled={index === 0} onClick={() => reorder(issue.id, issues[index - 1].id)}><IconArrowUp aria-hidden /> Move up</DropdownMenuItem>
            <DropdownMenuItem disabled={index === issues.length - 1 || (partialOrder && index + 2 >= issues.length)} onClick={() => reorder(issue.id, issues[index + 2]?.id ?? null)}><IconArrowDown aria-hidden /> Move down</DropdownMenuItem>
          </>}
        </>;
        const menu = { data, issue, actions, pending, planningItems };
        return (
          <IssueContextMenu key={issue.id} {...menu}>
            <li className={cn("group/issue-row flex min-h-10 min-w-0 items-center gap-1 rounded-md px-2 text-(length:--text-compact) sm:gap-2 sm:px-3",
              selected ? "bg-action/8 hover:bg-action/12" : "hover:bg-muted/55 focus-within:bg-muted/40")}>
              {selection && <label className="grid size-5 shrink-0 cursor-pointer place-items-center">
                <ActionTooltip label="Select to move between sprints or backlog" render={<input type="checkbox" className={cn("size-3.5 cursor-pointer accent-action",
                  selection.ids.size === 0 && "opacity-0 group-hover/issue-row:opacity-100 group-focus-within/issue-row:opacity-100 [@media(hover:none)]:opacity-100")}
                  aria-label={"Select " + key + " " + issue.title}
                  checked={selected} disabled={selection.disabled || (selection.atLimit && !selected)}
                  onChange={(event) => selection.toggle(issue, event.currentTarget.checked)} />} />
              </label>}
              {updateProperties ? <>
                <IssuePropertyPicker label={`Change priority for ${key}: ${priorityLabels[issue.priority]}`} value={issue.priority} options={priorityOptions}
                  onChange={(priority) => updateProperties(issue.id, { priority })} disabled={pending} className="size-6 p-0">
                  <Priority value={issue.priority} decorative />
                </IssuePropertyPicker>
                <IssuePropertyPicker label={`Change status for ${key}: ${status?.name ?? "Unknown"}`} value={issue.statusId} options={statusOptions}
                  onChange={(statusId) => updateProperties(issue.id, { statusId })} disabled={pending} className="size-6 p-0">
                  {statusMark}
                </IssuePropertyPicker>
              </> : <>
                <span className="grid size-6 shrink-0 place-items-center"><Priority value={issue.priority} /></span>
                <span className="grid size-6 shrink-0 place-items-center">{statusMark}</span>
              </>}
              <a href={issuePath(data.project.workspaceSlug, data.project.key, issue.number, issue.title)}
                onClick={(event) => {
                  if (event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                  event.preventDefault();
                  actions.open(issue);
                }} className="flex min-w-0 flex-1 items-center gap-2 rounded-sm py-2.5 text-left focus-visible:outline-2 focus-visible:outline-ring sm:gap-3">
                <span className="sr-only shrink-0 text-xs text-muted-foreground tabular-nums sm:not-sr-only sm:min-w-[7ch]">{key}</span>
                <span className="min-w-0 truncate font-medium">{issue.title}</span>
              </a>
              <span className="hidden min-w-0 max-w-[25%] sm:block"><IssueLabelChips labels={issue.labels} limit={2} /></span>
              <Assignee name={issue.assigneeName} compact />
              {showPoints ? <span className="hidden min-w-12 shrink-0 text-right text-xs text-muted-foreground tabular-nums md:block">
                {issue.points !== null && `${issue.points} pts`}
              </span> : <time className="hidden min-w-12 shrink-0 text-right text-xs text-muted-foreground tabular-nums md:block"
                dateTime={new Date(issue.createdAt).toISOString()}>{issueListDate.format(new Date(issue.createdAt))}</time>}
            </li>
          </IssueContextMenu>
        );
      })}
    </ul>
  );
}
