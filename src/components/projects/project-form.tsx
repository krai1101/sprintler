"use client";

import { Form } from "@/components/ui/form";

import { IconCalendarWeek, IconLayoutKanban, IconPlus } from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SelectOptions } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ActionTooltip } from "@/components/ui/tooltip";
import { apiRequest, errorMessage } from "@/lib/http";
import { spaceKeyPattern, spacePath } from "@/lib/organization-paths";
import { workspaceCacheKey } from "@/lib/project-queries";
import { suggestProjectKey } from "@/lib/project-types";

export function NewProjectButton({ workspaceId, organizationSlug, compact = false, onCreated }: {
  workspaceId: string; organizationSlug: string; compact?: boolean; onCreated?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [key, setKey] = useState<string | null>(null);
  const spaceKey = key ?? suggestProjectKey(name);

  function show() {
    setError("");
    setName("");
    setKey(null);
    setOpen(true);
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { project } = await apiRequest<{ project: { key: string } }>("/api/workspaces/" + workspaceId + "/projects", {
        method: "POST",
        json: { name: data.get("name"), key: data.get("key"), kind: data.get("kind"), description: data.get("description") },
      });
      void queryClient.invalidateQueries({ queryKey: workspaceCacheKey(workspaceId), refetchType: "none" });
      setOpen(false);
      onCreated?.();
      router.push(spacePath(organizationSlug, project.key));
      router.refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {compact
        ? <ActionTooltip label="New space" render={<Button variant="ghost" size="icon-sm" className="bg-clip-content p-1 text-sidebar-foreground/75 hover:text-foreground" aria-label="New space" onClick={show}><IconPlus className="size-3.5" aria-hidden /></Button>} />
        : <Button onClick={show}><IconPlus aria-hidden /> New space</Button>}
      <Dialog open={open} onOpenChange={(value) => !busy && setOpen(value)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create a space</DialogTitle>
            <DialogDescription>Choose Scrum for sprints or Kanban for continuous work.</DialogDescription>
          </DialogHeader>
          <Form className="grid gap-4" onSubmit={create}>
            <div className="grid gap-2"><Label htmlFor="project-name">Name</Label><Input id="project-name" name="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Website" maxLength={80} required /></div>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid content-start gap-2">
                <Label htmlFor="project-key">Space key</Label>
                <Input id="project-key" name="key" value={spaceKey} onChange={(event) => setKey(event.target.value.toUpperCase())}
                  placeholder="WEB" className="uppercase" minLength={2} maxLength={8} pattern={spaceKeyPattern.source} required />
              </div>
              <div className="grid content-start gap-2">
                <Label htmlFor="project-kind">Workflow</Label>
                <SelectOptions id="project-kind" label="Workflow" name="kind" defaultValue="scrum" options={[
                  { value: "scrum", label: "Scrum", icon: <IconCalendarWeek aria-hidden="true" /> },
                  { value: "kanban", label: "Kanban", icon: <IconLayoutKanban aria-hidden="true" /> },
                ]} />
              </div>
            </div>
            <div className="grid gap-2"><Label htmlFor="project-description">Description <span className="text-muted-foreground">(optional)</span></Label><Textarea id="project-description" name="description" maxLength={1000} /></div>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button type="submit" disabled={busy} aria-busy={busy}>Create space</Button>
            </div>
          </Form>
        </DialogContent>
      </Dialog>
    </>
  );
}
