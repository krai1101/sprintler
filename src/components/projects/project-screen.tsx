"use client";

import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { IconCalendarWeek, IconLayoutKanban, IconList, IconListDetails, IconPlus } from "@tabler/icons-react";
import { PageLoading } from "@/components/page-loading";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { returnToHistoryEntry } from "@/lib/history-navigation";
import { apiRequest, errorMessage } from "@/lib/http";
import { issuePath, parseIssuePath, spacePath } from "@/lib/organization-paths";
import { issueDetailsKey, issueDetailsQuery, planningIssuesQuery, projectQuery, workspaceQueryKey } from "@/lib/project-queries";
import { plannedSprintLimit, type SprintMoveIssue } from "@/lib/project-types";
import { spaceDirectoryKey } from "@/lib/settings-queries";
import { formatSprintDates } from "@/lib/sprint-dates";
import { cn } from "@/lib/utils";
import { CreateIssueDialog, IssueScreen } from "./issue-editor";
import { PlanningView, SprintDialog, type SprintDialogMode } from "./sprint-planning";
import type { IssueDetails, IssueLinkTarget, IssuePatchResult, IssuePropertyChange, IssueRow, PatchIssue, ProjectData, ProjectMutation } from "./types";
import { FilterBar } from "./issue-filters";
import type { IssueActions } from "./issue-actions";
import { Board, SearchableIssueList, WorkGroupHeader, emptyFilters } from "./work-views";

const spaceViews = [
  { id: "board", label: "Board", icon: IconLayoutKanban },
  { id: "backlog", label: "Backlog", icon: IconListDetails },
  { id: "issues", label: "Issues", icon: IconList },
] as const;
type SpaceView = typeof spaceViews[number]["id"];
type CreateTarget = Parameters<typeof CreateIssueDialog>[0]["target"];
type BoardMove = { id: string; statusId: string; beforeId: string | null };

function previewBoardMove(issues: IssueRow[], move: BoardMove) {
  const issue = issues.find((row) => row.id === move.id);
  if (!issue) return issues;
  const destination = issues.filter((row) => row.id !== issue.id && row.statusId === move.statusId)
    .sort((a, b) => a.boardRank - b.boardRank || a.number - b.number);
  const before = move.beforeId ? destination.findIndex((row) => row.id === move.beforeId) : destination.length;
  if (before < 0) return issues;
  destination.splice(before, 0, issue);
  const ranks = new Map(destination.map((row, index) => [row.id, index + 1]));
  return issues.map((row) => {
    const boardRank = ranks.get(row.id);
    return boardRank === undefined ? row : { ...row, statusId: move.statusId, boardRank };
  });
}

export function ProjectScreen({ initial, preferredView, viewerName }: {
  initial: ProjectData;
  preferredView: SpaceView | "auto";
  viewerName: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const queryClient = useQueryClient();
  const spaceQuery = projectQuery(initial);
  const { data = initial } = useQuery(spaceQuery);
  const [filters, setFilters] = useState(emptyFilters);
  const [issueDialog, setIssueDialog] = useState<CreateTarget>();
  const [openingIssue, setOpeningIssue] = useState<IssueLinkTarget>();
  const [sprintDialog, setSprintDialog] = useState<SprintDialogMode>();
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const [boardMoves, setBoardMoves] = useState<BoardMove[]>([]);
  const quickSaving = useRef(false);
  const patchQueue = useRef<Promise<unknown>>(Promise.resolve());
  const issueOrigin = useRef<{ url: URL; scroll: number; element: HTMLElement | null } | null>(null);
  const lastIssue = useRef<string | null>(null);
  const { project } = data;
  const active = data.sprints.find((sprint) => sprint.phase === "active");
  const atSprintLimit = data.sprints.filter((sprint) => sprint.phase === "planned").length >= plannedSprintLimit;
  const issueNumber = parseIssuePath(pathname)?.number;
  const selection = issueNumber === undefined ? null : String(issueNumber);
  const requested = selection ? params.get("from") ?? params.get("view") ?? "issues" : params.get("view") ?? preferredView;
  const defaultView = project.kind === "scrum" && !active ? "backlog" : "board";
  const view: SpaceView = requested === "board" || requested === "issues" ? requested
    : requested === "backlog" && project.kind === "scrum" ? "backlog" : defaultView;
  const viewLabel = spaceViews.find((item) => item.id === view)?.label ?? "space";
  const projectUrl = spacePath(project.workspaceSlug, project.key);
  const api = "/api/projects/" + project.id;
  const readOnly = Boolean(project.archivedAt) || !data.canWrite;
  const createFromHeader = !readOnly && params.get("create") === "issue";
  const createTarget = issueDialog ?? (createFromHeader ? {} : undefined);
  const parameters = new URLSearchParams(Object.entries(filters).filter(([, value]) => Boolean(value)));
  parameters.set("view", view);
  const search = parameters.toString();
  const hasPlanningView = view === "backlog" || (view === "board" && (project.kind === "kanban" || !!active));
  const planning = useInfiniteQuery({ ...planningIssuesQuery(data, search), enabled: hasPlanningView && !selection });
  const loadingPlanning = hasPlanningView && !planning.data && (planning.isPending || planning.isFetching);
  const rows = [...new Map(planning.data?.pages.flatMap(({ issues }) => issues.map((row) => [row.id, row] as const))).values()];
  const scopedRows = view === "board" && project.kind === "scrum"
    ? rows.filter((issue) => issue.sprintId === active?.id)
    : rows;
  const visibleIssues = view === "board"
    ? boardMoves.reduce(previewBoardMove, scopedRows).filter((issue) => !filters.status || issue.statusId === filters.status)
    : scopedRows;
  const baseBoardTotals = planning.data?.pages[0]?.statusTotals;
  let boardTotals = baseBoardTotals;
  if (baseBoardTotals && boardMoves.length) {
    const optimisticTotals = { ...baseBoardTotals };
    for (const { statusId } of scopedRows) optimisticTotals[statusId] = (optimisticTotals[statusId] ?? 0) - 1;
    for (const { statusId } of visibleIssues) optimisticTotals[statusId] = (optimisticTotals[statusId] ?? 0) + 1;
    boardTotals = optimisticTotals;
  }
  const activeTotal = active ? data.planningTotals.find(({ sprintId }) => sprintId === active.id) : undefined;
  const completeCount = activeTotal?.done ?? 0;
  const sprintIssueCount = activeTotal?.count ?? 0;
  const sprintDates = active && formatSprintDates(active);
  const showFilters = view === "issues" || hasPlanningView;
  const boardView = view === "board" && hasPlanningView && !selection;
  const previewTitle = openingIssue && openingIssue.number === issueNumber ? openingIssue.title : undefined;

  function openIssue(issue: IssueLinkTarget) {
    const url = new URL(window.location.href);
    if (!parseIssuePath(url.pathname)) {
      issueOrigin.current = {
        url: new URL(url),
        scroll: document.getElementById("workspace-content")?.scrollTop ?? 0,
        element: document.activeElement instanceof HTMLElement ? document.activeElement : null,
      };
    }
    url.pathname = issuePath(project.workspaceSlug, project.key, issue.number, issue.title);
    if (view === "issues") url.searchParams.delete("from");
    else url.searchParams.set("from", view);
    url.searchParams.delete("view");
    url.searchParams.delete("issue");
    url.searchParams.delete("create");
    if (url.href !== window.location.href) {
      setOpeningIssue(issue);
      void queryClient.prefetchQuery(issueDetailsQuery(data, issue.number));
      window.history.pushState(null, "", url);
    }
  }

  async function copyIssueLink(issue: IssueLinkTarget) {
    const path = issuePath(project.workspaceSlug, project.key, issue.number, issue.title);
    try {
      await navigator.clipboard.writeText(new URL(path, window.location.origin).href);
      setNotice("Issue link copied.");
    } catch (error) {
      setNotice(errorMessage(error));
    }
  }

  const issueActions: IssueActions = { open: openIssue, copyLink: copyIssueLink, update: readOnly ? undefined : quickUpdate };

  useEffect(() => {
    const content = document.getElementById("workspace-content");
    if (selection) {
      (document.getElementById("issue-screen-title") ?? document.getElementById("issue-screen"))?.focus({ preventScroll: true });
      content?.scrollTo(0, 0);
    } else if (lastIssue.current) {
      issueOrigin.current?.element?.focus({ preventScroll: true });
      content?.scrollTo(0, issueOrigin.current?.scroll ?? 0);
    }
    lastIssue.current = selection;
  }, [selection]);

  function changeView(next: SpaceView, replace = false) {
    const url = new URL(window.location.href);
    url.pathname = projectUrl;
    url.searchParams.set("view", next);
    url.searchParams.delete("from");
    url.searchParams.delete("issue");
    url.searchParams.delete("scope");
    if (url.href !== window.location.href) {
      if (replace) window.history.replaceState(null, "", url);
      else window.history.pushState(null, "", url);
    }
    setNotice("");
    document.getElementById("workspace-content")?.scrollTo(0, 0);
  }

  function closeIssue() {
    const origin = issueOrigin.current?.url;
    if (origin?.pathname === projectUrl && returnToHistoryEntry(origin.href, (url) => {
      const issue = parseIssuePath(url.pathname);
      return issue?.organization === project.workspaceSlug && issue.space === project.key;
    })) return;
    changeView(view, true);
  }

  async function reloadSpace() {
    try {
      await queryClient.fetchQuery({ ...spaceQuery, staleTime: 0 });
    } catch {
      setNotice("Change saved. Reload the page to see the latest data.");
    }
  }

  function invalidateSearch() {
    void queryClient.invalidateQueries({
      queryKey: [...workspaceQueryKey(data.userId, project.workspaceId), "search"], refetchType: "none",
    });
    return queryClient.invalidateQueries({ queryKey: [...spaceQuery.queryKey, "issue-search"] });
  }

  const patchIssue: PatchIssue = (id, fields) => {
    const save = patchQueue.current.catch(() => {}).then(async () => {
      await queryClient.cancelQueries({ queryKey: spaceQuery.queryKey, exact: true });
      const detailPrefix = [...spaceQuery.queryKey, "issue"];
      const commentsBeforeSave = queryClient.getQueriesData<IssueDetails>({ queryKey: detailPrefix })
        .find(([, cached]) => cached?.id === id)?.[1]?.comments;
      const issue = await apiRequest<IssuePatchResult>(api + "/issues/" + id, { method: "PATCH", json: fields });
      const detailKey = issueDetailsKey(data, issue.number);
      await queryClient.cancelQueries({ queryKey: detailKey, exact: true });
      if ("title" in fields || "parentId" in fields || "labelIds" in fields || "statusId" in fields || "assigneeId" in fields) {
        void queryClient.invalidateQueries({ queryKey: detailPrefix, refetchType: "none" });
      }
      queryClient.setQueryData<IssueDetails>(detailKey, (current) => ({
        ...issue,
        comments: current && current.comments !== commentsBeforeSave ? current.comments : issue.comments,
        more: current && current.comments !== commentsBeforeSave ? { ...issue.more, comments: current.more.comments } : issue.more,
      }));
      void queryClient.invalidateQueries({ queryKey: [...detailKey, "section", "history"] });
      if ("sprintId" in fields || "points" in fields || ("statusId" in fields && project.kind === "scrum")) {
        await reloadSpace();
      }
      if (Object.keys(fields).some((field) => ["title", "labelIds", "statusId", "priority", "assigneeId", "sprintId", "points", "parentId", "rankMode"].includes(field))) {
        await invalidateSearch();
      }
      return issue;
    });
    patchQueue.current = save;
    return save;
  };

  const mutate: ProjectMutation = async (path, method, json) => {
    await queryClient.cancelQueries({ queryKey: spaceQuery.queryKey, exact: true });
    await apiRequest(api + path, { method, json });
    if ((path === "/issues" && method === "POST") || (path.startsWith("/issues/") && method === "DELETE")) {
      void queryClient.invalidateQueries({
        queryKey: spaceDirectoryKey(data.userId, project.workspaceId), refetchType: "none",
      });
    }
    void queryClient.invalidateQueries({
      queryKey: [...spaceQuery.queryKey, "issue"], refetchType: path === "/issues" && method === "POST" ? "active" : "none",
    });
    await Promise.all([
      invalidateSearch(), reloadSpace(),
      path.startsWith("/sprints/") ? queryClient.invalidateQueries({ queryKey: [...spaceQuery.queryKey, "completed-sprints"] }) : undefined,
    ]);
    if (path === "") router.refresh();
  };

  async function moveIssues(issues: SprintMoveIssue[], sprintId: string | null) {
    try {
      await mutate("/issues/sprint", "PATCH", { issues, sprintId });
    } catch (error) {
      try {
        await queryClient.fetchQuery({ ...spaceQuery, staleTime: 0 });
      } catch {
        // Report the original mutation error even if the refresh failed.
      }
      throw error;
    }
  }

  async function quickMutation(save: () => Promise<unknown>) {
    if (quickSaving.current) return false;
    quickSaving.current = true;
    setPending(true);
    setNotice("");
    try {
      await save();
      return true;
    } catch (error) {
      setNotice(errorMessage(error));
      return false;
    } finally {
      quickSaving.current = false;
      setPending(false);
    }
  }

  function quickUpdate(id: string, json: Record<string, unknown>) {
    void quickMutation(() => patchIssue(id, json));
  }

  async function moveBoardIssue(id: string, statusId: string, beforeId: string | null) {
    const move = { id, statusId, beforeId };
    setNotice("");
    setBoardMoves((moves) => [...moves, move]);
    try {
      await patchIssue(id, { statusId, beforeId, rankMode: "board" });
    } catch (error) {
      setNotice(errorMessage(error));
    } finally {
      setBoardMoves((moves) => moves.filter((pendingMove) => pendingMove !== move));
    }
  }

  const updateProperties: IssuePropertyChange = (id, fields) => quickMutation(() => patchIssue(id, fields));

  return (
    <div className={cn("flex min-w-0 flex-1 flex-col", boardView && "min-h-0")}>
      <div className={cn("flex flex-1 flex-col text-(length:--text-compact)", selection && "hidden", boardView && "min-h-0")} hidden={Boolean(selection)}>
        <FilterBar data={data} filters={filters} change={setFilters} showFilters={showFilters} renderHeader={(filter) => (
          <header className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 border-b border-border/70 px-3 py-2 sm:gap-x-4 sm:px-4">
            <div className="grid min-w-0 gap-1">
              <div className="flex min-h-7 flex-wrap items-center gap-2">
                <h1 className="min-w-0 wrap-break-word leading-5 font-semibold">{project.name}</h1>
                <span className="text-xs text-muted-foreground tabular-nums">{project.key}</span>
                {project.archivedAt && <Badge variant="secondary">Archived</Badge>}
                {!data.canWrite && <Badge variant="secondary">Read-only</Badge>}
              </div>
              {project.description && <p className="max-w-2xl text-xs text-muted-foreground">{project.description}</p>}
            </div>
            <nav aria-label="Space views" className="flex min-w-0 gap-1 overflow-x-auto rounded-full text-xs max-sm:order-last max-sm:basis-full">
              {spaceViews.filter(({ id }) => project.kind === "scrum" || id !== "backlog").map((item) => {
                const Icon = item.icon;
                return <Link key={item.id} href={projectUrl + "?view=" + item.id} scroll={false} aria-current={view === item.id ? "page" : undefined}
                  className={cn("inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-border/80 px-2.5 font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                    view === item.id ? "bg-muted text-foreground" : "bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground")}
                  onClick={(event) => {
                    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    changeView(item.id);
                  }}><Icon className="size-3.5" aria-hidden /> {item.label}</Link>;
              })}
            </nav>
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {!readOnly && view === "backlog" && <>
                {atSprintLimit && <span className="text-xs text-muted-foreground">Sprint limit reached ({plannedSprintLimit})</span>}
                <Button variant="ghost" size="sm" disabled={atSprintLimit} onClick={() => setSprintDialog({ kind: "create" })}>
                  <IconPlus className="size-3.5" aria-hidden /> New sprint
                </Button>
              </>}
              {!readOnly && (view === "issues" || boardView) && <Button variant="ghost" size="sm"
                onClick={() => setIssueDialog(view === "board" ? { sprintId: active?.id } : {})}><IconPlus className="size-3.5" aria-hidden /> New issue</Button>}
              {filter}
            </div>
          </header>
        )} />
        <div aria-busy={pending} className={cn("min-w-0 flex-1 gap-3 px-3 pt-2.5 sm:px-4",
          boardView ? "flex min-h-0 flex-col pb-2" : "grid grid-cols-1 content-start pb-6")}>
            {view === "board" && active && <section aria-label="Active sprint">
              <WorkGroupHeader title={active.name} icon={<IconCalendarWeek aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />}
                details={<>
                  {sprintDates && <span>{sprintDates}</span>}
                  <span>{completeCount} of {sprintIssueCount} done</span>
                  <progress aria-label="Sprint completion" className="h-1 w-16 appearance-none overflow-hidden rounded-full bg-border [&::-moz-progress-bar]:bg-action [&::-webkit-progress-bar]:bg-border [&::-webkit-progress-value]:bg-action" max={Math.max(sprintIssueCount, 1)} value={completeCount} />
                  {active.goal && <span className="min-w-0 wrap-break-word sm:border-l sm:pl-2">{active.goal}</span>}
                </>}
                actions={!readOnly && <Button size="sm" variant="outline" onClick={() => setSprintDialog({ kind: "complete", sprint: active })}>Complete sprint</Button>} />
            </section>}
            {notice && <p role="status" className="rounded-md border bg-muted px-3 py-2">{notice}</p>}
            {hasPlanningView && planning.isError && !planning.isFetching && <p role="alert" className="flex items-center gap-2 text-destructive">
              {errorMessage(planning.error)} <Button variant="outline" size="sm" onClick={() => void (planning.isFetchNextPageError ? planning.fetchNextPage() : planning.refetch())}>Retry</Button>
            </p>}
            {loadingPlanning && <PageLoading label={boardView ? "Loading board" : "Loading backlog"} className={boardView ? "min-h-32 flex-1" : undefined} />}
            {view === "board" && (
              <>
                {project.kind === "scrum" && !active ? <section className="grid justify-items-start gap-3 rounded-xl border bg-card p-6 sm:p-8">
                  <IconCalendarWeek className="size-5 text-primary" aria-hidden="true" />
                  <h2 className="font-semibold">The board opens when a sprint starts</h2>
                  <p className="text-muted-foreground">Use the backlog to add issues and get the next sprint ready.</p>
                  <Button variant="outline" size="sm" onClick={() => changeView("backlog")}>Go to backlog</Button>
                </section> : planning.data && <Board data={data} issues={visibleIssues} statusTotals={boardTotals}
                  partial={planning.hasNextPage} disabled={readOnly} pending={pending} actions={issueActions}
                  create={(statusId) => setIssueDialog({ statusId, sprintId: active?.id })}
                  move={moveBoardIssue} />}
              </>
            )}
            {view === "backlog" && planning.data && <PlanningView data={data} issues={visibleIssues} filterKey={search} readOnly={readOnly} busy={pending} actions={issueActions}
              partialOrder={planning.hasNextPage || Object.values(filters).some(Boolean)}
              create={(sprintId) => setIssueDialog({ sprintId })} showSprint={setSprintDialog} updateProperties={updateProperties}
              plan={(id, sprintId) => quickUpdate(id, { sprintId })}
              moveSelected={(issues, sprintId) => quickMutation(() => moveIssues(issues, sprintId))}
              addExisting={moveIssues}
              reorder={(id, beforeId) => quickUpdate(id, { beforeId, rankMode: "backlog" })} />}
            {hasPlanningView && planning.hasNextPage && <Button variant="outline" size="sm" className="self-center justify-self-center"
              aria-busy={planning.isFetchingNextPage} disabled={pending || planning.isFetching}
              onClick={() => void planning.fetchNextPage()}>Load more issues</Button>}
            {view === "issues" && <SearchableIssueList data={data} filters={filters} enabled={!selection} actions={issueActions} pending={pending}
              updateProperties={readOnly ? undefined : updateProperties} />}
        </div>
      </div>
      {selection && <IssueScreen key={selection} selection={selection} previewTitle={previewTitle} data={data} viewerName={viewerName} backTo={viewLabel}
        close={closeIssue} openIssue={openIssue} createChild={setIssueDialog} mutate={mutate} patchIssue={patchIssue} readOnly={readOnly} />}
      {createTarget && <CreateIssueDialog data={data} target={createTarget} close={() => {
        setIssueDialog(undefined);
        if (createFromHeader) {
          const url = new URL(window.location.href);
          url.searchParams.delete("create");
          window.history.replaceState(null, "", url);
        }
      }} mutate={mutate} />}
      {sprintDialog && <SprintDialog data={data} mode={sprintDialog} close={() => setSprintDialog(undefined)} mutate={mutate} onSuccess={() => {
        if (sprintDialog.kind === "start") changeView("board");
        if (sprintDialog.kind === "complete") changeView("backlog");
      }} />}
    </div>
  );
}
