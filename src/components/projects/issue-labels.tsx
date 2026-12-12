"use client";

import { Combobox } from "@base-ui/react/combobox";
import { useQuery } from "@tanstack/react-query";
import { IconCheck, IconPlus, IconTag } from "@tabler/icons-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ActionTooltip } from "@/components/ui/tooltip";
import { apiRequest, errorMessage } from "@/lib/http";
import { isActiveIssueType, type IssueTypeDefinition } from "@/lib/issue-catalog";
import { cn } from "@/lib/utils";
import { projectQueryKey, type ProjectQueryScope } from "@/lib/project-queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { CustomTypeIcon } from "./issue-meta";

type Label = Pick<IssueTypeDefinition, "id" | "name" | "icon" | "color">;

export function IssueLabelChips({ labels, limit, className, children }: { labels: readonly Label[]; limit?: number; className?: string; children?: ReactNode }) {
  if (!labels.length && !children) return null;
  const visible = labels.slice(0, limit ?? labels.length);
  return <span className={cn("flex min-w-0 flex-wrap items-center gap-1 text-xs", className)}>
    {visible.map((label) => <span key={label.id} data-slot="issue-label-chip"
      className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-full border bg-background px-1.5 py-0.5 text-muted-foreground">
      <CustomTypeIcon icon={label.icon} color={label.color} />
      <span className="truncate">{label.name}</span>
    </span>)}
    {labels.length > visible.length && <span className="text-muted-foreground" aria-label={`${labels.length - visible.length} more labels`}>
      +{labels.length - visible.length}
    </span>}
    {children}
  </span>;
}

export function useLabelSearch(scope: ProjectQueryScope, input: string, enabled: boolean) {
  const search = useDebouncedValue(input.trim(), 200);
  const result = useQuery({
    queryKey: [...projectQueryKey(scope), "label-search", search],
    queryFn: ({ signal }) => apiRequest<IssueTypeDefinition[]>(`/api/projects/${scope.project.id}/labels/search?${new URLSearchParams({ q: search })}`, { signal }),
    enabled,
  });
  const waiting = search !== input.trim();
  return { matches: waiting ? [] : result.data ?? [], pending: result.isFetching || waiting, failed: !waiting && result.isError };
}

export function IssueLabelPicker({ scope, value, valueIds, onChange, save, disabled }: {
  scope: ProjectQueryScope;
  value: IssueTypeDefinition[];
  valueIds?: string[];
  onChange?: (labels: IssueTypeDefinition[]) => void;
  save?: (ids: string[], original: string[]) => Promise<void>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<IssueTypeDefinition[]>([]);
  const [original, setOriginal] = useState<string[]>([]);
  const [unresolved, setUnresolved] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const selected = save && open ? draft : value;
  const results = useLabelSearch(scope, query, open && !disabled);
  const selectedMatches = selected.filter((item) => item.name.toLowerCase().includes(query.trim().toLowerCase()));
  const options = [...new Map([...selectedMatches, ...results.matches].map((label) => [label.id, label])).values()];
  const hasSpaceLabels = options.some((label) => label.projectId);
  const draftIds = [...unresolved, ...draft.map(({ id }) => id)];
  const dirty = draftIds.length !== original.length || draftIds.some((id) => !original.includes(id));

  async function apply() {
    if (!save || saving || !dirty) return;
    setSaving(true);
    setError("");
    try {
      await save(draftIds, original);
      setOpen(false);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  }

  return <Combobox.Root multiple items={options} value={selected} filter={null} inputValue={query} onInputValueChange={setQuery}
    open={open} disabled={disabled} onOpenChange={(next) => {
      if (saving) return;
      if (next) {
        setDraft(value);
        const found = value.map(({ id }) => id);
        setOriginal(valueIds ?? found);
        setUnresolved(valueIds?.filter((id) => !found.includes(id)) ?? []);
        setQuery("");
        setError("");
      }
      setOpen(next);
    }}
    itemToStringLabel={(label) => label.name} itemToStringValue={(label) => label.id}
    isItemEqualToValue={(a, b) => a.id === b.id}
    onValueChange={(next) => {
      if (save) setDraft(next);
      else onChange?.(next);
    }} autoHighlight>
    {save ? <ActionTooltip label="Change labels" render={
      <Combobox.Trigger aria-label={value.length ? `Change labels: ${value.map(({ name }) => name).join(", ")}` : "Change labels"} render={
        <Button type="button" variant="ghost" size="sm" className="h-auto min-h-6 max-w-full justify-start rounded-md border-0 px-0 font-normal text-muted-foreground hover:bg-transparent aria-expanded:bg-transparent [&_[data-slot=issue-label-chip]:hover]:bg-accent" />
      }>
        <IssueLabelChips labels={value} className="text-(length:--text-compact)">
          <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full hover:bg-accent"><IconPlus className="size-3.5" /></span>
        </IssueLabelChips>
      </Combobox.Trigger>
    } /> : <Combobox.Trigger aria-label="Labels" render={
      <Button type="button" variant="outline" size="sm" className="h-7 px-2 font-normal text-muted-foreground" />
    }>
      <IconTag aria-hidden /> {value.length ? `Labels (${value.length})` : "Labels"}
    </Combobox.Trigger>}
    <Combobox.Portal>
      <Combobox.Positioner className="z-60" side={save ? "left" : "bottom"} sideOffset={6} align="start">
        <Combobox.Popup className="w-64 max-w-(--available-width) overflow-hidden rounded-lg border bg-popover text-(length:--text-compact) text-popover-foreground shadow-md">
          <Combobox.Input aria-label="Find a label" placeholder={save ? "Change or add labels…" : "Find a label…"} maxLength={100}
            className="h-9 w-full border-b bg-transparent px-3 outline-none" />
          <Combobox.Empty className="px-3 py-2 text-xs text-muted-foreground empty:hidden">{results.failed ? "Could not load labels." : results.pending ? "Searching…" : "No labels found."}</Combobox.Empty>
          <Combobox.List className="max-h-60 overflow-y-auto p-1 empty:p-0">
            {(label: IssueTypeDefinition) => <Combobox.Item key={label.id} value={label}
              disabled={saving}
              className="flex min-h-8 items-center gap-2 rounded-md px-2 outline-none data-disabled:opacity-50 data-highlighted:bg-accent">
              <CustomTypeIcon icon={label.icon} color={label.color} />
              <span className="min-w-0 flex-1 truncate">{label.name}</span>
              <span className="text-xs text-muted-foreground">{!isActiveIssueType(label) ? "Archived" : hasSpaceLabels ? label.projectId ? "Space" : "Organization" : ""}</span>
              <Combobox.ItemIndicator><IconCheck aria-hidden className="size-4" /></Combobox.ItemIndicator>
            </Combobox.Item>}
          </Combobox.List>
          {save && <div className="grid gap-2 border-t p-2">
            {error && <p role="alert" className="text-xs text-destructive">{error}</p>}
            <Button type="button" size="sm" className="justify-self-end" disabled={!dirty || saving} aria-busy={saving} onClick={() => void apply()}>
              Apply
            </Button>
          </div>}
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  </Combobox.Root>;
}
