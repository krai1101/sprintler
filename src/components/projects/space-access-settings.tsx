"use client";

import { Form } from "@/components/ui/form";

import { IconPlus } from "@tabler/icons-react";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { apiRequest, errorMessage } from "@/lib/http";
import { projectQueryKey, type ProjectQueryScope } from "@/lib/project-queries";
import { SettingsQueryState } from "@/components/settings-query-state";
import { spaceDirectoryKey, spacePeopleKey, spacePeopleQuery, teamCacheKey } from "@/lib/settings-queries";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import type { readSpacePeople } from "@/server/projects";

type People = Awaited<ReturnType<typeof readSpacePeople>>;
type Role = People["members"][number]["role"];

export function SpaceAccessSettings({ initial, scope }: {
  initial: People; scope: ProjectQueryScope;
}) {
  const queryClient = useQueryClient();
  const { userId, canWrite, project: { id: spaceId, workspaceId, role } } = scope;
  const canManage = role === "admin" && canWrite;
  const [input, setInput] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebouncedValue(input.trim(), 200);
  const params = new URLSearchParams({ query, page: String(page) }).toString();
  const options = spacePeopleQuery(scope, params);
  const { data: people, error: loadError, refetch, isPlaceholderData } = useQuery({ ...options, enabled: query === input.trim(),
    initialData: !query && page === 1 ? initial : undefined, placeholderData: keepPreviousData });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [adding, setAdding] = useState(false);
  const endpoint = `/api/projects/${spaceId}/people?${params}`;
  const changingPage = query !== input.trim() || isPlaceholderData;

  async function updatePeople(method: "POST" | "PATCH", json: { email: string } | { userId: string; role: Role | null }) {
    setBusy(true);
    setError("");
    try {
      const next = await apiRequest<People>(endpoint, { method, json });
      await queryClient.cancelQueries({ queryKey: spacePeopleKey(scope) });
      for (const key of [spaceDirectoryKey(userId, workspaceId), teamCacheKey(userId, workspaceId)]) {
        void queryClient.invalidateQueries({ queryKey: key, refetchType: "none" });
      }
      void queryClient.invalidateQueries({
        queryKey: projectQueryKey(scope),
        refetchType: "none",
      });
      queryClient.setQueryData(options.queryKey, next);
      if (!next.members.length && page > 1) setPage(page - 1);
      if (method === "POST") setAdding(false);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    if (typeof email === "string") void updatePeople("POST", { email });
  }

  return <SettingsSection title="Space members" description="People listed here can open this space and work on its issues. Add someone after they join the organization.">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Input value={input} maxLength={100} disabled={busy} onChange={(event) => { setInput(event.currentTarget.value); setPage(1); }}
        aria-label="Search space members" placeholder="Search members…" className="max-w-xs" />
      {canManage && !scope.project.archivedAt && <Button variant="outline" size="sm" disabled={busy || changingPage}
        onClick={() => { setError(""); setAdding(true); }}><IconPlus aria-hidden /> Add member</Button>}
    </div>
    <Dialog open={adding} onOpenChange={(open) => { if (!busy) setAdding(open); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add a space member</DialogTitle>
          <DialogDescription>Enter the email address an organization member uses for Sprintler.</DialogDescription>
        </DialogHeader>
        <Form className="grid gap-4" onSubmit={add}>
          <label className="grid gap-1.5 text-sm font-medium">
            Email <Input type="email" name="email" autoComplete="off" maxLength={254} placeholder="teammate@example.com"
              required onChange={() => setError("")} />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" disabled={busy} aria-busy={busy}>Add to space</Button>
          </div>
        </Form>
      </DialogContent>
    </Dialog>
    {error && !adding && <p role="alert" className="text-sm text-destructive">{error}</p>}
    {loadError || !people ? <SettingsQueryState error={loadError} retry={() => void refetch()} /> : <>
    {people.members.length === 0 ? <p className="text-sm text-muted-foreground">No matching members.</p> : <ul className="divide-y rounded-md border" aria-busy={changingPage}>
      {people.members.map((person) => <li key={person.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
        <span className="min-w-36 flex-1 font-medium">{person.name}{person.id === userId && <span className="ml-1.5 text-xs font-normal text-muted-foreground">(you)</span>}</span>
        {canManage && person.id !== userId ? <>
          <Select value={person.role} items={[{ value: "member", label: "Member" }, { value: "admin", label: "Admin" }]} disabled={busy || changingPage}
            onValueChange={(role) => { if (role) void updatePeople("PATCH", { userId: person.id, role }); }}>
            <SelectTrigger aria-label={"Role for " + person.name}><SelectValue /></SelectTrigger>
            <SelectContent alignItemWithTrigger={false}><SelectItem value="member">Member</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
          </Select>
          <Button type="button" variant="ghost" size="sm" aria-label={"Remove " + person.name + " from space"} disabled={busy || changingPage} onClick={() => void updatePeople("PATCH", { userId: person.id, role: null })}>Remove</Button>
        </> : <span className="capitalize text-muted-foreground">{person.role}</span>}
      </li>)}
    </ul>}
    {(page > 1 || people.hasNext) && <div className="flex items-center justify-end gap-2 text-sm text-muted-foreground" aria-label="Member pages">
      <Button variant="outline" size="sm" disabled={busy || changingPage || page === 1} onClick={() => setPage(page - 1)}>Previous</Button>
      Page {page}
      <Button variant="outline" size="sm" disabled={busy || changingPage || !people.hasNext} onClick={() => setPage(page + 1)}>Next</Button>
    </div>}
    </>}
  </SettingsSection>;
}
