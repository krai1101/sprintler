"use client";

import { ContextMenu } from "@base-ui/react/context-menu";
import { IconChartBar, IconCircleDot, IconExternalLink, IconLink, IconTag, IconUser } from "@tabler/icons-react";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuItem, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuSeparator, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger } from "@/components/ui/dropdown-menu";
import { Assignee, CustomTypeIcon, IssueStatusMark, priorityOptions } from "./issue-meta";
import { useAssigneeSearch } from "./assignee-picker";
import { useLabelSearch } from "./issue-labels";
import type { IssueRow, ProjectData } from "./types";

export type IssueActions = {
  open: (issue: IssueRow) => void;
  copyLink: (issue: IssueRow) => void;
  update?: (id: string, fields: Partial<Pick<IssueRow, "statusId" | "priority" | "assigneeId" | "labelIds">> & { expectedLabelIds?: string[] }) => void;
};

type MenuProps = {
  data: ProjectData;
  issue: IssueRow;
  actions: IssueActions;
  pending: boolean;
  planningItems?: ReactNode;
};

function AssigneeMenu({ data, issue, disabled, change }: {
  data: ProjectData; issue: IssueRow; disabled: boolean; change: (assignee: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const keyboardOpen = useRef(false);
  const { matches, pending, failed } = useAssigneeSearch(data, query, open && !disabled);
  return <DropdownMenuSub onOpenChange={(next, details) => {
    setOpen(next);
    setQuery("");
    keyboardOpen.current = next && (details.reason === "list-navigation" || details.event.type === "keydown");
  }} onOpenChangeComplete={(opened) => {
    if (opened && keyboardOpen.current) search.current?.focus();
  }}>
    <DropdownMenuSubTrigger disabled={disabled}><IconUser aria-hidden /> Assignee</DropdownMenuSubTrigger>
    <DropdownMenuSubContent className="w-56">
      <input ref={search} type="text" aria-label="Search assignees" placeholder="Assign to…" maxLength={100} value={query} onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => { if (!["Escape", "Tab", "ArrowDown", "ArrowUp"].includes(event.key)) event.stopPropagation(); }}
        className="mb-1 h-8 w-full rounded-md border bg-background px-2 text-(length:--text-compact) outline-none focus-visible:border-ring" />
      <DropdownMenuRadioGroup value={issue.assigneeId ?? ""} onValueChange={(id) => change(id || null)}>
        <DropdownMenuRadioItem value="" closeOnClick><Assignee compact decorative />Unassigned</DropdownMenuRadioItem>
        {matches.map((member) => <DropdownMenuRadioItem key={member.id} value={member.id} closeOnClick>
          <Assignee name={member.name} compact decorative /><span className="truncate">{member.name}</span>
        </DropdownMenuRadioItem>)}
      </DropdownMenuRadioGroup>
      {(pending || failed || !matches.length) && <p role="status" className="px-2 py-1.5 text-xs text-muted-foreground">
        {failed ? "Could not load people." : pending ? "Searching…" : "No matching people."}
      </p>}
    </DropdownMenuSubContent>
  </DropdownMenuSub>;
}

function LabelsMenu({ data, issue, pending, update }: { data: ProjectData; issue: IssueRow; pending: boolean; update: NonNullable<IssueActions["update"]> }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const search = useRef<HTMLInputElement>(null);
  const keyboardOpen = useRef(false);
  const results = useLabelSearch(data, query, open && !pending);
  const selected = issue.labels.filter((label) => label.name.toLowerCase().includes(query.trim().toLowerCase()));
  const labels = [...new Map([...selected, ...results.matches].map((label) => [label.id, label])).values()];
  return <DropdownMenuSub onOpenChange={(next, details) => {
    setOpen(next);
    setQuery("");
    keyboardOpen.current = next && (details.reason === "list-navigation" || details.event.type === "keydown");
  }} onOpenChangeComplete={(next) => { if (next && keyboardOpen.current) search.current?.focus(); }}>
    <DropdownMenuSubTrigger disabled={pending}><IconTag aria-hidden /> Labels</DropdownMenuSubTrigger>
    <DropdownMenuSubContent className="w-56 max-h-64">
      <input ref={search} aria-label="Search labels" placeholder="Find a label…" maxLength={100} value={query} onChange={(event) => setQuery(event.target.value)}
        onKeyDown={(event) => { if (!["Escape", "Tab", "ArrowDown", "ArrowUp"].includes(event.key)) event.stopPropagation(); }}
        className="mb-1 h-8 w-full rounded-md border bg-background px-2 text-(length:--text-compact)" />
      {labels.map((label) => <DropdownMenuCheckboxItem key={label.id} checked={issue.labelIds.includes(label.id)} closeOnClick
        onCheckedChange={(checked) => update(issue.id, {
          expectedLabelIds: issue.labelIds,
          labelIds: checked ? [...issue.labelIds, label.id] : issue.labelIds.filter((id) => id !== label.id),
        })}>
        <CustomTypeIcon icon={label.icon} color={label.color} />{label.name}
      </DropdownMenuCheckboxItem>)}
      {!labels.length && <p role="status" className="px-2 py-1 text-xs text-muted-foreground">{results.failed ? "Could not load labels." : results.pending ? "Searching…" : "No labels found."}</p>}
    </DropdownMenuSubContent>
  </DropdownMenuSub>;
}

function IssueActionItems({ data, issue, actions, pending, planningItems }: MenuProps) {
  const { update, open, copyLink } = actions;
  return <>
    {update && <>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={pending}><IconCircleDot aria-hidden /> Status</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup value={issue.statusId} onValueChange={(statusId) => update(issue.id, { statusId })}>
            {data.statuses.map((status) => <DropdownMenuRadioItem key={status.id} value={status.id} closeOnClick>
              <IssueStatusMark category={status.category} name={status.name} decorative />{status.name}
            </DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger disabled={pending}><IconChartBar aria-hidden /> Priority</DropdownMenuSubTrigger>
        <DropdownMenuSubContent>
          <DropdownMenuRadioGroup value={issue.priority} onValueChange={(value) => {
            const option = priorityOptions.find((item) => item.value === value);
            if (option) update(issue.id, { priority: option.value });
          }}>
            {priorityOptions.map(({ value, label, icon }) => <DropdownMenuRadioItem key={value} value={value} closeOnClick>
              {icon}{label}
            </DropdownMenuRadioItem>)}
          </DropdownMenuRadioGroup>
        </DropdownMenuSubContent>
      </DropdownMenuSub>
      <AssigneeMenu data={data} issue={issue} disabled={pending} change={(assigneeId) => update(issue.id, { assigneeId })} />
      <LabelsMenu data={data} issue={issue} pending={pending} update={update} />
    </>}
    {planningItems && <>{update && <DropdownMenuSeparator />}{planningItems}</>}
    {(update || planningItems) && <DropdownMenuSeparator />}
    <DropdownMenuItem onClick={() => open(issue)}><IconExternalLink aria-hidden /> Open issue</DropdownMenuItem>
    <DropdownMenuItem onClick={() => copyLink(issue)}><IconLink aria-hidden /> Copy issue link</DropdownMenuItem>
  </>;
}

export function IssueContextMenu({ children, ...props }: MenuProps & { children: ReactElement }) {
  return <ContextMenu.Root>
    <ContextMenu.Trigger render={children} />
    <DropdownMenuContent className="w-44"><IssueActionItems {...props} /></DropdownMenuContent>
  </ContextMenu.Root>;
}
