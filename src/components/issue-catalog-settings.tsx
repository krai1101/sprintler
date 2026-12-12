"use client";

import { Popover } from "@base-ui/react/popover";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { IconDots, IconPlus, IconSearch } from "@tabler/icons-react";
import { useRef, useState, type FormEvent } from "react";
import { CustomTypeIcon, IssueKind } from "@/components/projects/issue-meta";
import { SettingsQueryState } from "@/components/settings-query-state";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { SelectOptions } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { ActionTooltip } from "@/components/ui/tooltip";
import { apiRequest, errorMessage } from "@/lib/http";
import { issueTypeColors, issueTypeIconChoices, issueTypeIcons, type CustomIssueType, type IssueTypeIcon } from "@/lib/issue-catalog";
import { workspaceQueryKey, type ProjectQueryScope } from "@/lib/project-queries";
import { catalogKey, catalogQuery, spaceCatalogKey, spaceCatalogQuery, spaceOverviewQuery } from "@/lib/settings-queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";

const visibilityOptions = [{ value: "active", label: "Active" }, { value: "archived", label: "Archived" }] as const;

export function IssueCatalogSettings({ userId, workspaceId, workspaceName, space }: {
  userId: string; workspaceId: string; workspaceName: string; space?: ProjectQueryScope;
}) {
  const queryClient = useQueryClient();
  const [query, setQuery] = useState("");
  const [showArchived, setShowArchived] = useState(false);
  const [page, setPage] = useState(1);
  const search = useDebouncedValue(query.trim(), 200);
  const filters = new URLSearchParams({ q: search, page: String(page) });
  if (showArchived) filters.set("archived", "1");
  const params = filters.toString();
  const options = space ? spaceCatalogQuery(space, params) : catalogQuery(userId, workspaceId, params);
  const { data: catalog, error: loadError, refetch } = useQuery(options);
  const [editor, setEditor] = useState<{ item?: CustomIssueType }>();
  const [deleting, setDeleting] = useState<CustomIssueType>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const cancelDelete = useRef<HTMLButtonElement>(null);
  const endpoint = space ? `/api/projects/${space.project.id}/labels` : `/api/workspaces/${workspaceId}/settings/labels`;
  const entries = catalog?.types ?? [];

  async function refreshCatalog() {
    const projectPrefix = [...workspaceQueryKey(userId, workspaceId), "project"];
    if (space) projectPrefix.push(space.project.id);
    void queryClient.invalidateQueries({ queryKey: projectPrefix, refetchType: "none" });
    if (space) void queryClient.invalidateQueries({ queryKey: spaceOverviewQuery(space).queryKey, refetchType: "none" });
    void queryClient.invalidateQueries({ queryKey: [...workspaceQueryKey(userId, workspaceId), "search"], refetchType: "none" });
    const key = space ? spaceCatalogKey(space) : catalogKey(userId, workspaceId);
    await queryClient.cancelQueries({ queryKey: key });
    await queryClient.invalidateQueries({ queryKey: key });
  }

  async function setArchived(id: string, archived: boolean) {
    setPending(true);
    setError("");
    try {
      await apiRequest(endpoint + "/" + id, { method: "PATCH", json: { archived } });
      setDeleting((current) => current?.id === id ? undefined : current);
      await refreshCatalog();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  async function remove(id: string) {
    setPending(true);
    setError("");
    try {
      await apiRequest(endpoint + "/" + id, { method: "DELETE" });
      setDeleting(undefined);
      await refreshCatalog();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  if (catalog && !catalog.available) return <p className="text-sm text-muted-foreground">Space access is paused.</p>;
  return <section aria-label="Labels" className="grid gap-4">
    <p className="text-sm text-muted-foreground">{space
      ? `These labels are available alongside organization labels on issues in ${space.project.name}.`
      : `Labels are shared across all spaces in ${workspaceName}.`}</p>
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-32 flex-1 sm:max-w-56">
        <IconSearch aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input aria-label="Filter by name" placeholder="Filter by name…" maxLength={100} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} className="pl-8" />
      </div>
      <SelectOptions label="Show entries" value={showArchived ? "archived" : "active"} options={visibilityOptions}
        onValueChange={(value) => { setShowArchived(value === "archived"); setPage(1); }} className="w-28" />
      {catalog?.canManage && <Button size="sm" className="ml-auto" onClick={() => setEditor({})}><IconPlus aria-hidden /> New label</Button>}
    </div>
    <ul className="divide-y border-y">
      {entries.map((entry) => (
        <li key={entry.id} className="flex min-h-11 items-center gap-2 px-2 py-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-0.5">
            <IssueKind type={entry.baseType} custom={entry} label className="whitespace-normal text-sm text-foreground" />
            <span className="wrap-anywhere text-xs text-muted-foreground">{entry.description}</span>
          </div>
          {catalog?.canManage && <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" disabled={pending} aria-label={`Actions for ${entry.name}`} />}><IconDots aria-hidden /></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="min-w-40">
              <DropdownMenuItem onClick={() => setEditor({ item: entry })}>Edit label</DropdownMenuItem>
              <DropdownMenuItem onClick={() => void setArchived(entry.id, !showArchived)}>{showArchived ? "Restore" : "Archive"}</DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onClick={() => { setError(""); setDeleting(entry); }}>Delete</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>}
        </li>
      ))}
    </ul>
    {(!catalog || loadError) ? <SettingsQueryState error={loadError} retry={() => void refetch()} /> : !entries.length &&
      <p className="px-2 text-sm text-muted-foreground">No {showArchived ? "archived " : ""}labels{query.trim() ? " match your filter" : " on this page"}.</p>}
    {(page > 1 || catalog?.hasNext) && <div className="flex items-center justify-end gap-2">
      <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
      <span className="text-xs text-muted-foreground">Page {page}</span>
      <Button variant="outline" size="sm" disabled={!catalog?.hasNext} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
    {error && !deleting && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {deleting && <Dialog open onOpenChange={(open) => { if (!open && !pending) setDeleting(undefined); }}>
      <DialogContent initialFocus={cancelDelete} showCloseButton={false} aria-busy={pending}
        className="gap-5 sm:top-[45%] sm:max-h-[calc(90dvh-2rem)] sm:p-6">
        <DialogHeader>
          <DialogTitle className="wrap-anywhere">Delete “{deleting.name}”?</DialogTitle>
          <DialogDescription className="leading-6">
            This label will disappear from pickers. Issues that already use it will keep it.
            {!deleting.archivedAt && <span className="mt-2 block">You can archive the label if you may want to restore it later.</span>}
          </DialogDescription>
        </DialogHeader>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          {!deleting.archivedAt && <Button variant="outline" className="self-start sm:mr-auto" disabled={pending}
            onClick={() => void setArchived(deleting.id, true)}>Archive label</Button>}
          <div className="flex flex-wrap justify-end gap-2">
            <Button ref={cancelDelete} variant="outline" disabled={pending} onClick={() => setDeleting(undefined)}>Cancel</Button>
            <Button variant="destructive-solid" disabled={pending} onClick={() => void remove(deleting.id)}>Delete label</Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>}
    {editor && <CatalogEditor item={editor.item} endpoint={endpoint} close={() => setEditor(undefined)}
      saved={async () => { await refreshCatalog(); setEditor(undefined); }} />}
  </section>;
}

function CatalogEditor({ item, endpoint, close, saved }: {
  item?: CustomIssueType; endpoint: string; close: () => void; saved: () => Promise<void>;
}) {
  const [name, setName] = useState(item?.name ?? "");
  const [icon, setIcon] = useState<IssueTypeIcon>(item?.icon ?? "check");
  const [color, setColor] = useState<string>(item?.color ?? issueTypeColors[1].value);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const action = item ? "Save changes" : "Create label";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim() || pending) return;
    const fields = new FormData(event.currentTarget);
    setError("");
    setPending(true);
    try {
      await apiRequest(item ? endpoint + "/" + item.id : endpoint, { method: item ? "PATCH" : "POST",
        json: { name, icon, color, description: fields.get("description") } });
      await saved();
    } catch (error) {
      setError(errorMessage(error));
      setPending(false);
    }
  }

  return <Dialog open onOpenChange={(open) => { if (!open && !pending) close(); }}>
    <DialogContent showCloseButton={!pending}>
      <DialogHeader><DialogTitle>{item ? "Edit label" : "New label"}</DialogTitle></DialogHeader>
      <Form onSubmit={submit} className="grid gap-4">
        <fieldset disabled={pending} className="grid min-w-0 gap-3">
          <div className="flex min-w-0 gap-2">
            <TypeIconPicker icon={icon} savedIcon={item?.icon} color={color} setIcon={setIcon} setColor={setColor} disabled={pending} />
            <Input aria-label="Label name" placeholder="Label name" value={name} onChange={(event) => setName(event.target.value)} maxLength={60} required />
          </div>
          <Textarea aria-label="Description (optional)" name="description" placeholder="Add label description..." defaultValue={item?.description} maxLength={300} />
        </fieldset>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <DialogFooter>
          <Button type="button" variant="outline" disabled={pending} onClick={close}>Cancel</Button>
          <Button type="submit" disabled={pending || !name.trim()} aria-label={action}>{pending ? <Spinner /> : action}</Button>
        </DialogFooter>
      </Form>
    </DialogContent>
  </Dialog>;
}

function TypeIconPicker({ icon, savedIcon, color, setIcon, setColor, disabled }: {
  icon: IssueTypeIcon; savedIcon?: IssueTypeIcon; color: string;
  setIcon: (icon: IssueTypeIcon) => void; setColor: (color: string) => void; disabled: boolean;
}) {
  const saved = !issueTypeIconChoices.some((entry) => entry.value === savedIcon) && issueTypeIcons.find((entry) => entry.value === savedIcon);
  const icons = saved ? [...issueTypeIconChoices, saved] : issueTypeIconChoices;
  const tile = "w-full min-w-0 p-0 aria-pressed:bg-accent aria-pressed:border-border";
  return <Popover.Root>
    <ActionTooltip label="Choose icon and color" render={<Popover.Trigger render={<Button type="button" variant="outline" size="icon" aria-label="Choose icon and color" disabled={disabled} />}>
      <CustomTypeIcon icon={icon} color={color} />
    </Popover.Trigger>} />
    <Popover.Portal>
      <Popover.Positioner align="start" sideOffset={5} className="z-[60]">
        <Popover.Popup aria-label="Label appearance"
          className="w-60 max-w-(--available-width) max-h-(--available-height) overflow-y-auto rounded-lg border bg-popover p-2 text-popover-foreground shadow-md outline-none">
          <div role="group" aria-label="Icons" className="grid gap-1">
            <p className="px-1 text-xs font-medium text-muted-foreground">Icon</p>
            <div className="grid grid-cols-6 gap-1">
              {icons.map((entry) => <ActionTooltip key={entry.value} label={entry.label} render={<Button type="button" variant="ghost" size="icon-sm"
                aria-label={entry.label} aria-pressed={entry.value === icon} className={tile} disabled={disabled}
                onClick={() => setIcon(entry.value)}><CustomTypeIcon icon={entry.value} color={color} /></Button>} />)}
            </div>
          </div>
          <div role="group" aria-label="Colors" className="mt-2 grid gap-1 border-t pt-2">
            <p className="px-1 text-xs font-medium text-muted-foreground">Color</p>
            <div className="grid grid-cols-6 gap-1">
              {issueTypeColors.map((entry) => <ActionTooltip key={entry.value} label={entry.label} render={<Button type="button" variant="ghost" size="icon-sm"
                aria-label={entry.label} aria-pressed={entry.value === color} className={tile} disabled={disabled}
                onClick={() => setColor(entry.value)}>
                <span aria-hidden className="size-3 rounded-full" style={{ backgroundColor: entry.value }} />
              </Button>} />)}
            </div>
          </div>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>;
}
