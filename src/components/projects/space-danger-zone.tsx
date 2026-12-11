"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { SettingsCard, SettingsRow, SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { apiRequest, errorMessage } from "@/lib/http";
import { organizationPath } from "@/lib/organization-paths";
import { workspaceQueryKey, type ProjectQueryScope } from "@/lib/project-queries";
import { spaceOverviewQuery } from "@/lib/settings-queries";

type SpaceAction = "leave" | "archive" | "delete";

export function SpaceDangerZone({ scope, archived, canLeave }: {
  scope: ProjectQueryScope;
  archived: boolean;
  canLeave?: boolean;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [action, setAction] = useState<SpaceAction>();
  const [confirmation, setConfirmation] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const { project, userId } = scope;
  const canManage = project.role === "admin" && scope.canWrite;
  const deleting = action === "delete";
  const actions = {
    leave: { label: "Leave space", description: "Remove your access to this space. You’ll stay in the organization." },
    archive: { label: archived ? "Restore space" : "Archive space", description: archived
      ? "Restore access to create and update issues."
      : "Make the space read-only and keep its issues and sprint history." },
    delete: { label: "Delete space", description: "Permanently delete this space, its issues, comments, and sprint history." },
  };

  function select(next?: SpaceAction) {
    setAction(next);
    setConfirmation("");
    setError("");
  }

  async function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!action || pending || (deleting && confirmation.trim() !== project.name)) return;
    const endpoint = "/api/projects/" + project.id;
    const workspaceKey = workspaceQueryKey(userId, project.workspaceId);
    setPending(true);
    setError("");
    try {
      if (action === "archive") {
        const overviewKey = spaceOverviewQuery(scope).queryKey;
        const result = await apiRequest<{ project: { archivedAt: string | null } }>(
          endpoint, { method: "PATCH", json: { archived: !archived } },
        );
        await queryClient.cancelQueries({ queryKey: overviewKey });
        void queryClient.invalidateQueries({ queryKey: workspaceKey, refetchType: "none" });
        queryClient.setQueryData(overviewKey, (current) => current && { ...current, archived: Boolean(result.project.archivedAt) });
        void queryClient.invalidateQueries({ queryKey: overviewKey, exact: true });
        select();
      } else {
        await apiRequest(endpoint + (action === "leave" ? "/people/me" : ""), {
          method: "DELETE", json: deleting ? { name: confirmation.trim() } : undefined,
        });
        queryClient.removeQueries({ queryKey: [...workspaceKey, "project", project.id] });
        void queryClient.invalidateQueries({ queryKey: workspaceKey, refetchType: "none" });
        router.replace(organizationPath(project.workspaceSlug));
      }
      router.refresh();
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return <SettingsSection title="Danger zone">
    <SettingsCard>
      <SettingsRow title={actions.leave.label} description={canLeave === false
        ? "Make someone else a space admin before leaving." : actions.leave.description}>
        <Button variant="outline" size="sm" disabled={pending || !canLeave} onClick={() => select("leave")}>
          {actions.leave.label}
        </Button>
      </SettingsRow>
      {canManage && <>
        <SettingsRow title={actions.archive.label} description={actions.archive.description}>
          <Button variant="outline" size="sm" disabled={pending} onClick={() => select("archive")}>
            {actions.archive.label}
          </Button>
        </SettingsRow>
        <SettingsRow title={actions.delete.label} description={actions.delete.description}>
          <Button variant="destructive" size="sm" disabled={pending} onClick={() => select("delete")}>
            {actions.delete.label}
          </Button>
        </SettingsRow>
      </>}
    </SettingsCard>
    <Dialog open={Boolean(action)} onOpenChange={(open) => { if (!open && !pending) select(); }}>
      {action && <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{actions[action].label}?</DialogTitle>
          <DialogDescription>{actions[action].description}</DialogDescription>
        </DialogHeader>
        <Form onSubmit={confirm} className="grid gap-4">
          {deleting && <label className="grid gap-2">
            <span className="wrap-anywhere">Type <strong>{project.name}</strong> to confirm.</span>
            <Input autoComplete="off" spellCheck={false} maxLength={80} value={confirmation}
              onChange={(event) => { setConfirmation(event.target.value); setError(""); }} disabled={pending} />
          </label>}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => select()}>Cancel</Button>
            <Button type="submit" size="sm" variant={deleting ? "destructive" : "default"}
              disabled={pending || (deleting && confirmation.trim() !== project.name)} aria-busy={pending}>
              {actions[action].label}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>}
    </Dialog>
  </SettingsSection>;
}
