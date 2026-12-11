"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { IconBrandChrome, IconBrandEdge, IconBrandFirefox, IconBrandOpera, IconBrandSafari, IconBrowser } from "@tabler/icons-react";
import { useState, type FormEvent } from "react";
import { SettingsCard, SettingsRow, SettingsSection } from "@/components/settings-section";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { maximumPasswordLength, minimumPasswordLength } from "@/lib/auth-policy";
import { sessionsQuery } from "@/lib/settings-queries";
import type { listAccountSessions } from "@/server/session";

const browserIcons = {
  Chrome: IconBrandChrome,
  Edge: IconBrandEdge,
  Firefox: IconBrandFirefox,
  Opera: IconBrandOpera,
  Safari: IconBrandSafari,
  "Samsung Internet": IconBrowser,
};
const sessionDate = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });

export function SecuritySettings({ userId, sessionId, initialSessions }: {
  userId: string; sessionId: string; initialSessions: Awaited<ReturnType<typeof listAccountSessions>>;
}) {
  const client = useQueryClient();
  const options = sessionsQuery(userId, sessionId);
  const { data: sessions } = useQuery({ ...options, initialData: initialSessions });
  const [dialog, setDialog] = useState<"password" | "sessions" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function start(action: typeof dialog) {
    setError("");
    setNotice("");
    setDialog(action);
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const currentPassword = String(data.get("currentPassword") ?? "");
    const newPassword = String(data.get("newPassword") ?? "");
    if (newPassword !== data.get("confirmPassword")) {
      setError("The new passwords must match.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (result.error) {
        setError(result.error.code === "INVALID_PASSWORD" ? "Your current password is incorrect." : "Could not change your password. Try again.");
        return;
      }
      await client.cancelQueries({ queryKey: options.queryKey, exact: true });
      client.setQueryData(options.queryKey, (previous) => previous?.filter((session) => session.current));
      setDialog(null);
      setNotice("Password changed. Other sessions were signed out.");
    } catch {
      setError("Could not change your password. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function signOutOtherSessions() {
    setBusy(true);
    setError("");
    try {
      const result = await authClient.revokeOtherSessions();
      if (result.error) {
        setError("Could not sign out other sessions. Try again.");
        return;
      }
      await client.cancelQueries({ queryKey: options.queryKey, exact: true });
      client.setQueryData(options.queryKey, (previous) => previous?.filter((session) => session.current));
      setDialog(null);
      setNotice("Other sessions signed out.");
    } catch {
      setError("Could not sign out other sessions. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="grid gap-8 sm:gap-11">
    <SettingsSection title="Sessions" description="Devices signed in to your account.">
      <SettingsCard>
        <ul className="divide-y divide-border/70">
          {sessions.map(({ id, browser, platform, createdAt, current }) => {
            const BrowserIcon = browser ? browserIcons[browser] : IconBrowser;
            const device = browser && platform ? `${browser} on ${platform}` : browser ?? platform ?? "Unknown device";
            return <li key={id} className="flex min-w-0 items-center gap-3 px-4 py-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                <BrowserIcon className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-medium">{device}</p>
                {current
                  ? <p className="flex items-center gap-1.5 text-xs leading-5 text-green-700 dark:text-green-400">
                    <span aria-hidden className="size-1.5 rounded-full bg-current" />Current session
                  </p>
                  : <p className="text-xs leading-5 text-muted-foreground">Signed in <time dateTime={createdAt}>{sessionDate.format(new Date(createdAt))}</time></p>}
              </div>
            </li>;
          })}
        </ul>
      </SettingsCard>
      {sessions.some((session) => !session.current) && <div className="flex justify-end">
        <Button variant="outline" size="sm" onClick={() => start("sessions")}>Sign out other sessions</Button>
      </div>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    </SettingsSection>
    <SettingsSection title="Password">
      <SettingsCard>
        <SettingsRow title="Change your password" description="Changing your password signs out other sessions.">
          <Button variant="outline" size="sm" onClick={() => start("password")}>Change password</Button>
        </SettingsRow>
      </SettingsCard>
    </SettingsSection>
    <Dialog open={dialog === "password"} onOpenChange={(open) => { if (!open && !busy) setDialog(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change password</DialogTitle>
          <DialogDescription>Use at least {minimumPasswordLength} characters for your new password.</DialogDescription>
        </DialogHeader>
        {dialog === "password" && <Form onSubmit={changePassword} className="grid gap-4">
          <label className="grid gap-1.5 text-sm font-medium">Current password
            <Input name="currentPassword" type="password" autoComplete="current-password" maxLength={maximumPasswordLength} required />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">New password
            <Input name="newPassword" type="password" autoComplete="new-password" minLength={minimumPasswordLength} maxLength={maximumPasswordLength} required />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">Confirm new password
            <Input name="confirmPassword" type="password" autoComplete="new-password" maxLength={maximumPasswordLength} required />
          </label>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" disabled={busy} onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" disabled={busy} aria-busy={busy}>Save password</Button>
          </div>
        </Form>}
      </DialogContent>
    </Dialog>
    <Dialog open={dialog === "sessions"} onOpenChange={(open) => { if (!open && !busy) setDialog(null); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign out other sessions?</DialogTitle>
          <DialogDescription>You’ll stay signed in on this browser.</DialogDescription>
        </DialogHeader>
        {error && dialog === "sessions" && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" disabled={busy} onClick={() => setDialog(null)}>Cancel</Button>
          <Button variant="destructive" disabled={busy} aria-busy={busy} onClick={signOutOtherSessions}>Sign out other sessions</Button>
        </div>
      </DialogContent>
    </Dialog>
  </div>;
}
