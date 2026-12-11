"use client";

import { Form } from "@/components/ui/form";

import { IconCopy, IconDownload } from "@tabler/icons-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { MemberDirectory } from "@/components/member-directory";
import { OrganizationUsage } from "@/components/organization-admin-settings";
import { OrganizationDeletion } from "@/components/organization-deletion";
import { SettingsQueryState } from "@/components/settings-query-state";
import { SettingsCard, SettingsRow, SettingsSection } from "@/components/settings-section";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { SelectOptions } from "@/components/ui/select";
import { ActionTooltip } from "@/components/ui/tooltip";
import { apiRequest, errorMessage } from "@/lib/http";
import { organizationPath, reservedOrganizationSlug, slugMaxLength, validSlug } from "@/lib/organization-paths";
import { settingsHref, settingsOrigin } from "@/lib/settings-navigation";
import { workspaceCacheKey, workspaceQueryKey } from "@/lib/project-queries";
import { billingQuery, teamDirectoryKey, teamQuery } from "@/lib/settings-queries";
import type { billingOverview } from "@/server/billing";
import type { readTeam } from "@/server/team";

type Team = Awaited<ReturnType<typeof readTeam>>;
type Billing = Awaited<ReturnType<typeof billingOverview>>;
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const billingLabels = { active: "Subscribed", trial: "In trial", past_due: "Payment overdue", read_only: "Read-only", unconfigured: "Billing not configured" };

function formatDate(value: string | Date) {
  return new Date(value).toLocaleDateString("en-US", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}

export function WorkspaceSettings({ userId, workspaceId, role, section, from }: {
  userId: string; workspaceId: string; role: Team["workspace"]["role"];
  section: "workspace" | "people" | "billing" | "usage"; from?: string;
}) {
  const options = teamQuery(userId, workspaceId, role);
  const team = useQuery({ ...options, enabled: section !== "usage" });
  const billing = useQuery({ ...billingQuery(userId, workspaceId),
    enabled: section === "usage" || (section === "billing" && team.data?.workspace.role === "owner"),
  });
  if (section === "usage") return billing.data && !billing.error
    ? <OrganizationUsage seats={billing.data.seats} paidSeats={billing.data.paidSeats} from={from} />
    : <SettingsQueryState error={billing.error} retry={() => void billing.refetch()} />;
  if (team.error || !team.data) return <SettingsQueryState error={team.error} retry={() => void team.refetch()} />;
  if (section === "billing" && team.data.workspace.role === "owner" && (billing.error || !billing.data)) {
    return <SettingsQueryState error={billing.error} retry={() => void billing.refetch()} />;
  }
  if (section === "billing" && team.data.workspace.role !== "owner") return <p className="text-sm text-muted-foreground">Only the organization owner can manage billing.</p>;
  return <WorkspaceSettingsForm userId={userId} teamOptions={options} team={team.data} billing={billing.data} section={section} from={from} />;
}

function WorkspaceSettingsForm({ userId, teamOptions, team, billing, section, from }: {
  userId: string; teamOptions: ReturnType<typeof teamQuery>; team: Team; billing?: Billing; section: "workspace" | "people" | "billing"; from?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<{ id: string; action: "owner" | "remove" }>();
  const [addingMember, setAddingMember] = useState(false);
  const [draftName, setOrganizationName] = useState<string>();
  const [draftSlug, setOrganizationSlug] = useState<string>();
  const organizationName = draftName ?? team.workspace.name;
  const organizationSlug = draftSlug ?? team.workspace.slug;
  const base = "/api/workspaces/" + team.workspace.id + "/settings";
  const owner = team.workspace.role === "owner";
  const admin = team.workspace.role !== "member";
  const paid = ["active", "past_due"].includes(team.billingState);
  const organizationUrl = organizationPath(team.workspace.slug);
  const canRename = admin && team.canWrite;
  const hasNameChange = organizationName.trim() !== team.workspace.name;
  const slug = organizationSlug.trim().toLowerCase();
  const hasSlugChange = slug !== team.workspace.slug;
  const invalidSlug = hasSlugChange && (!validSlug(slug) || reservedOrganizationSlug(slug));

  async function refresh(membershipChanged = false) {
    if (membershipChanged) {
      void queryClient.invalidateQueries({ queryKey: workspaceCacheKey(team.workspace.id), refetchType: "none" });
    }
    await queryClient.cancelQueries({ queryKey: teamOptions.queryKey, exact: true });
    await Promise.all([
      queryClient.fetchQuery({ ...teamOptions, staleTime: 0 }),
      queryClient.invalidateQueries({ queryKey: teamDirectoryKey(userId, team.workspace.id, team.workspace.role) }),
    ]);
  }

  async function run(task: () => Promise<void>, success?: string) {
    setBusy(true);
    setNotice("");
    setError("");
    try {
      await task();
      if (success) setNotice(success);
    } catch (error) {
      setError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function addMember(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await run(async () => {
      await apiRequest(base + "/members", {
        method: "POST",
        json: { email: String(form.get("email")).trim(), role: form.get("role"), authorizeSeat: form.has("authorizeSeat") },
      });
      setAddingMember(false);
      await refresh(true);
    }, "Member added.");
  }

  return (
    <div className="grid">
      {section === "workspace" && <Form aria-label="Organization details" className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        const name = organizationName.trim();
        if (!canRename || busy || !name || invalidSlug || !(hasNameChange || hasSlugChange)) return;
        return run(async () => {
          const updated = await apiRequest<Team["workspace"]>(base, { method: "PATCH", json: {
            ...(hasNameChange ? { name } : {}),
            ...(hasSlugChange ? { slug } : {}),
          } });
          await queryClient.cancelQueries({ queryKey: teamOptions.queryKey, exact: true });
          void queryClient.invalidateQueries({
            queryKey: [...workspaceQueryKey(userId, updated.id), "project"], refetchType: "none",
          });
          queryClient.setQueryData(teamOptions.queryKey, (current) => current && ({ ...current, workspace: updated }));
          setOrganizationName(undefined);
          setOrganizationSlug(undefined);
          if (hasSlugChange) router.replace(settingsHref("workspace", settingsOrigin(from ?? organizationUrl, updated.slug).href));
        }, hasSlugChange ? "Organization URL updated." : "Organization name updated.");
      }}>
        <SettingsCard>
          <SettingsRow title="Name">
            {canRename ? <Input aria-label="Name" name="name" maxLength={80} value={organizationName} disabled={busy} required
              className="sm:w-60" onChange={(event) => { setOrganizationName(event.target.value); setNotice(""); setError(""); }} />
              : <span className="wrap-anywhere text-sm">{team.workspace.name}</span>}
          </SettingsRow>
          <SettingsRow title="URL">
            <div className="flex min-w-0 items-center gap-1 sm:w-60">
              <div className="relative min-w-0 flex-1">
                <span aria-hidden className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-muted-foreground">/</span>
                <Input aria-label="Organization URL" name="slug" value={organizationSlug} maxLength={slugMaxLength}
                  readOnly={!canRename} disabled={busy} autoCapitalize="none" spellCheck={false} aria-invalid={invalidSlug}
                  aria-describedby={invalidSlug ? "organization-url-error" : undefined} className="pl-5"
                  onChange={(event) => { setOrganizationSlug(event.target.value); setNotice(""); setError(""); }} />
              </div>
              <ActionTooltip label="Copy organization URL" render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Copy organization URL" disabled={hasSlugChange || busy}
                onClick={async () => {
                  setError("");
                  setNotice("");
                  try {
                    await navigator.clipboard.writeText(new URL(organizationUrl, window.location.origin).href);
                    setNotice("Organization URL copied.");
                  } catch {
                    setError("Could not copy the URL. Open the organization to copy it from the address bar.");
                  }
                }}><IconCopy aria-hidden /></Button>} />
            </div>
          </SettingsRow>
        </SettingsCard>
        {invalidSlug && <p id="organization-url-error" role="alert" className="text-sm text-destructive">
          {reservedOrganizationSlug(slug) ? "Choose a different organization URL." : "Use letters and numbers separated by single hyphens."}
        </p>}
        {canRename && (hasNameChange || hasSlugChange) && <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="outline" disabled={busy} onClick={() => {
            setOrganizationName(undefined);
            setOrganizationSlug(undefined);
            setError("");
          }}>Discard</Button>
          <Button type="submit" disabled={busy || invalidSlug || !organizationName.trim()} aria-busy={busy}>Save changes</Button>
        </div>}
      </Form>}
      {section === "workspace" && owner && <div className="mt-10">
        <OrganizationDeletion id={team.workspace.id} name={team.workspace.name} slug={team.workspace.slug} />
      </div>}
      {section === "people" && <div className="grid gap-4">
        <MemberDirectory team={team} busy={busy}
          onAdd={admin && team.canWrite && (!paid || owner) ? () => { setError(""); setAddingMember(true); } : undefined}
          onChangeRole={(id, role) => {
            if (role === "owner") {
              setError("");
              setConfirm({ id, action: "owner" });
              return;
            }
            void run(async () => {
              await apiRequest(base + "/members/" + id, { method: "PATCH", json: { role } });
              await refresh(true);
            }, "Role updated.");
          }}
          onRemove={(id) => { setError(""); setConfirm({ id, action: "remove" }); }}
          onRevoke={(id) => void run(async () => {
            await apiRequest(base + "/invitations/" + id, { method: "DELETE" }); await refresh();
          }, "Invitation revoked.")}
        />
      </div>}
      {section === "billing" && owner && billing && <SettingsSection title="Subscription">
        <Badge variant="secondary">{billingLabels[billing.state]}</Badge>
        <div className="grid gap-1 text-sm">
          <p><strong>{billing.seats}</strong> {billing.seats === 1 ? "accepted seat" : "accepted seats"} · {currency.format(billing.monthlyCents / 100)}/month before tax and adjustments</p>
          {billing.state === "trial" && <p className="text-muted-foreground">Trial ends {formatDate(billing.trialEndsAt)}.</p>}
          {billing.retryEndsAt && <p className="text-muted-foreground">Payment retry window ends {formatDate(billing.retryEndsAt)}.</p>}
          {billing.readUntil && <p className="text-muted-foreground">Read-only space access ends {formatDate(billing.readUntil)}. The organization owner can still export accessible spaces or reactivate the organization.</p>}
          {billing.periodEndsAt && <p className="text-muted-foreground">{billing.cancelAtPeriodEnd ? "Access ends" : "Current period ends"} {formatDate(billing.periodEndsAt)}.</p>}
          {billing.configured && billing.paidSeats > 0 && billing.paidSeats !== billing.seats && <p className="text-muted-foreground">Seat changes are being synced.</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {billing.configured && ["trial", "read_only"].includes(billing.state) && <Button disabled={busy} onClick={() => run(async () => {
            const { url } = await apiRequest<{ url: string }>(base + "/billing/checkout", { method: "POST" });
            location.assign(url);
          })}>Subscribe</Button>}
          {billing.hasCustomer && <Button variant="outline" disabled={busy} onClick={() => run(async () => {
            const { url } = await apiRequest<{ url: string }>(base + "/billing/portal", { method: "POST" });
            location.assign(url);
          })}>Open billing portal</Button>}
          <a href={base + "/export"} className={buttonVariants({ variant: "outline" })}><IconDownload aria-hidden /> Export accessible spaces</a>
        </div>
      </SettingsSection>}
      <Dialog open={addingMember} onOpenChange={(open) => { if (!busy) { setAddingMember(open); setError(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a member to {team.workspace.name}</DialogTitle>
            <DialogDescription>Enter the email address of an existing Sprintler account.</DialogDescription>
          </DialogHeader>
          <Form onSubmit={addMember} className="grid gap-4">
            <label className="grid gap-1.5 text-sm font-medium">Email<Input type="email" name="email" maxLength={254} placeholder="teammate@example.com"
              required onChange={() => setError("")} /></label>
            <div className="grid gap-1.5 text-sm font-medium">
              <label htmlFor="new-member-role">Role</label>
              <SelectOptions id="new-member-role" label="Role" name="role" defaultValue="member" options={[
                { value: "member", label: "Member" },
                ...(owner ? [{ value: "admin", label: "Admin" }] : []),
              ]} />
            </div>
            {paid && <label className="flex items-start gap-2 text-sm text-muted-foreground">
              <input className="mt-1" type="checkbox" name="authorizeSeat" required />
              <span>I authorize one additional $2/month seat when this member is added. The first month is prorated.
                {billing && <> The new monthly subtotal will be {currency.format((billing.monthlyCents + 200) / 100)} before tax and adjustments.</>}
              </span>
            </label>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={busy} onClick={() => { setAddingMember(false); setError(""); }}>Cancel</Button>
              <Button type="submit" disabled={busy} aria-busy={busy}>Add member</Button>
            </div>
          </Form>
        </DialogContent>
      </Dialog>
      {confirm && <Dialog open onOpenChange={(open) => { if (!open && !busy) { setConfirm(undefined); setError(""); } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{confirm.action === "owner" ? "Transfer ownership?" : "Remove member?"}</DialogTitle>
            <DialogDescription>{confirm.action === "owner"
              ? "The new owner will take over billing and organization ownership. You’ll become an admin."
              : "This member will lose access to the organization and its spaces. Their issues will become unassigned."}</DialogDescription>
          </DialogHeader>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <DialogFooter>
            <Button variant="outline" disabled={busy} onClick={() => { setConfirm(undefined); setError(""); }}>Cancel</Button>
            <Button variant="destructive" disabled={busy} aria-busy={busy} onClick={() => run(async () => {
              await apiRequest(base + "/members/" + confirm.id, confirm.action === "owner"
                ? { method: "PATCH", json: { role: "owner" } } : { method: "DELETE" });
              setConfirm(undefined);
              await refresh(true);
            }, "Membership updated.")}>{confirm.action === "owner" ? "Transfer ownership" : "Remove member"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>}
      {error && !addingMember && !confirm && <p role="alert" className="rounded-lg border p-3 text-sm text-destructive">{error}</p>}
      {notice && <p role="status" className="text-sm text-muted-foreground">{notice}</p>}
    </div>
  );
}
