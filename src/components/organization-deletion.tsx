"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { SettingsCard, SettingsRow, SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { defaultAuthDestination } from "@/lib/auth-destination";
import { apiRequest, errorMessage } from "@/lib/http";
import { organizationPath } from "@/lib/organization-paths";
import { settingsHref } from "@/lib/settings-navigation";

export function OrganizationDeletion({ id, name, slug }: { id: string; name: string; slug: string }) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const endpoint = `/api/workspaces/${id}/settings`;

  async function remove(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || confirmation.trim() !== name) return;
    setError("");
    setPending(true);
    try {
      await apiRequest(endpoint, { method: "DELETE", json: { name: confirmation.trim() } });
      window.location.replace(defaultAuthDestination);
    } catch (error) {
      setError(errorMessage(error));
      setPending(false);
    }
  }

  return <SettingsSection title="Danger zone">
    <SettingsCard>
      <SettingsRow title="Delete organization" description="Permanently delete this organization and all its spaces.">
        <Button variant="destructive" size="sm" onClick={() => {
          setConfirmation("");
          setError("");
          setOpen(true);
        }}>Delete organization</Button>
      </SettingsRow>
    </SettingsCard>
    <Dialog open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
      <DialogContent showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>Delete organization?</DialogTitle>
          <DialogDescription>This permanently deletes {name}, its spaces, issues, and comments.</DialogDescription>
        </DialogHeader>
        <Form onSubmit={remove} className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor="delete-organization-name" className="block wrap-anywhere leading-5">Type <strong>{name}</strong> to confirm.</Label>
            <Input id="delete-organization-name" autoComplete="off" spellCheck={false} maxLength={80} value={confirmation}
              onChange={(event) => { setConfirmation(event.target.value); setError(""); }} disabled={pending} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <a href={endpoint + "/export"} className="underline underline-offset-4">Export accessible spaces</a>
            <Link href={settingsHref("billing", organizationPath(slug))} className="underline underline-offset-4">Billing</Link>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" variant="destructive" disabled={pending || confirmation.trim() !== name} aria-busy={pending}>Delete organization</Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  </SettingsSection>;
}
