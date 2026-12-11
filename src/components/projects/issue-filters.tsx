"use client";

import { Combobox } from "@base-ui/react/combobox";
import { IconArrowLeft, IconChartBar, IconCheck, IconChevronRight, IconCircleDashed, IconFilter2, IconTag, IconUser, IconX } from "@tabler/icons-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useAssigneeSearch } from "./assignee-picker";
import { useLabelSearch } from "./issue-labels";
import { Assignee, IssueStatusMark, issueTypeOptions, priorityOptions } from "./issue-meta";
import type { ProjectData } from "./types";
import { emptyFilters, type Filters } from "./work-views";

type Property = keyof Filters;
type FilterOption = { value: string; label: string; icon?: ReactNode };
type Choice = { property: Property; label: string; value?: string; icon?: ReactNode };
const properties = [
  { property: "status", label: "Status", icon: <IconCircleDashed /> },
  { property: "assignee", label: "Assignee", icon: <IconUser /> },
  { property: "priority", label: "Priority", icon: <IconChartBar /> },
  { property: "label", label: "Labels", icon: <IconTag /> },
] as const;
const noSelection: Choice[] = [];

export function FilterBar({ data, filters, change, renderHeader, showFilters }: {
  data: ProjectData; filters: Filters; change: (next: Filters) => void; renderHeader: (filter: ReactNode) => ReactNode; showFilters: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [property, setProperty] = useState<Property>();
  const [query, setQuery] = useState("");
  const [selectedAssignee, setSelectedAssignee] = useState<FilterOption>();
  const [selectedLabel, setSelectedLabel] = useState<FilterOption>();
  const searchingAssignee = open && showFilters && property === "assignee";
  const search = query.trim().toLowerCase();
  const assignees = useAssigneeSearch(data, query, searchingAssignee, !search);
  const searchingLabel = open && showFilters && property === "label";
  const labels = useLabelSearch(data, query, searchingLabel);
  const matchedCurrentUser = assignees.matches.some(({ id }) => id === data.userId);
  const options: Record<Property, FilterOption[]> = {
    status: data.statuses.map(({ id, name, category }) => ({
      value: id, label: name, icon: <IssueStatusMark category={category} name="" />,
    })),
    assignee: [
      ...[
        { value: "unassigned", label: "Unassigned", icon: <Assignee compact /> },
        { value: data.userId, label: "Current user", icon: <IconUser /> },
      ].filter((option) => !searchingAssignee || option.label.toLowerCase().includes(search) || (option.value === data.userId && matchedCurrentUser)),
      ...assignees.matches.filter(({ id }) => id !== data.userId).map(({ id, name }) => ({ value: id, label: name, icon: <Assignee name={name} compact /> })),
    ],
    priority: priorityOptions,
    label: issueTypeOptions(labels.matches),
  };
  const category = properties.find((entry) => entry.property === property);
  const choices: Choice[] = property ? options[property].map((option) => ({ ...option, property })) : [...properties];
  const active = properties.filter(({ property }) => filters[property]);

  function chooseProperty(next?: Property) {
    setProperty(next);
    setQuery("");
  }

  return <>
    {renderHeader(showFilters && (
        <Combobox.Root multiple value={noSelection} items={choices} open={open} inputValue={query} autoHighlight
          filter={property === "assignee" || property === "label" ? null : undefined}
          itemToStringLabel={(choice) => choice.label} onInputValueChange={setQuery}
          onOpenChange={(next) => { if (next) chooseProperty(); setOpen(next); }}
          onValueChange={([choice]) => {
            if (!choice) return;
            if (choice.value === undefined) {
              chooseProperty(choice.property);
              return;
            }
            if (choice.property === "assignee") setSelectedAssignee({ value: choice.value, label: choice.label });
            if (choice.property === "label") setSelectedLabel({ value: choice.value, label: choice.label });
            change({ ...filters, [choice.property]: filters[choice.property] === choice.value ? "" : choice.value });
            setOpen(false);
          }}>
          <Combobox.Trigger aria-label={active.length ? `Filters (${active.length} active)` : "Filters"}
            render={<Button type="button" variant={active.length ? "secondary" : "outline"} size="icon-sm" className="relative" />}>
            <IconFilter2 className="size-3.5" aria-hidden />
            {active.length > 0 && <span aria-hidden className="absolute -top-0.5 -right-0.5 grid min-w-4 place-items-center rounded-full bg-action px-1 text-[10px] leading-4 text-action-foreground">{active.length}</span>}
          </Combobox.Trigger>
          <Combobox.Portal>
            <Combobox.Positioner align="end" sideOffset={6} className="z-50">
              <Combobox.Popup className="w-60 max-w-(--available-width) overflow-hidden rounded-xl border bg-popover text-(length:--text-compact) text-popover-foreground shadow-md">
                <div className="flex items-center border-b px-2">
                  {category && <Button type="button" variant="ghost" size="icon-xs" aria-label="Back to filter categories" onClick={() => chooseProperty()}>
                    <IconArrowLeft aria-hidden />
                  </Button>}
                  <Combobox.Input aria-label={category ? `Search ${category.label.toLowerCase()}` : "Find a filter"} maxLength={100}
                    placeholder={category ? `Search ${category.label.toLowerCase()}…` : "Find a filter…"}
                    className="h-9 min-w-0 flex-1 bg-transparent px-2 outline-none placeholder:text-muted-foreground" />
                </div>
                {searchingAssignee && (assignees.pending || assignees.failed)
                  ? <p role="status" className="px-3 py-2 text-muted-foreground">{assignees.failed ? "Could not load people." : "Searching…"}</p>
                  : <Combobox.Empty className="px-3 py-2 text-muted-foreground empty:hidden">{searchingLabel && labels.failed ? "Could not load labels." : searchingLabel && labels.pending ? "Searching…" : "No matches."}</Combobox.Empty>}
                <Combobox.List className="max-h-[min(16rem,calc(var(--available-height)-2.5rem))] overflow-y-auto p-1 empty:p-0">
                  {(choice: Choice) => <Combobox.Item key={choice.value ?? choice.property} value={choice}
                    className="flex min-h-8 cursor-default items-center gap-2 rounded-md px-2 outline-none select-none data-highlighted:bg-accent">
                    {choice.icon && <span aria-hidden className="inline-flex shrink-0 [&>svg]:size-4">{choice.icon}</span>}
                    <span className="min-w-0 flex-1 truncate">{choice.label}</span>
                    {choice.value === undefined ? <IconChevronRight aria-hidden className="size-3.5 text-muted-foreground" />
                      : filters[choice.property] === choice.value && <><IconCheck aria-hidden className="size-4 text-primary" /><span className="sr-only">Applied</span></>}
                  </Combobox.Item>}
                </Combobox.List>
              </Combobox.Popup>
            </Combobox.Positioner>
          </Combobox.Portal>
        </Combobox.Root>
    ))}
    {showFilters && active.length > 0 && <div className="flex flex-wrap items-center gap-1.5 px-3 pt-2 sm:px-4" aria-label="Applied filters" role="group">
      {active.map(({ property, label }) => {
        const selected = property === "assignee" ? selectedAssignee : property === "label" ? selectedLabel : undefined;
        const choice = selected?.value === filters[property] ? selected : options[property].find(({ value }) => value === filters[property]);
        return <Button key={property} variant="outline" size="xs"
          aria-label={`Remove ${label.toLowerCase()} filter${choice ? ` for ${choice.label}` : ""}`}
          onClick={() => change({ ...filters, [property]: "" })}>
          {choice?.label ?? label}<IconX aria-hidden />
        </Button>;
      })}
      <Button variant="ghost" size="xs" onClick={() => change(emptyFilters)}>Clear filters</Button>
    </div>}
  </>;
}
