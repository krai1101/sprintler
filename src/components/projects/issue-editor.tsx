"use client";

import { Form } from "@/components/ui/form";

import { Switch } from "@base-ui/react/switch";
import { useQuery } from "@tanstack/react-query";
import { IconArrowLeft, IconChevronRight, IconCircleCheck, IconCircleDotted, IconCirclePlay, IconDots, IconLink, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import Link from "next/link";
import { useContext, useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { WorkspaceSidebarControls } from "@/components/workspace-sidebar-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectOptions } from "@/components/ui/select";
import { LoadingStatus, Spinner } from "@/components/ui/spinner";
import { ActionTooltip } from "@/components/ui/tooltip";
import { errorMessage } from "@/lib/http";
import { issuePath, parseIssuePath, spacePath } from "@/lib/organization-paths";
import { issueDetailsQuery, issueSearchQuery } from "@/lib/project-queries";
import { issueKey, priorityLabels } from "@/lib/project-types";
import { descriptionLimit } from "@/lib/rich-text";
import { formatSprintDates } from "@/lib/sprint-dates";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { Assignee, IssueStatusMark, Priority, issueStatusOptions, priorityOptions } from "./issue-meta";
import { AssigneePicker } from "./assignee-picker";
import { InlineIssueField } from "./inline-issue-field";
import { ComposerPropertyPicker, IssuePropertyPicker } from "./issue-property-picker";
import { IssueLabelChips, IssueLabelPicker } from "./issue-labels";
import type { IssueTypeDefinition } from "@/lib/issue-catalog";
import { IssueComments } from "./issue-comments";
import { ActivityTime, useActivityTime } from "./activity-time";
import { MoreIssueItems, useIssueSection } from "./issue-section";
import { RichText } from "./rich-text";
import { RichTextInput } from "./rich-text-input";
import type { IssueDetails, IssueLinkTarget, PatchIssue, ProjectData, ProjectMutation } from "./types";

type CreateTarget = { statusId?: string; sprintId?: string | null; parentId?: string };
const issueTitleClass = "mt-8 mb-2 py-1.5 wrap-break-word text-2xl leading-8 font-semibold tracking-tight outline-none";

function Field({ children, label }: { children: ReactNode; label: string }) {
  return <div className="grid min-w-0 gap-1.5 text-sm font-medium"><span>{label}</span>{children}</div>;
}

function IssueFormSelect({ label, name, defaultValue, options, compact }: {
  label: string;
  name: string;
  defaultValue?: string;
  options: { value: string; label: string; icon?: ReactNode; triggerLabel?: string }[];
  compact: boolean;
}) {
  return compact ? <ComposerPropertyPicker label={label} name={name} defaultValue={defaultValue} options={options} />
    : <Field label={label}><SelectOptions label={label} name={name} defaultValue={defaultValue} options={options} /></Field>;
}

function value(form: FormData, key: string) {
  return String(form.get(key) ?? "");
}

function issueProperties(form: FormData) {
  return {
    priority: value(form, "priority"),
    statusId: value(form, "statusId") || undefined, assigneeId: value(form, "assigneeId") || null,
    parentId: value(form, "parentId") || null,
  };
}

function ParentIssueField({ data, record }: { data: ProjectData; record: IssueDetails }) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(record.parent && record.parentId
    ? { id: record.parentId, ...record.parent } : undefined);
  const debounced = useDebouncedValue(query.trim(), 140);
  const results = useQuery(issueSearchQuery(data, new URLSearchParams({ query: debounced }).toString()));
  const choices = results.data?.issues.filter(({ id }) => id !== record.id) ?? [];
  const parents = selected && !choices.some(({ id }) => id === selected.id) ? [selected, ...choices] : choices;

  return <Field label="Parent issue">
    <Input aria-label="Search possible parent issues" placeholder="Search by issue title or ID…" maxLength={200}
      value={query} onChange={(event) => setQuery(event.target.value)} />
    <SelectOptions label="Parent issue" name="parentId" value={selected?.id ?? ""}
      onValueChange={(id) => setSelected(parents.find((parent) => parent.id === id))}
      options={[
        { value: "", label: "None" },
        ...parents.map((parent) => ({ value: parent.id, label: issueKey(data.project.key, parent.number) + " · " + parent.title })),
      ]} />
    {results.isError && <p role="alert" className="text-xs text-destructive">Could not load parent issues.</p>}
  </Field>;
}

function Fields({ data, record, target, typeControl }: {
  data: ProjectData; record?: IssueDetails; target?: CreateTarget; typeControl?: ReactNode;
}) {
  const statusId = record?.statusId ?? target?.statusId ?? data.statuses.find((status) => status.category === "todo")?.id ?? data.statuses[0]?.id;
  const [assignee, setAssignee] = useState({ id: record?.assigneeId ?? "", name: record?.assigneeName ?? null });
  const assigneePicker = <AssigneePicker scope={data} compact={Boolean(typeControl)} value={assignee.id} assigneeName={assignee.name}
    unassignedLabel={typeControl ? "Assignee" : undefined} onChange={(id, name) => setAssignee({ id, name })} />;

  return (
    <div className="grid gap-3">
      <div className={typeControl ? "flex min-w-0 flex-wrap items-center gap-2" : "grid gap-3 sm:grid-cols-2"}>
        {typeControl}
        <IssueFormSelect label="Status" name="statusId" defaultValue={statusId} compact={Boolean(typeControl)}
          options={issueStatusOptions(data.statuses)} />
        <input type="hidden" name="assigneeId" value={assignee.id} />
        {typeControl ? assigneePicker : <Field label="Assignee">{assigneePicker}</Field>}
        <IssueFormSelect label="Priority" name="priority" defaultValue={record?.priority ?? "none"} compact={Boolean(typeControl)}
          options={priorityOptions.map((option) => ({ ...option, triggerLabel: option.value === "none" ? "Priority" : undefined }))} />
        {record && <ParentIssueField data={data} record={record} />}
      </div>
    </div>
  );
}

export function CreateIssueDialog({ data, target, close, mutate, pendingContent }: {
  data?: ProjectData; target: CreateTarget; close: () => void; mutate: ProjectMutation;
  pendingContent?: { spaceName: string; body: ReactNode };
}) {
  const [labels, setLabels] = useState<IssueTypeDefinition[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [createAnother, setCreateAnother] = useState(false);
  const [created, setCreated] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = Boolean(data);
  const sprintName = data?.sprints.find((sprint) => sprint.id === target.sprintId)?.name;
  const destination = data?.project.kind === "scrum" ? sprintName ?? "Backlog" : undefined;
  const createLabel = target.parentId ? "Create sub-issue" : "Create issue";

  useEffect(() => {
    if (ready) titleInput.current?.focus();
  }, [created, ready]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !title.trim()) return;
    const form = new FormData(event.currentTarget);
    const properties = issueProperties(form);
    const parentId = target.parentId ?? properties.parentId;
    setError("");
    setBusy(true);
    try {
      await mutate("/issues", "POST", {
        title: value(form, "title"), description: value(form, "description"), ...properties, labelIds: labels.map(({ id }) => id), parentId,
        ...(target.sprintId ? { sprintId: target.sprintId } : {}),
      });
      if (createAnother) {
        setTitle("");
        setDescription("");
        setCreated(true);
      } else {
        close();
      }
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !busy && close()}>
      <DialogContent initialFocus={titleInput}
        overlayClassName="bg-black/30 supports-backdrop-filter:backdrop-blur-none dark:bg-black/60"
        className="top-(--composer-offset) max-h-[calc(100dvh-var(--composer-offset)-1rem)] translate-y-0 gap-0 rounded-2xl p-0 shadow-xl [--composer-offset:clamp(1rem,12dvh,6rem)] sm:max-w-2xl">
        <DialogHeader className="px-5 pt-5 pb-3 pr-12">
          <DialogTitle className="sr-only">{createLabel}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="font-medium text-foreground">{data?.project.name ?? pendingContent?.spaceName}</span>
            {destination && <><IconChevronRight aria-hidden className="size-3" />{destination}</>}
          </DialogDescription>
        </DialogHeader>
        {data ? <Form onSubmit={submit} className="grid gap-4">
          <fieldset disabled={busy} className="grid min-w-0 gap-2 px-5">
            <Input ref={titleInput} appearance="plain" aria-label="Title" name="title" placeholder="Issue title" value={title} onChange={(event) => { setTitle(event.target.value); setCreated(false); }}
              className="h-10 px-0 text-lg font-semibold md:text-lg" maxLength={200} required />
            <RichTextInput label="Description" name="description" placeholder="Add a description…" value={description} onChange={setDescription}
              disabled={busy} elementClassName="min-h-20 text-[0.9375rem]" maxLength={descriptionLimit} />
            <div className="pt-1">
              <Fields data={data} target={target} typeControl={
                <IssueLabelPicker scope={data} value={labels} onChange={setLabels} disabled={busy} />
              } />
            </div>
            <IssueLabelChips labels={labels} />
          </fieldset>
          {error && <p role="alert" className="px-5 text-sm text-destructive">{error}</p>}
          {created && <p role="status" className="px-5 text-xs text-muted-foreground">Issue created.</p>}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t px-5 py-3">
            <div className="flex items-center gap-2">
              <Switch.Root id="create-another" aria-labelledby="create-another-label" checked={createAnother}
                onCheckedChange={setCreateAnother} disabled={busy}
                className="inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full bg-input p-0.5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-action focus-visible:ring-offset-2 data-checked:bg-action data-disabled:opacity-50">
                <Switch.Thumb className="size-3 translate-x-0 rounded-full bg-white shadow-sm transition-transform data-checked:translate-x-3" />
              </Switch.Root>
              <label id="create-another-label" htmlFor="create-another" className="select-none text-xs text-muted-foreground">Create another</label>
            </div>
            <Button type="submit" size="sm" disabled={busy || !title.trim()} aria-busy={busy} aria-label={createLabel}>{busy ? <Spinner /> : createLabel}</Button>
          </div>
        </Form> : <div className="px-5 pb-5">{pendingContent?.body}</div>}
      </DialogContent>
    </Dialog>
  );
}

const historyList = new Intl.ListFormat("en", { style: "long", type: "conjunction" });
type SidebarValues = { statusId: string; priority: IssueDetails["priority"]; assigneeId: string | null; assigneeName: string | null; sprintId: string | null };
type SidebarUpdate = Pick<SidebarValues, "statusId"> | Pick<SidebarValues, "priority"> |
  Pick<SidebarValues, "assigneeId" | "assigneeName"> | Pick<SidebarValues, "sprintId">;

function sprintOption(sprint: NonNullable<IssueDetails["assignedSprint"]>) {
  const Icon = sprint.phase === "completed" ? IconCircleCheck : IconCirclePlay;
  const dates = formatSprintDates(sprint);
  const phase = sprint.phase === "planned" ? "Upcoming" : sprint.phase === "completed" ? "Completed" : "";
  return { value: sprint.id, label: sprint.name, detail: [dates, phase].filter(Boolean).join(" · "),
    icon: <Icon viewBox={Icon === IconCirclePlay ? "1.5 1.5 21 21" : "0 0 24 24"} className={cn("size-3.5 shrink-0 text-muted-foreground",
      Icon === IconCirclePlay && "[&>path:first-child]:fill-current [&>path:first-child]:[stroke-width:1] [&>path:last-child]:opacity-70")} aria-hidden /> };
}

const backlogOption = { value: "", label: "Backlog", icon: <IconCircleDotted className="size-3.5 shrink-0 text-muted-foreground" aria-hidden /> };

function historyAction(details: string[]) {
  return historyList.format(details.map((detail) => /^Status changed to /i.test(detail)
    ? detail.replace(/^Status changed to /i, "moved to ")
    : detail.charAt(0).toLowerCase() + detail.slice(1)));
}

function HistoryEntry({ actor, action, createdAt, now }: {
  actor: string | null; action: string; createdAt: string | Date; now: number;
}) {
  const name = actor ?? "Former member";
  return <div className="flex items-start gap-2 text-xs text-muted-foreground">
    <Assignee name={name} decorative />
    <p className="min-w-0 py-1 wrap-break-word">
      <span className="font-medium text-foreground">{name}</span> {action} · <ActivityTime value={createdAt} now={now} className="whitespace-nowrap" />
    </p>
  </div>;
}

export function IssueScreen({ selection, previewTitle, data, viewerName, backTo, close, openIssue, createChild, mutate, patchIssue, readOnly }: {
  selection: string; previewTitle?: string; data: ProjectData; viewerName: string; close: () => void; openIssue: (issue: IssueLinkTarget) => void;
  backTo: string; createChild: (target: CreateTarget) => void; mutate: ProjectMutation; patchIssue: PatchIssue; readOnly: boolean;
}) {
  const sidebarControls = useContext(WorkspaceSidebarControls);
  const detailsQuery = issueDetailsQuery(data, Number(selection));
  const { data: record, dataUpdatedAt, error: loadError, refetch, isFetching } = useQuery(detailsQuery);
  const activityTime = useActivityTime(dataUpdatedAt);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [propertyDraft, setPropertyDraft] = useState<IssueDetails>();
  const [sidebarUpdates, setSidebarUpdates] = useState<SidebarUpdate[]>([]);
  const [activityTab, setActivityTab] = useState<"comments" | "history">("comments");
  const [childrenExpanded, setChildrenExpanded] = useState(true);
  const childrenId = useId();
  const id = record?.id;
  const { workspaceSlug, key: spaceKey } = data.project;
  const identifier = issueKey(spaceKey, Number(selection));
  const loading = !record && (!loadError || isFetching);

  const number = record?.number;
  const title = record?.title;
  useEffect(() => {
    if (number === undefined || title === undefined) return;
    const url = new URL(location.href);
    const current = parseIssuePath(url.pathname);
    if (current?.number === number && current.space === spaceKey && current.organization === workspaceSlug) {
      url.pathname = issuePath(workspaceSlug, spaceKey, number, title);
      if (url.href !== location.href) window.history.replaceState(null, "", url);
    }
  }, [number, title, workspaceSlug, spaceKey]);

  async function saveIssuePatch(fields: Record<string, unknown>) {
    if (!id) return;
    await patchIssue(id, fields);
  }

  async function saveSidebarProperty(change: SidebarUpdate) {
    setError("");
    setSuccess("");
    setSidebarUpdates((updates) => [...updates, change]);
    try {
      await saveIssuePatch("assigneeId" in change ? { assigneeId: change.assigneeId } : change);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSidebarUpdates((updates) => updates.filter((pendingChange) => pendingChange !== change));
    }
  }

  async function run(action: () => Promise<void>, message: string) {
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      await action();
      setSuccess(message);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function saveProperties(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!propertyDraft) return;
    const form = new FormData(event.currentTarget);
    const fields = issueProperties(form);
    const changes = Object.fromEntries(Object.entries(fields).filter(([key, val]) => val !== propertyDraft[key as keyof IssueDetails]));
    await run(async () => {
      if (Object.keys(changes).length) await saveIssuePatch(changes);
      setPropertyDraft(undefined);
    }, "Properties saved.");
  }

  async function saveText(field: "title" | "description", next: string, expected: string) {
    if (!id) return;
    await saveIssuePatch(field === "title"
      ? { title: next, expectedTitle: expected }
      : { description: next, expectedDescription: expected });
  }

  const children = useIssueSection(data, record, "children", record?.children ?? []);
  const history = useIssueSection(data, record, "history", record?.activity ?? []);
  const parent = record?.parent;
  const childCount = record?.childTotals?.total ?? children.rows.length;
  const childDone = record?.childTotals?.done ?? 0;
  const childAction = record && !readOnly && (childCount > 0
    ? <ActionTooltip label="Add sub-issue" render={
      <Button type="button" variant="outline" size="icon-sm" aria-label="Add sub-issue" onClick={() => createChild({ parentId: record.id })}>
        <IconPlus className="size-3.5" aria-hidden />
      </Button>} />
    : <Button type="button" variant="ghost" size="sm" className="w-fit text-muted-foreground" onClick={() => createChild({ parentId: record.id })}>
        <IconPlus className="size-3.5" aria-hidden /> Add sub-issue
      </Button>);
  const sidebar = sidebarUpdates.reduce<SidebarValues>((issue, update) => ({ ...issue, ...update }), {
    statusId: record?.statusId ?? "", priority: record?.priority ?? "none",
    assigneeId: record?.assigneeId ?? null, assigneeName: record?.assigneeName ?? null,
    sprintId: record?.sprintId ?? null,
  });
  const status = data.statuses.find((item) => item.id === sidebar.statusId);
  const sprintOptions = [backlogOption, ...data.sprints.map(sprintOption)];
  const assignedSprint = record?.assignedSprint;
  if (assignedSprint && !sprintOptions.some(({ value }) => value === assignedSprint.id)) sprintOptions.push(sprintOption(assignedSprint));
  const selectedSprint = sprintOptions.find(({ value }) => value === (sidebar.sprintId ?? "")) ?? backlogOption;
  const propertyTextClass = "inline-flex min-h-8 min-w-0 items-center gap-2 text-(length:--text-compact) font-normal";
  const propertyClass = cn(propertyTextClass, "-ml-1 max-w-full justify-start px-1");
  const propertyHeadingClass = "mb-2 font-medium text-muted-foreground";
  const activityToggleClass = "h-7 rounded-full border-border px-2.5 text-muted-foreground hover:text-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground";
  const spaceHref = spacePath(workspaceSlug, spaceKey);

  return (
    <section id="issue-screen" tabIndex={-1} aria-labelledby={record || (loading && previewTitle) ? "issue-screen-title" : undefined}
      aria-label={record || (loading && previewTitle) ? undefined : identifier} className="w-full outline-none">
      <header className="flex min-h-12 items-center justify-between gap-2 border-b px-3 py-1.5 sm:min-h-13 sm:gap-4 sm:px-6">
        {sidebarControls && <div data-inline-sidebar-header className="-ml-2 hidden shrink-0 lg:flex">{sidebarControls.expand}</div>}
        <nav aria-label="Issue breadcrumb" className="min-w-0 flex-1">
          <ol className="flex min-w-0 items-center gap-1.5 text-(length:--text-compact)">
            <li className="max-w-[28%] shrink-0 sm:max-w-40">
              <Link href={spaceHref} className="block truncate rounded-sm text-muted-foreground hover:text-foreground">{data.project.name}</Link>
            </li>
            <li className="flex shrink-0 items-center gap-1.5">
              <IconChevronRight aria-hidden className="size-3.5 text-muted-foreground" />
              <Link href={spaceHref + "?view=issues"} onNavigate={backTo === "Issues" ? (event) => {
                event.preventDefault();
                close();
              } : undefined} className="rounded-sm text-muted-foreground hover:text-foreground">Issues</Link>
            </li>
            {parent && <li className="flex min-w-0 items-center gap-1.5">
              <IconChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <ActionTooltip label={parent.title} render={<Link href={issuePath(workspaceSlug, spaceKey, parent.number, parent.title)}
                className="truncate rounded-sm text-muted-foreground hover:text-foreground"
                onNavigate={(event) => { event.preventDefault(); if (!busy) openIssue(parent); }}>{issueKey(spaceKey, parent.number)}</Link>} />
            </li>}
            <li aria-current="page" className="flex min-w-0 items-center gap-1.5">
              <IconChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">{identifier}</span>
            </li>
            {(record || backTo !== "Issues") && <li className="shrink-0">
              <DropdownMenu>
                <ActionTooltip label="Issue actions" render={<DropdownMenuTrigger render={
                  <Button variant="ghost" size="icon-sm" aria-label="Issue actions" disabled={busy}><IconDots className="size-3.5" aria-hidden /></Button>
                } />} />
                <DropdownMenuContent align="start">
                  {record && !readOnly && <DropdownMenuItem onClick={() => { setError(""); setPropertyDraft(record); }}><IconPencil aria-hidden /> Edit properties</DropdownMenuItem>}
                  {record && <DropdownMenuItem onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(new URL(issuePath(workspaceSlug, spaceKey, record.number, record.title), location.origin).href);
                      setError("");
                      setSuccess("Issue link copied.");
                    } catch {
                      setError("Could not copy the link. Copy it from the address bar.");
                    }
                  }}><IconLink aria-hidden /> Copy issue link</DropdownMenuItem>}
                  {backTo !== "Issues" && <DropdownMenuItem onClick={close}><IconArrowLeft aria-hidden /> Back to {backTo}</DropdownMenuItem>}
                  {record && !readOnly && <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" onClick={() => { setError(""); setConfirmDelete(true); }}><IconTrash aria-hidden /> Delete issue</DropdownMenuItem>
                  </>}
                </DropdownMenuContent>
              </DropdownMenu>
            </li>}
          </ol>
        </nav>
        {sidebarControls && <div className="hidden shrink-0 items-center gap-0.5 lg:flex">{sidebarControls.actions}</div>}
      </header>
      <div className="relative mx-auto grid w-full max-w-[108rem] gap-5 px-[var(--issue-gutter)] pt-4 pb-12 [--issue-gutter:1.25rem] sm:pt-6 sm:[--issue-gutter:2rem] lg:[--issue-gutter:clamp(2.5rem,6%,6rem)]">
          {loadError && !isFetching && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">{errorMessage(loadError)}<Button variant="outline" size="sm" onClick={() => void refetch()}>Retry</Button></div>}
          {loading && <div>
            {previewTitle && <h1 id="issue-screen-title" tabIndex={-1} className={issueTitleClass}>{previewTitle}</h1>}
            <LoadingStatus label="Loading issue details" className="min-h-40" iconClassName="size-5" />
          </div>}
          {record && (
            <>
              {success && <p role="status" className="absolute top-2 text-xs text-muted-foreground [inset-inline-start:var(--issue-gutter)] sm:top-4">{success}</p>}
              <div className="grid items-start gap-x-10 gap-y-7 md:grid-cols-[minmax(0,1fr)_minmax(12rem,0.5fr)] xl:gap-x-[clamp(3rem,5vw,5.5rem)]">
                <div className="grid min-w-0 gap-5 lg:gap-7">
                  <div className="grid min-w-0 gap-4">
                    <h1 id="issue-screen-title" tabIndex={-1} className={issueTitleClass}>{readOnly ? record.title :
                      <InlineIssueField label="Title" value={record.title} disabled={busy} onSave={(next, expected) => saveText("title", next, expected)} />}</h1>
                    {error && !propertyDraft && !confirmDelete && <p role="alert" className="rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
                    <section aria-label="Description" className="text-[0.9375rem] leading-6">
                      {readOnly ? <RichText value={record.description || "No description yet."} /> :
                        <InlineIssueField label="Description" multiline value={record.description} disabled={busy} onSave={(next, expected) => saveText("description", next, expected)} />}
                    </section>
                  </div>
                  {Object.keys(record.customFields).length > 0 && <details className="rounded-md border px-3 py-2 text-sm">
                    <summary className="cursor-pointer font-medium">Saved answers</summary>
                    <dl className="mt-2 grid gap-2 sm:grid-cols-[minmax(7rem,0.45fr)_minmax(0,1fr)]">
                      {Object.entries(record.customFields).map(([id, field]) => <div key={id} className="contents">
                        <dt className="wrap-anywhere text-muted-foreground">{field.label}</dt>
                        <dd className="whitespace-pre-wrap wrap-anywhere">{Array.isArray(field.value) ? field.value.join(", ") : field.value}</dd>
                      </div>)}
                    </dl>
                  </details>}
                  {childCount > 0 ? <section aria-label="Sub-issues" className="grid gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-3 text-(length:--text-compact) text-muted-foreground">
                        <h3 className="font-medium">
                          <Button type="button" variant="ghost" size="sm" aria-expanded={childrenExpanded} aria-controls={childrenId}
                            className="gap-1.5 rounded-md px-1.5" onClick={() => setChildrenExpanded(!childrenExpanded)}>
                            <IconChevronRight aria-hidden className={cn("size-3.5", childrenExpanded && "rotate-90")} /> Sub-issues
                          </Button>
                        </h3>
                        <span className="inline-flex items-center gap-1.5 tabular-nums" role="progressbar"
                          aria-label="Completed sub-issues" aria-valuemin={0} aria-valuemax={childCount} aria-valuenow={childDone}>
                          <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true" fill="none" strokeWidth={2}>
                            <circle cx={8} cy={8} r={6} className="stroke-border" />
                            {childDone > 0 && <circle cx={8} cy={8} r={6} pathLength={100} transform="rotate(-90 8 8)"
                              className="stroke-action" strokeDasharray={`${100 * childDone / childCount} 100`} />}
                          </svg>
                          <span aria-hidden="true">{childDone}/{childCount}</span>
                        </span>
                      </div>
                      {childAction}
                    </div>
                    <div id={childrenId} hidden={!childrenExpanded}>
                      <ul className="grid gap-0.5">
                        {children.rows.map((child) => (
                          <li key={child.id} className="min-w-0">
                            <Button type="button" variant="ghost" size="sm" className="h-auto min-h-9 w-full justify-start gap-2.5 rounded-md px-2.5 hover:bg-muted/55"
                              onClick={() => openIssue(child)}>
                              <IssueStatusMark name={child.statusName} category={child.statusCategory} className="shrink-0" />
                              <span className="sr-only">{issueKey(spaceKey, child.number)}</span>
                              <span className="min-w-0 flex-1 truncate text-left">{child.title}</span>
                              <span className="hidden min-w-0 max-w-[35%] sm:block"><IssueLabelChips labels={child.labels} limit={2} /></span>
                              <Assignee name={child.assigneeName} compact />
                            </Button>
                          </li>
                        ))}
                      </ul>
                      <MoreIssueItems section={children} label="Load more sub-issues" />
                    </div>
                  </section> : childAction}
                </div>
                <aside aria-label="Issue details" className="grid min-w-0 gap-7 border-t pt-5 text-(length:--text-compact) md:sticky md:top-5 md:row-span-2 md:mt-10 md:border-0 md:pt-2">
                  <section aria-labelledby="issue-properties">
                    <h3 id="issue-properties" className={propertyHeadingClass}>Properties</h3>
                    <dl className="grid">
                    <dt className="sr-only">Status</dt><dd className="min-w-0">
                      {readOnly ? <span className={propertyTextClass}><IssueStatusMark category={status?.category} name={status?.name ?? "Unknown"} decorative />{status?.name ?? "Unknown"}</span> :
                        <IssuePropertyPicker label="Change issue status" value={sidebar.statusId} disabled={busy}
                          options={issueStatusOptions(data.statuses)}
                          onChange={(statusId) => saveSidebarProperty({ statusId })}
                          className={propertyClass}>
                          <IssueStatusMark category={status?.category} name={status?.name ?? "Unknown"} decorative /><span className="truncate">{status?.name ?? "Unknown"}</span>
                        </IssuePropertyPicker>}
                    </dd>
                    <dt className="sr-only">Priority</dt><dd>
                      {readOnly ? <span className={propertyTextClass}><Priority value={record.priority} decorative />{priorityLabels[record.priority]}</span> :
                        <IssuePropertyPicker label="Change issue priority" value={sidebar.priority} disabled={busy}
                          options={priorityOptions}
                          onChange={(priority) => saveSidebarProperty({ priority })}
                          className={propertyClass}>
                          <Priority value={sidebar.priority} decorative />{sidebar.priority === "none" ? "Set priority" : priorityLabels[sidebar.priority]}
                        </IssuePropertyPicker>}
                    </dd>
                    <dt className="sr-only">Assignee</dt><dd className="min-w-0 break-words">
                      {readOnly ? <span className={propertyTextClass}><Assignee name={record.assigneeName} label compact /></span> :
                        <AssigneePicker scope={data} label="Change issue assignee" value={sidebar.assigneeId ?? ""} assigneeName={sidebar.assigneeName}
                          disabled={busy} className={propertyClass}
                          onChange={(assigneeId, assigneeName) => { if ((assigneeId || null) !== sidebar.assigneeId) void saveSidebarProperty({ assigneeId: assigneeId || null, assigneeName }); }} />}
                    </dd>
                    {data.project.kind === "scrum" && <>
                      <dt className="sr-only">Sprint</dt><dd className="min-w-0">
                        {readOnly ? <span className={propertyTextClass}>{selectedSprint.icon}{selectedSprint.label}</span> :
                          <IssuePropertyPicker label="Change issue sprint" value={sidebar.sprintId ?? ""} disabled={busy}
                            options={sprintOptions}
                            onChange={(sprintId) => saveSidebarProperty({ sprintId: sprintId || null })} className={propertyClass}>
                            {selectedSprint.icon}<span className="truncate">{selectedSprint.label}</span>
                          </IssuePropertyPicker>}
                      </dd>
                    </>}
                    </dl>
                  </section>
                  <section aria-labelledby="issue-labels">
                    <h3 id="issue-labels" className={propertyHeadingClass}>Labels</h3>
                    {readOnly ? <IssueLabelChips labels={record.labels} className="text-(length:--text-compact)" /> :
                      <IssueLabelPicker scope={data} value={record.labels} valueIds={record.labelIds} disabled={busy}
                        save={async (labelIds, expectedLabelIds) => {
                          try { await saveIssuePatch({ labelIds, expectedLabelIds }); }
                          catch (error) { void refetch(); throw error; }
                        }} />}
                    {readOnly && record.labelIds.length === 0 && <p className="text-muted-foreground">No labels</p>}
                  </section>
                </aside>
                <section className="grid min-w-0 gap-4 border-t pt-5 md:col-start-1 lg:pt-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-[0.9375rem] leading-6 font-semibold">Activity</h3>
                    <div role="group" aria-label="Activity view" className="flex items-center gap-1.5">
                      <Button size="sm" variant="ghost" className={activityToggleClass} aria-pressed={activityTab === "comments"} onClick={() => setActivityTab("comments")}>Comments{record.comments.length > 0 ? ` (${record.comments.length}${record.more.comments ? "+" : ""})` : ""}</Button>
                      <Button size="sm" variant="ghost" className={activityToggleClass} aria-pressed={activityTab === "history"} onClick={() => setActivityTab("history")}>History</Button>
                    </div>
                  </div>
                  <IssueComments data={data} issue={record} viewerName={viewerName} now={activityTime} readOnly={readOnly} active={activityTab === "comments"} />
                  {activityTab === "history" && <>
                    {history.rows.map((item) => <HistoryEntry key={item.id} actor={item.actor} action={historyAction(item.details)}
                      createdAt={item.createdAt} now={activityTime} />)}
                    <MoreIssueItems section={history} label="Load older history" />
                    <HistoryEntry actor={record.reporter} action="created this issue" createdAt={record.createdAt} now={activityTime} />
                  </>}
                </section>
              </div>
              {!readOnly && propertyDraft && <Dialog open onOpenChange={(open) => !open && !busy && setPropertyDraft(undefined)}>
                <DialogContent>
                  <DialogHeader><DialogTitle>Edit properties</DialogTitle></DialogHeader>
                  <Form onSubmit={saveProperties} className="grid gap-4">
                    <fieldset disabled={busy} className="grid gap-3">
                      <Fields data={data} record={propertyDraft} />
                    </fieldset>
                    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" disabled={busy} onClick={() => setPropertyDraft(undefined)}>Cancel</Button>
                      <Button type="submit" disabled={busy}>Save changes</Button>
                    </div>
                  </Form>
                </DialogContent>
              </Dialog>}
              {!readOnly && confirmDelete && <Dialog open onOpenChange={(open) => !open && !busy && setConfirmDelete(false)}>
                <DialogContent>
                  <DialogHeader><DialogTitle>Delete issue?</DialogTitle><DialogDescription>The issue and its comments will be deleted.</DialogDescription></DialogHeader>
                  {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirmDelete(false)}>Cancel</Button>
                    <Button variant="destructive" size="sm" disabled={busy} onClick={() => run(async () => { await mutate("/issues/" + id, "DELETE"); close(); }, "Issue deleted.")}>Delete issue</Button>
                  </div>
                </DialogContent>
              </Dialog>}
            </>
          )}
      </div>
    </section>
  );
}
