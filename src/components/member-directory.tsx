"use client";

import { IconArrowDown, IconArrowUp, IconDots, IconMail, IconPlus, IconSearch } from "@tabler/icons-react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { SettingsQueryState } from "@/components/settings-query-state";
import { ActionTooltip } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { SelectOptions } from "@/components/ui/select";
import { downloadCsv } from "@/lib/download-csv";
import { avatarColorClass } from "@/lib/avatar-color";
import { apiRequest } from "@/lib/http";
import { teamDirectoryQuery } from "@/lib/settings-queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { readTeam } from "@/server/team";

type Team = Awaited<ReturnType<typeof readTeam>>;
type Role = Team["members"][number]["role"];
const roleLabels = { owner: "Owner", admin: "Admin", member: "Member" };
const filters = [
  { value: "all", label: "All roles" },
  { value: "owner", label: "Owner" },
  { value: "admin", label: "Admin" },
  { value: "member", label: "Member" },
] as const;
const dateFormat = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
export function MemberDirectory({ team, busy, onAdd, onChangeRole, onRemove, onRevoke }: {
  team: Team;
  busy: boolean;
  onAdd?: () => void;
  onChangeRole: (id: string, role: Role) => void;
  onRemove: (id: string) => void;
  onRevoke: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<Role | "all">("all");
  const [ascending, setAscending] = useState(true);
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const owner = team.workspace.role === "owner";
  const admin = team.workspace.role !== "member";
  const query = useDebouncedValue(search.trim(), 200);
  const ready = query === search.trim();
  function searchParams(page: number) {
    const params = new URLSearchParams({ query, page: String(page), order: ascending ? "asc" : "desc" });
    if (role !== "all") params.set("role", role);
    return params;
  }
  const directory = useQuery({ ...teamDirectoryQuery(team.selfId, team.workspace.id, team.workspace.role, searchParams(page).toString()),
    enabled: ready, placeholderData: keepPreviousData });
  const members = directory.data?.members ?? [];
  const invites = directory.data?.invites ?? [];
  const hasNext = directory.data?.membersHaveNext || directory.data?.invitesHaveNext;
  const changingPage = !ready || directory.isPlaceholderData;
  const hasResults = members.length > 0 || invites.length > 0;

  async function exportMembers() {
    setExporting(true);
    setExportError("");
    try {
      const all: Team["members"] = [];
      const params = searchParams(1);
      for (let page = 1; ; page++) {
        params.set("page", String(page));
        const batch = await apiRequest<Team>(`/api/workspaces/${team.workspace.id}/settings?${params}`, { signal: AbortSignal.timeout(20_000) });
        all.push(...batch.members);
        if (!batch.membersHaveNext) break;
      }
      await downloadCsv(team.workspace.slug + "-members.csv",
        ["Name", "Username", "Email", "Role", "Shared spaces", "Joined"],
        all.map((member) => [
          member.name, member.username ?? "", member.email ?? "", roleLabels[member.role],
          member.sharedSpaces, new Date(member.joinedAt).toISOString().slice(0, 10),
        ]));
    } catch {
      setExportError("Could not export members. Try again.");
    } finally {
      setExporting(false);
    }
  }

  return <div className="@container grid min-w-0 gap-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-auto">
        <div className="relative min-w-0 flex-1 sm:max-w-80">
          <IconSearch aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input className="pl-8" value={search} maxLength={254} onChange={(event) => { setSearch(event.target.value); setPage(1); }}
            aria-label="Search members" placeholder={admin ? "Search by name, username, or email" : "Search by name or username"} />
        </div>
        <SelectOptions label="Filter by role" className="w-27 shrink-0 data-[size=default]:h-9" value={role} options={filters}
          onValueChange={(value) => { if (value) { setRole(value); setPage(1); } }} />
      </div>
      {admin && <div className="ml-auto flex items-center gap-2">
        <Button variant="outline" onClick={exportMembers} disabled={exporting || changingPage || (members.length === 0 && page === 1)} aria-busy={exporting}>Export CSV</Button>
        {onAdd && <Button disabled={busy} onClick={onAdd}><IconPlus aria-hidden />Add member</Button>}
      </div>}
    </div>
    {exportError && <p role="alert" className="text-sm text-destructive">{exportError}</p>}

    {directory.error || !directory.data ? <SettingsQueryState error={directory.error} retry={() => void directory.refetch()} /> : <>
    <table className="w-full table-fixed text-left text-sm" aria-busy={changingPage}>
      <caption className="sr-only">Organization members and invitations</caption>
      <thead className="text-xs text-muted-foreground">
        <tr>
          <th scope="col" aria-sort={ascending ? "ascending" : "descending"} className="px-3 py-2.5 font-medium">
            <button type="button" onClick={() => { setAscending((value) => !value); setPage(1); }} className="inline-flex items-center gap-1 rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              Name {ascending ? <IconArrowUp aria-hidden className="size-3" /> : <IconArrowDown aria-hidden className="size-3" />}
            </button>
          </th>
          {admin && <th scope="col" className="hidden w-[29%] px-3 py-2.5 font-medium @lg:table-cell">Email</th>}
          <th scope="col" className="w-19 px-3 py-2.5 font-medium @lg:w-24">Role</th>
          <ActionTooltip label="Active spaces you and this member both have access to" render={<th scope="col" className="hidden w-29 px-3 py-2.5 font-medium @2xl:table-cell">Shared spaces</th>} />
          <th scope="col" className="hidden w-30 px-3 py-2.5 font-medium @xl:table-cell">Joined</th>
          {admin && <th scope="col" className="w-11"><span className="sr-only">Actions</span></th>}
        </tr>
      </thead>
      {members.length > 0 && <tbody>
        <tr><th scope="rowgroup" colSpan={admin ? 6 : 4} className="rounded-md bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">
          Active <span className="ml-1 tabular-nums">{members.length}{(page > 1 || directory.data.membersHaveNext) && " on this page"}</span>
        </th></tr>
        {members.map((member) => {
          const canManage = member.id !== team.selfId && member.role !== "owner" && (owner || (admin && member.role === "member"));
          const initials = member.name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join("").toUpperCase();
          return <tr key={member.id} className="border-b border-border/60 hover:bg-muted/30">
            <th scope="row" className="px-3 py-3 font-normal">
              <div className="flex min-w-0 items-center gap-2.5">
                <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold ${avatarColorClass}`}>{initials || "?"}</span>
                <div className="min-w-0">
                  <ActionTooltip label={member.name} render={<p className="truncate font-medium">{member.name}{member.id === team.selfId && <span className="font-normal text-muted-foreground"> (you)</span>}</p>} />
                  {member.username && <p className="truncate text-xs text-muted-foreground">{member.username}</p>}
                  {member.email && <ActionTooltip label={member.email} render={<p className="truncate text-xs text-muted-foreground @lg:hidden">{member.email}</p>} />}
                </div>
              </div>
            </th>
            {admin && <ActionTooltip label={member.email} render={<td className="hidden truncate px-3 text-muted-foreground @lg:table-cell">{member.email}</td>} />}
            <td className="px-3"><Badge variant={member.role === "member" ? "outline" : "secondary"}>{roleLabels[member.role]}</Badge></td>
            <td className="hidden px-3 text-muted-foreground tabular-nums @2xl:table-cell">{member.sharedSpaces}</td>
            <td className="hidden px-3 text-xs whitespace-nowrap text-muted-foreground @xl:table-cell">{dateFormat.format(new Date(member.joinedAt))}</td>
            {admin && <td className="pr-1">
              {canManage && <DropdownMenu>
                <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${member.name}`} disabled={busy || changingPage} />}>
                  <IconDots aria-hidden />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  {owner && team.canWrite && <>
                    <DropdownMenuItem onClick={() => onChangeRole(member.id, member.role === "member" ? "admin" : "member")}>
                      {member.role === "member" ? "Make admin" : "Make member"}
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onChangeRole(member.id, "owner")}>Transfer ownership</DropdownMenuItem>
                  </>}
                  <DropdownMenuItem variant="destructive" onClick={() => onRemove(member.id)}>Remove member</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>}
            </td>}
          </tr>;
        })}
      </tbody>}
      {admin && invites.length > 0 && <tbody>
        <tr><th scope="rowgroup" colSpan={6} className="rounded-md bg-muted px-3 py-2 text-xs font-medium text-muted-foreground">
          Pending invitations <span className="ml-1 tabular-nums">{invites.length}{(page > 1 || directory.data.invitesHaveNext) && " on this page"}</span>
        </th></tr>
        {invites.map((invite) => <tr key={invite.id} className="border-b border-border/60 hover:bg-muted/30">
          <th scope="row" className="px-3 py-3 font-normal">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground"><IconMail aria-hidden className="size-3.5" /></span>
              <div className="min-w-0">
                <ActionTooltip label={invite.email} render={<p className="truncate font-medium @lg:hidden">{invite.email}</p>} />
                <p className="text-xs text-muted-foreground">Expires {dateFormat.format(new Date(invite.expiresAt))}</p>
              </div>
            </div>
          </th>
          <ActionTooltip label={invite.email} render={<td className="hidden truncate px-3 text-muted-foreground @lg:table-cell">{invite.email}</td>} />
          <td className="px-3"><Badge variant="outline">{roleLabels[invite.role]}</Badge></td>
          <td className="hidden @2xl:table-cell" />
          <td className="hidden @xl:table-cell" />
          <td className="pr-1">
            {(owner || invite.role === "member") && <DropdownMenu>
              <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for invitation to ${invite.email}`} disabled={busy || changingPage} />}>
                <IconDots aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-40">
                <DropdownMenuItem variant="destructive" onClick={() => onRevoke(invite.id)}>Revoke invitation</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>}
          </td>
        </tr>)}
      </tbody>}
      {!hasResults && <tbody><tr><td colSpan={admin ? 6 : 4} className="border-t px-4 py-10 text-center text-muted-foreground">No members or invitations match your filters.</td></tr></tbody>}
    </table>
    {(page > 1 || hasNext) && <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground" aria-label="Member pages">
      <Button variant="outline" size="sm" disabled={busy || changingPage || page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
      Page {page}
      <Button variant="outline" size="sm" disabled={busy || changingPage || !hasNext} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
    </>}
  </div>;
}
