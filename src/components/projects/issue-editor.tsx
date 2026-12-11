"use client";

import { Form } from "@/components/ui/form";

import { Switch } from "@base-ui/react/switch";
import { useQuery } from "@tanstack/react-query";
import { IconArrowLeft, IconChevronRight, IconDots, IconLink, IconPencil, IconPlus, IconTrash } from "@tabler/icons-react";
import Link from "next/link";
import { useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { WorkspaceSidebarControls } from "@/components/workspace-sidebar-controls";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectOptions } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Spinner } from "@/components/ui/spinner";
import { ActionTooltip } from "@/components/ui/tooltip";
import { errorMessage } from "@/lib/http";
import { issuePath, parseIssuePath, spacePath } from "@/lib/organization-paths";
import { issueDetailsQuery, issueSearchQuery } from "@/lib/project-queries";
import { issueKey, priorityLabels } from "@/lib/project-types";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { Assignee, IssueStatusMark, Priority, priorityOptions } from "./issue-meta";
import { AssigneePicker } from "./assignee-picker";
import { InlineIssueField } from "./inline-issue-field";
import { ComposerPropertyPicker, IssuePropertyPicker } from "./issue-property-picker";
import { IssueLabelChips, IssueLabelPicker } from "./issue-labels";
import type { IssueTypeDefinition } from "@/lib/issue-catalog";
import { IssueComments } from "./issue-comments";
import { MoreIssueItems, useIssueSection } from "./issue-section";
import type { IssueDetails, IssueLinkTarget, PatchIssue, ProjectData, ProjectMutation } from "./types";

type CreateTarget = { statusId?: string; sprintId?: string | null; parentId?: string };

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
          options={data.statuses.map((status) => ({ value: status.id, label: status.name,
            icon: <IssueStatusMark category={status.category} name="" /> }))} />
        <input type="hidden" name="assigneeId" value={assignee.id} />
        {typeControl ? assigneePicker : <Field label="Assignee">{assigneePicker}</Field>}
        <IssueFormSelect label="Priority" name="priority" defaultValue={record?.priority ?? "none"} compact={Boolean(typeControl)}
          options={priorityOptions.map((option) => ({ ...option, triggerLabel: option.value === "none" ? "Priority" : undefined }))} />
        {record && <ParentIssueField data={data} record={record} />}
      </div>
    </div>
  );
}

export function CreateIssueDialog({ data, target, close, mutate }: {
  data: ProjectData; target: CreateTarget; close: () => void; mutate: ProjectMutation;
}) {
  const [labels, setLabels] = useState<IssueTypeDefinition[]>([]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [createAnother, setCreateAnother] = useState(false);
  const [created, setCreated] = useState(false);
  const titleInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sprintName = data.sprints.find((sprint) => sprint.id === target.sprintId)?.name;
  const destination = data.project.kind === "scrum" ? sprintName ?? "Backlog" : undefined;
  const createLabel = target.parentId ? "Create sub-issue" : "Create issue";

  useEffect(() => {
    if (created) titleInput.current?.focus();
  }, [created]);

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
            <span className="font-medium text-foreground">{data.project.name}</span>
            {destination && <><IconChevronRight aria-hidden className="size-3" />{destination}</>}
          </DialogDescription>
        </DialogHeader>
        <Form onSubmit={submit} className="grid gap-4">
          <fieldset disabled={busy} className="grid min-w-0 gap-2 px-5">
            <Input ref={titleInput} aria-label="Title" name="title" placeholder="Issue title" value={title} onChange={(event) => { setTitle(event.target.value); setCreated(false); }}
              className="h-10 rounded-none border-0 bg-transparent px-0 text-lg font-semibold shadow-none focus-visible:ring-0 md:text-lg dark:bg-transparent" maxLength={200} required />
            <Textarea aria-label="Description" name="description" placeholder="Add a description…" value={description} onChange={(event) => setDescription(event.target.value)}
              className="min-h-20 resize-y rounded-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 dark:bg-transparent" maxLength={12000} />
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
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function IssueScreen({ selection, previewTitle, data, backTo, close, openIssue, createChild, mutate, patchIssue, readOnly }: {
  selection: string; previewTitle?: string; data: ProjectData; close: () => void; openIssue: (issue: IssueLinkTarget) => void;
  backTo: string; createChild: (target: CreateTarget) => void; mutate: ProjectMutation; patchIssue: PatchIssue; readOnly: boolean;
}) {
  const sidebarControls = useContext(WorkspaceSidebarControls);
  const detailsQuery = issueDetailsQuery(data, Number(selection));
  const { data: record, error: loadError, refetch, isFetching } = useQuery(detailsQuery);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [propertyDraft, setPropertyDraft] = useState<IssueDetails>();
  const [activityTab, setActivityTab] = useState<"comments" | "history">("comments");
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
  const childAction = record && !readOnly && (
    <Button variant="ghost" size="sm" className="w-fit text-muted-foreground"
      onClick={() => createChild({ parentId: record.id })}>
      <IconPlus aria-hidden /> Add sub-issue
    </Button>
  );
  const status = record && data.statuses.find((item) => item.id === record.statusId);
  const titleClass = "mt-8 mb-2 py-1.5 wrap-break-word text-2xl leading-8 font-semibold tracking-tight outline-none";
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
              <Link href={issuePath(workspaceSlug, spaceKey, parent.number, parent.title)} title={parent.title}
                className="truncate rounded-sm text-muted-foreground hover:text-foreground"
                onNavigate={(event) => { event.preventDefault(); if (!busy) openIssue(parent); }}>{issueKey(spaceKey, parent.number)}</Link>
            </li>}
            <li aria-current="page" className="flex min-w-0 items-center gap-1.5">
              <IconChevronRight aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate font-medium">{identifier}</span>
            </li>
          </ol>
        </nav>
        <div className="flex shrink-0 items-center gap-1">
          {sidebarControls && <div className="hidden items-center gap-0.5 lg:flex">{sidebarControls.actions}</div>}
          {backTo !== "Issues" && <ActionTooltip label={"Back to " + backTo} render={
            <Button variant="ghost" size="icon-sm" aria-label={"Back to " + backTo} disabled={busy} onClick={close}><IconArrowLeft className="size-3.5" aria-hidden /></Button>
          } />}
          {record && <>
          {!readOnly && <DropdownMenu>
            <ActionTooltip label="Issue actions" render={<DropdownMenuTrigger render={
              <Button variant="ghost" size="icon-sm" aria-label="Issue actions" disabled={busy}><IconDots className="size-3.5" aria-hidden /></Button>
            } />} />
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => { setError(""); setPropertyDraft(record); }}><IconPencil aria-hidden /> Edit properties</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => { setError(""); setConfirmDelete(true); }}><IconTrash aria-hidden /> Delete issue</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>}
          <ActionTooltip label="Copy issue link" render={<Button variant="ghost" size="icon-sm" className="ml-auto" aria-label="Copy issue link" onClick={async () => {
            try { await navigator.clipboard.writeText(new URL(issuePath(workspaceSlug, spaceKey, record.number, record.title), location.origin).href); setError(""); setSuccess("Issue link copied."); }
            catch { setError("Could not copy the link. Copy it from the address bar."); }
          }}><IconLink className="size-3.5" aria-hidden /></Button>} />
          </>}
        </div>
      </header>
      <div className="relative mx-auto grid w-full max-w-[108rem] gap-5 px-[var(--issue-gutter)] pt-4 pb-12 [--issue-gutter:1.25rem] sm:pt-6 sm:[--issue-gutter:2rem] lg:[--issue-gutter:clamp(2.5rem,6%,6rem)]">
          {loadError && !isFetching && <div role="alert" className="flex flex-wrap items-center gap-3 text-sm text-destructive">{errorMessage(loadError)}<Button variant="outline" size="sm" onClick={() => void refetch()}>Retry</Button></div>}
          {loading && <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(0,1fr)_minmax(12rem,0.5fr)] md:gap-x-10 xl:gap-x-[clamp(3rem,5vw,5.5rem)]">
            <div className="grid min-w-0 gap-4">
              {previewTitle ? <h1 id="issue-screen-title" tabIndex={-1} className={titleClass}>{previewTitle}</h1>
                : <div className="mt-8 mb-2 py-1.5"><Skeleton aria-hidden className="h-8 w-2/3 max-w-96" /></div>}
              <div role="status">
                <span className="sr-only">Loading issue details</span>
                <Skeleton aria-hidden className="my-2 h-4 w-3/4 max-w-80" />
              </div>
            </div>
            <div aria-hidden className="hidden gap-3 self-start md:mt-12 md:grid">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-28" />
              <Skeleton className="h-4 w-24" />
            </div>
          </div>}
          {record && (
            <>
              {success && <p role="status" className="absolute top-2 text-xs text-muted-foreground [inset-inline-start:var(--issue-gutter)] sm:top-4">{success}</p>}
              <div className="grid items-start gap-x-10 gap-y-7 md:grid-cols-[minmax(0,1fr)_minmax(12rem,0.5fr)] xl:gap-x-[clamp(3rem,5vw,5.5rem)]">
                <div className="grid min-w-0 gap-5 lg:gap-7">
                  <div className="grid min-w-0 gap-4">
                    <h1 id="issue-screen-title" tabIndex={-1} className={titleClass}>{readOnly ? record.title :
                      <InlineIssueField label="Title" value={record.title} disabled={busy} onSave={(next, expected) => saveText("title", next, expected)} />}</h1>
                    {error && !propertyDraft && !confirmDelete && <p role="alert" className="rounded-md border border-destructive/25 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
                    <section aria-label="Description" className="text-[0.9375rem] leading-6">
                      {readOnly ? <p className="whitespace-pre-wrap wrap-break-word">{record.description || "No description yet."}</p> :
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
                  {parent && <Button variant="outline" size="sm" className="w-fit" onClick={() => openIssue(parent)}>Parent: {issueKey(data.project.key, parent.number)}</Button>}
                  {children.rows.length > 0 ? <section className="grid gap-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="font-semibold">Sub-issues</h3>
                      {childAction}
                    </div>
                    <div className="divide-y rounded-md border">
                      {children.rows.map((child) => <Button key={child.id} variant="ghost" className="w-full justify-start" onClick={() => openIssue(child)}>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{issueKey(data.project.key, child.number)}</span>
                        <span className="min-w-0 flex-1 truncate text-left">{child.title}</span>
                        <span className="hidden shrink-0 sm:block">
                          <IssueLabelChips labels={child.labels} limit={2} />
                        </span>
                      </Button>)}
                    </div>
                    <MoreIssueItems section={children} label="Load more sub-issues" />
                  </section> : childAction}
                </div>
                <aside aria-label="Issue details" className="grid min-w-0 gap-7 border-t pt-5 text-(length:--text-compact) md:sticky md:top-5 md:row-span-2 md:mt-10 md:border-0 md:pt-2">
                  <section aria-labelledby="issue-properties">
                    <h3 id="issue-properties" className={propertyHeadingClass}>Properties</h3>
                    <dl className="grid">
                    <dt className="sr-only">Status</dt><dd className="min-w-0">
                      {readOnly ? <span className={propertyTextClass}><IssueStatusMark category={status?.category} name="" />{status?.name ?? "Unknown"}</span> :
                        <IssuePropertyPicker label="Change issue status" value={record.statusId} disabled={busy}
                          options={data.statuses.map((item) => ({ value: item.id, label: item.name }))}
                          onChange={(statusId) => run(() => saveIssuePatch({ statusId }), "Status updated.")}
                          className={propertyClass}>
                          <IssueStatusMark category={status?.category} name="" /><span className="truncate">{status?.name ?? "Unknown"}</span>
                        </IssuePropertyPicker>}
                    </dd>
                    <dt className="sr-only">Priority</dt><dd>
                      {readOnly ? <span className={propertyTextClass}><Priority value={record.priority} decorative />{priorityLabels[record.priority]}</span> :
                        <IssuePropertyPicker label="Change issue priority" value={record.priority} disabled={busy}
                          options={priorityOptions}
                          onChange={(priority) => run(() => saveIssuePatch({ priority }), "Priority updated.")}
                          className={propertyClass}>
                          <Priority value={record.priority} decorative />{record.priority === "none" ? "Set priority" : priorityLabels[record.priority]}
                        </IssuePropertyPicker>}
                    </dd>
                    <dt className="sr-only">Assignee</dt><dd className="min-w-0 break-words">
                      {readOnly ? <span className={propertyTextClass}><Assignee name={record.assigneeName} label compact /></span> :
                        <AssigneePicker scope={data} label="Change issue assignee" value={record.assigneeId ?? ""} assigneeName={record.assigneeName}
                          disabled={busy} className={propertyClass}
                          onChange={(assigneeId) => { if ((assigneeId || null) !== record.assigneeId) void run(() => saveIssuePatch({ assigneeId: assigneeId || null }), "Assignee updated."); }} />}
                    </dd>
                    </dl>
                  </section>
                  <section aria-labelledby="issue-labels">
                    <h3 id="issue-labels" className={propertyHeadingClass}>Labels</h3>
                    <IssueLabelChips labels={record.labels} className="text-(length:--text-compact)">
                      {!readOnly && <IssueLabelPicker scope={data} value={record.labels} valueIds={record.labelIds} disabled={busy}
                        save={async (labelIds, expectedLabelIds) => {
                          try { await saveIssuePatch({ labelIds, expectedLabelIds }); }
                          catch (error) { void refetch(); throw error; }
                        }} />}
                    </IssueLabelChips>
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
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <Assignee name={record.reporter ?? "Former member"} label />
                    <span>created this issue</span>
                    <time dateTime={new Date(record.createdAt).toISOString()}>{new Date(record.createdAt).toLocaleDateString()}</time>
                  </p>
                  <IssueComments data={data} issue={record} readOnly={readOnly} active={activityTab === "comments"} />
                  {activityTab === "history" && <>
                    {!history.rows.length && <p className="text-sm text-muted-foreground">No changes recorded yet.</p>}
                    {history.rows.map((item) => <div key={item.id} className="text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{item.actor ?? "Former member"}</span> · {item.details.join(", ")} · {new Date(item.createdAt).toLocaleDateString()}
                    </div>)}
                    <MoreIssueItems section={history} label="Load older history" />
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
