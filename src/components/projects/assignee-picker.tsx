"use client";

import { Combobox } from "@base-ui/react/combobox";
import { IconCheck } from "@tabler/icons-react";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/http";
import { projectQueryKey, type ProjectQueryScope } from "@/lib/project-queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { Assignee } from "./issue-meta";

const unassigned = { id: "", name: "Unassigned" };

export function useAssigneeSearch(scope: ProjectQueryScope, input: string, enabled: boolean, excludeCurrent = false) {
  const term = input.trim();
  const query = useDebouncedValue(term, 200);
  const ready = term === query;
  const result = useQuery({
    queryKey: [...projectQueryKey(scope), "assignees", query, excludeCurrent],
    enabled: enabled && ready,
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ query });
      if (excludeCurrent) params.set("excludeCurrent", "1");
      return apiRequest<{ id: string; name: string }[]>(`/api/projects/${scope.project.id}/assignees?${params}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
      });
    },
  });
  return { matches: ready ? result.data ?? [] : [], pending: enabled && (!ready || result.isPending), failed: ready && result.isError };
}

export function AssigneePicker({ scope, value, assigneeName, onChange, label = "Assignee", disabled, compact, unassignedLabel, className }: {
  scope: ProjectQueryScope;
  value: string;
  assigneeName?: string | null;
  onChange: (id: string, name: string | null) => void;
  label?: string;
  disabled?: boolean;
  compact?: boolean;
  unassignedLabel?: string;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const { matches, pending, failed } = useAssigneeSearch(scope, input, open && !disabled);
  const selected = value ? { id: value, name: assigneeName || "Assigned" } : unassigned;
  const items = unassigned.name.toLowerCase().includes(input.trim().toLowerCase()) ? [unassigned, ...matches] : matches;

  return <Combobox.Root items={items} value={selected} inputValue={input} open={open} disabled={disabled} filter={null} autoHighlight
    isItemEqualToValue={(item, selection) => item.id === selection.id} itemToStringLabel={(item) => item.name}
    onInputValueChange={setInput} onOpenChange={(next) => { setOpen(next); setInput(""); }}
    onValueChange={(item) => { if (item) onChange(item.id, item.id ? item.name : null); }}>
    <Combobox.Trigger aria-label={label} render={<Button type="button" size="sm" variant={compact ? "outline" : "ghost"}
      className={cn("min-w-0 justify-start gap-2 font-normal", compact && "h-7 px-2 text-muted-foreground", className)} />}>
      <Assignee name={value ? assigneeName : null} compact decorative />
      <span className="truncate">{value ? selected.name : unassignedLabel ?? unassigned.name}</span>
    </Combobox.Trigger>
    <Combobox.Portal>
      <Combobox.Positioner className="z-60" align="start" sideOffset={5}>
        <Combobox.Popup className="w-60 max-w-(--available-width) overflow-hidden rounded-lg border bg-popover text-(length:--text-compact) text-popover-foreground shadow-md">
          <Combobox.Input aria-label="Search assignees" placeholder="Search assignees…" maxLength={100}
            className="h-9 w-full border-b bg-transparent px-3 outline-none" />
          {(pending || failed) && <p role="status" className="px-3 py-2 text-muted-foreground">{failed ? "Could not load people." : "Searching…"}</p>}
          {!pending && !failed && <Combobox.Empty className="px-3 py-2 text-muted-foreground empty:hidden">No matching people.</Combobox.Empty>}
          <Combobox.List className="max-h-60 overflow-y-auto p-1 empty:p-0">
            {(item: typeof unassigned) => <Combobox.Item key={item.id} value={item} className="flex min-h-8 items-center gap-2 rounded-md px-2 outline-none data-highlighted:bg-accent">
              <Assignee name={item.id ? item.name : null} compact decorative />
              <span className="min-w-0 flex-1 truncate">{item.name}</span>
              <Combobox.ItemIndicator><IconCheck className="size-4" aria-hidden /></Combobox.ItemIndicator>
            </Combobox.Item>}
          </Combobox.List>
        </Combobox.Popup>
      </Combobox.Positioner>
    </Combobox.Portal>
  </Combobox.Root>;
}
