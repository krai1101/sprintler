"use client";

import { useQuery } from "@tanstack/react-query";
import { IconArrowDown, IconArrowUp, IconDownload, IconSearch } from "@tabler/icons-react";
import Link from "next/link";
import { useState } from "react";
import { NewProjectButton } from "@/components/projects/project-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SelectOptions } from "@/components/ui/select";
import { ActionTooltip } from "@/components/ui/tooltip";
import { downloadCsv } from "@/lib/download-csv";
import { spacePath } from "@/lib/organization-paths";
import { settingsHref } from "@/lib/settings-navigation";
import { spaceDirectoryQuery } from "@/lib/settings-queries";
import { SettingsQueryState } from "@/components/settings-query-state";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { apiRequest } from "@/lib/http";
import type { listSpaceDirectory } from "@/server/projects";

type Directory = Awaited<ReturnType<typeof listSpaceDirectory>> & { canCreate: boolean };
type Filter = "active" | "archived" | "all";
const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const workflowLabels = { scrum: "Scrum", kanban: "Kanban" };
const filters = [
  { value: "active", label: "Active" },
  { value: "archived", label: "Archived" },
  { value: "all", label: "All spaces" },
] as const;

export function SettingsSpaceDirectory({ userId, workspaceId, organizationSlug }: {
  userId: string; workspaceId: string; organizationSlug: string;
}) {
  return <SpaceDirectory userId={userId} workspaceId={workspaceId} organizationSlug={organizationSlug} linkToSettings />;
}

export function SpaceDirectory({ initialData, userId, workspaceId, organizationSlug, linkToSettings = false, transfer = false, initialFilter = "active" }: {
  initialData?: Directory; userId: string; workspaceId: string; organizationSlug: string;
  linkToSettings?: boolean; transfer?: boolean; initialFilter?: Filter;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>(initialFilter);
  const [ascending, setAscending] = useState(true);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const query = useDebouncedValue(search.trim(), 250);
  const status = filter;
  const key = new URLSearchParams({ q: query, status, order: ascending ? "asc" : "desc" }).toString();
  const [position, setPosition] = useState({ key, page: 1 });
  const page = position.key === key ? position.page : 1;
  const { data, error, refetch } = useQuery({
    ...spaceDirectoryQuery(userId, workspaceId, key + "&page=" + page),
    initialData: page === 1 && !query && ascending && status === initialFilter ? initialData : undefined,
  });
  const visible = data?.spaces ?? [];
  const groups = [
    { status: "Active", spaces: visible.filter((space) => !space.archivedAt) },
    { status: "Archived", spaces: visible.filter((space) => space.archivedAt) },
  ].filter((group) => group.spaces.length > 0);

  async function exportCsv() {
    setExporting(true);
    setExportError("");
    try {
      const rows: Directory["spaces"] = [];
      let exportPage = 1;
      let more = true;
      while (more) {
        const chunk = await apiRequest<Directory>(`/api/workspaces/${workspaceId}/settings/spaces?${key}&page=${exportPage}`);
        rows.push(...chunk.spaces);
        more = chunk.hasNext;
        exportPage++;
      }
      await downloadCsv(organizationSlug + "-spaces.csv",
        ["Name", "Key", "Description", "Workflow", "Status", "Members", "Issues", "Created"],
        rows.map((space) => [
          space.name, space.key, space.description, workflowLabels[space.kind], space.archivedAt ? "Archived" : "Active",
          space.members, space.issues, new Date(space.createdAt).toISOString().slice(0, 10),
        ]));
    } catch {
      setExportError("Could not export spaces. Try again.");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 basis-full flex-wrap items-center gap-2 sm:basis-auto sm:flex-nowrap">
          <div className="relative min-w-40 flex-1 sm:max-w-80">
            <IconSearch className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={search} maxLength={100} onChange={(event) => { setSearch(event.target.value); setPosition({ key, page: 1 }); }} placeholder="Filter by name or key…" aria-label="Filter spaces by name or key" className="pl-8" />
          </div>
          {!transfer && <SelectOptions label="Space status" className="w-28 shrink-0 data-[size=default]:h-9" value={status}
            options={filters} onValueChange={(value) => { if (value) { setFilter(value); setPosition({ key, page: 1 }); } }} />}
        </div>
        {!transfer && <div className="ml-auto flex shrink-0 items-center gap-2">
          <Button variant="outline" onClick={exportCsv} disabled={exporting || visible.length === 0} aria-busy={exporting}>
            <IconDownload aria-hidden="true" /> Export CSV
          </Button>
          {data?.canCreate && <NewProjectButton workspaceId={workspaceId} organizationSlug={organizationSlug} />}
        </div>}
      </div>
      {exportError && <p role="alert" className="text-sm text-destructive">{exportError}</p>}
      {(!data || error) ? <SettingsQueryState error={error} retry={() => void refetch()} /> : <div className="min-w-0">
        <table className="w-full table-fixed text-left text-sm">
          <caption className="sr-only">Organization spaces</caption>
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th scope="col" aria-sort={ascending ? "ascending" : "descending"} className="px-3 py-2.5 font-medium md:w-[29%]">
                <button type="button" onClick={() => { setAscending(!ascending); setPosition({ key, page: 1 }); }} className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
                  Name {ascending ? <IconArrowUp className="size-3" aria-hidden="true" /> : <IconArrowDown className="size-3" aria-hidden="true" />}
                </button>
              </th>
              <th scope="col" className="hidden px-3 py-2.5 font-medium md:table-cell">Description</th>
              <th scope="col" className="hidden w-24 px-3 py-2.5 font-medium sm:table-cell">Workflow</th>
              <th scope="col" className="hidden w-20 px-3 py-2.5 text-right font-medium xl:table-cell">Members</th>
              <th scope="col" className="hidden w-16 px-3 py-2.5 text-right font-medium xl:table-cell">Issues</th>
              <th scope="col" className="hidden w-30 px-3 py-2.5 font-medium lg:table-cell">Created</th>
            </tr>
          </thead>
          {groups.map((group) => <tbody key={group.status}>
            <tr>
              <th scope="rowgroup" colSpan={6} className="bg-muted/35 px-3 py-2 text-xs font-medium text-muted-foreground">
                {group.status} <span className="ml-1 tabular-nums">{group.spaces.length}</span>
              </th>
            </tr>
            {group.spaces.map((space) => {
              const path = spacePath(organizationSlug, space.key);
              const href = transfer ? settingsHref("transfer", path) : linkToSettings || space.archivedAt ? settingsHref("spaceOverview", path) : path;
              return (
                <tr key={space.id} className="border-b border-border/60 hover:bg-muted/30">
                  <th scope="row" className="p-0 font-normal">
                    <Link href={href} className="flex min-h-12 items-center gap-2 px-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
                      <span className="min-w-0 truncate font-medium">{space.name}</span>
                      <span className="shrink-0 font-mono text-xs text-muted-foreground">{space.key}</span>
                    </Link>
                  </th>
                  <ActionTooltip label={space.description} render={<td className="hidden truncate px-3 text-muted-foreground md:table-cell">{space.description || "—"}</td>} />
                  <td className="hidden px-3 text-muted-foreground sm:table-cell">{workflowLabels[space.kind]}</td>
                  <td className="hidden px-3 text-right text-muted-foreground tabular-nums xl:table-cell">{space.members}</td>
                  <td className="hidden px-3 text-right text-muted-foreground tabular-nums xl:table-cell">{space.issues}</td>
                  <td className="hidden px-3 text-xs whitespace-nowrap text-muted-foreground lg:table-cell">{dateFormat.format(new Date(space.createdAt))}</td>
                </tr>
              );
            })}
          </tbody>)}
          {visible.length === 0 && <tbody><tr><td colSpan={6} className="px-4 py-12 text-center text-sm text-muted-foreground">
            {query ? "No spaces match your search." : status === "archived" ? "No archived spaces." : <h2 className="text-sm font-medium">No spaces yet</h2>}
          </td></tr></tbody>}
        </table>
        {(page > 1 || data.hasNext) && <div className="mt-3 flex items-center justify-end gap-2">
          <Button variant="outline" size="sm" disabled={page === 1} onClick={() => setPosition({ key, page: page - 1 })}>Previous</Button>
          <span className="text-xs text-muted-foreground">Page {page}</span>
          <Button variant="outline" size="sm" disabled={!data.hasNext} onClick={() => setPosition({ key, page: page + 1 })}>Next</Button>
        </div>}
      </div>}
    </div>
  );
}
