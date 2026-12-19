"use client";

import { Form } from "@/components/ui/form";

import { SettingsSection } from "@/components/settings-section";
import { SettingsQueryState } from "@/components/settings-query-state";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { IconArrowDown, IconArrowUp, IconDownload, IconPlus, IconTrash, IconUpload } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectOptions } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiRequest, errorMessage } from "@/lib/http";
import { spacePath } from "@/lib/organization-paths";
import { projectQuery, workspaceQueryKey, type ProjectQueryScope } from "@/lib/project-queries";
import { spaceDirectoryKey, spaceOverviewQuery } from "@/lib/settings-queries";
import { categoryLabels, statusCategories } from "@/lib/project-types";
import type { ProjectData, ProjectMutation } from "./types";

type ImportPreview = { count: number; errors: { row: number; message: string }[]; rows: { row: number; title: string; labels: string[]; skippedLabels: string[]; error?: string }[] };
const categoryOptions = statusCategories.map((value) => ({ value, label: categoryLabels[value] }));

type Section = "space" | "workflow" | "transfer";

export function ProjectSettings({ scope, section }: { scope: ProjectQueryScope; section: Section }) {
  const { data, error, refetch } = useQuery(projectQuery(scope));
  if (!data || error) return <SettingsQueryState error={error} retry={() => void refetch()} />;
  return <ProjectSettingsForm data={data} section={section} />;
}

function ProjectSettingsForm({ data, section }: {
  data: ProjectData; section: Section;
}) {
  const queryClient = useQueryClient();
  const spaceQuery = projectQuery(data);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [refreshFailed, setRefreshFailed] = useState(false);
  const [confirm, setConfirm] = useState("");
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState<ImportPreview>();
  const [addingColumn, setAddingColumn] = useState(false);
  const admin = data.project.role !== "member";
  const writeEnabled = data.canWrite;
  const editable = writeEnabled && !data.project.archivedAt;
  const base = "/api/projects/" + data.project.id;

  const mutate: ProjectMutation = async (path, method, json) => {
    await queryClient.cancelQueries({ queryKey: spaceQuery.queryKey, exact: true });
    await apiRequest(base + path, { method, json });
    void queryClient.invalidateQueries({ queryKey: spaceQuery.queryKey, refetchType: "none" });
    if (path === "" || path.startsWith("/statuses")) {
      void queryClient.invalidateQueries({ queryKey: spaceOverviewQuery(data).queryKey, refetchType: "none" });
    }
    if (path === "" || path === "/import") {
      void queryClient.invalidateQueries({ queryKey: spaceDirectoryKey(data.userId, data.project.workspaceId), refetchType: "none" });
    }
    void queryClient.invalidateQueries({
      queryKey: [...workspaceQueryKey(data.userId, data.project.workspaceId), "search"], refetchType: "none",
    });
    try {
      await queryClient.fetchQuery({ ...spaceQuery, staleTime: 0 });
      setRefreshFailed(false);
    } catch {
      setRefreshFailed(true);
    }
  };

  async function run(work: () => Promise<void>, done: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try { await work(); setNotice(done); }
    catch (error) { setError(errorMessage(error)); }
    finally { setBusy(false); }
  }

  function handleProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    return run(() => mutate("", "PATCH", { name: form.get("name"), description: form.get("description") }), "Space saved.");
  }

  function handleColumn(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    return run(async () => {
      await mutate("/statuses" + (id ? "/" + id : ""), id ? "PATCH" : "POST", { name: form.get("name"), category: form.get("category") });
      if (!id) setAddingColumn(false);
    }, id ? "Column saved." : "Column added.");
  }

  function readCsv(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get("file");
    if (!(file instanceof File) || !file.size) { setError("Choose a CSV file."); return; }
    if (file.size > 500_000) { setError("Choose a CSV under 500 KB."); return; }
    setPreview(undefined);
    setCsv("");
    return run(async () => {
      const text = await file.text();
      setPreview(await apiRequest<ImportPreview>(base + "/import", { method: "POST", json: { csv: text, preview: true } }));
      setCsv(text);
    }, "Preview ready.");
  }

  return (
    <div className="grid gap-8 sm:gap-10">
      {section === "space" && <SettingsSection title="Space details" description={data.project.key + " · " + (data.project.kind === "scrum" ? "Scrum" : "Kanban")}>
        <Form onSubmit={handleProject} className="grid gap-3">
          <p className="text-sm text-muted-foreground">Space URL <code>{spacePath(data.project.workspaceSlug, data.project.key)}</code></p>
          <label className="grid gap-1 text-sm font-medium">Name<Input name="name" defaultValue={data.project.name} maxLength={80} disabled={!admin || !editable || busy} required /></label>
          <label className="grid gap-1 text-sm font-medium">Description<Textarea name="description" defaultValue={data.project.description} maxLength={1000} disabled={!admin || !editable || busy} /></label>
          {admin && editable && <Button type="submit" className="w-fit" disabled={busy}>Save space</Button>}
        </Form>
      </SettingsSection>}
      {section === "workflow" && <SettingsSection title="Board columns" description="The Done category determines sprint completion.">
        {admin && editable && <div className="flex justify-end">
          <Button variant="outline" size="sm" disabled={busy} onClick={() => { setError(""); setAddingColumn(true); }}><IconPlus aria-hidden /> Add column</Button>
        </div>}
        {data.statuses.map((column, index) => <Form key={column.id} onSubmit={(event) => handleColumn(event, column.id)} className="flex flex-wrap items-center gap-2">
          <Input aria-label={"Name of " + column.name} name="name" defaultValue={column.name} className="min-w-28 flex-1" maxLength={40} required disabled={!admin || !editable || busy} />
          <SelectOptions label={"Category of " + column.name} name="category" defaultValue={column.category}
            options={categoryOptions} className="w-32" disabled={!admin || !editable || busy} />
          {admin && editable && <div className="flex gap-1">
            <Button size="sm" variant="outline" type="submit" disabled={busy}>Save</Button>
            <Button size="icon-sm" variant="ghost" type="button" aria-label={"Move " + column.name + " left"} disabled={busy || index === 0} onClick={() => run(() => mutate("/statuses/" + column.id, "PATCH", { direction: "up" }), "Column moved.")}><IconArrowUp aria-hidden /></Button>
            <Button size="icon-sm" variant="ghost" type="button" aria-label={"Move " + column.name + " right"} disabled={busy || index === data.statuses.length - 1} onClick={() => run(() => mutate("/statuses/" + column.id, "PATCH", { direction: "down" }), "Column moved.")}><IconArrowDown aria-hidden /></Button>
            <Button size="icon-sm" variant="ghost" type="button" aria-label={"Delete " + column.name} onClick={() => setConfirm(column.id)} disabled={busy}><IconTrash aria-hidden /></Button>
          </div>}
          {confirm === column.id && <div className="flex w-full items-center gap-2 text-sm">
            Delete this empty column?
            <Button size="sm" variant="outline" type="button" onClick={() => setConfirm("")}>Cancel</Button>
            <Button size="sm" variant="destructive" type="button" disabled={busy} onClick={() => run(async () => { await mutate("/statuses/" + column.id, "DELETE"); setConfirm(""); }, "Column deleted.")}>Delete</Button>
          </div>}
        </Form>)}
      </SettingsSection>}
      {section === "transfer" && <SettingsSection title="CSV files" description="CSV requires a title column. Optional columns are labels, description, priority, status, and points.">
        <a href={base + "/export"} className={buttonVariants({ variant: "outline", className: "w-fit" })}><IconDownload aria-hidden /> Export issues</a>
        {editable && <Form onSubmit={readCsv} className="flex flex-wrap items-center gap-2">
          <Input name="file" type="file" accept=".csv,text/csv" aria-label="Issue CSV file" className="min-w-40 flex-1" required />
          <Button type="submit" variant="outline" disabled={busy}><IconUpload aria-hidden /> Preview CSV</Button>
        </Form>}
        {preview && <div className="grid gap-2">
          <p className="text-sm font-medium">{preview.count} ready · {preview.errors.length} with errors</p>
          <ul className="max-h-52 divide-y overflow-y-auto rounded-lg border">
            {preview.rows.map((row) => <li key={row.row} className="px-3 py-2 text-sm">
              <span className="mr-2 text-xs text-muted-foreground">Row {row.row}</span>{row.title || "Untitled"}
              {row.error && <span className="block text-xs text-destructive">{row.error}</span>}
              {row.skippedLabels.length > 0 && <span className="block break-words text-xs text-muted-foreground">Unavailable labels will be skipped. {row.skippedLabels.join(", ")}</span>}
            </li>)}
          </ul>
          <Button className="w-fit" disabled={busy || Boolean(preview.errors.length)} onClick={() => run(async () => {
            await mutate("/import", "POST", { csv, preview: false });
            setPreview(undefined);
            setCsv("");
          }, "Issues imported.")}>Import {preview.count} issues</Button>
        </div>}
      </SettingsSection>}
      <Dialog open={addingColumn} onOpenChange={(open) => { if (!busy) { setError(""); setAddingColumn(open); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a board column</DialogTitle>
            <DialogDescription>Choose a status category for the new column.</DialogDescription>
          </DialogHeader>
          <Form onSubmit={handleColumn} className="grid gap-4">
            <label className="grid gap-1.5 text-sm font-medium">Name<Input name="name" maxLength={40} required /></label>
            <div className="grid gap-1.5 text-sm font-medium">
              <label htmlFor="new-column-category">Category</label>
              <SelectOptions id="new-column-category" label="Category" name="category" defaultValue="in_progress" options={categoryOptions} />
            </div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => { setError(""); setAddingColumn(false); }}>Cancel</Button>
              <Button type="submit" disabled={busy} aria-busy={busy}>Add column</Button>
            </div>
          </Form>
        </DialogContent>
      </Dialog>
      {error && !addingColumn && <p role="alert" className="text-sm text-destructive">{error}</p>}
      {(notice || refreshFailed) && <p role="status" className="text-sm text-muted-foreground">{refreshFailed ? "Changes saved. Reload to see the latest space settings." : notice}</p>}
    </div>
  );
}
