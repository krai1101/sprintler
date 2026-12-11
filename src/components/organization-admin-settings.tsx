import { IconDownload } from "@tabler/icons-react";
import Link from "next/link";
import { SpaceDirectory } from "@/components/projects/space-directory";
import { SettingsCard, SettingsRow, SettingsSection } from "@/components/settings-section";
import { buttonVariants } from "@/components/ui/button";
import { settingsHref } from "@/lib/settings-navigation";
import { maxCsvImportIssues } from "@/lib/project-types";

export function OrganizationPermissions({ role, from, spaceName }: {
  role: "owner" | "admin" | "member"; from?: string; spaceName?: string;
}) {
  return <div className="grid gap-6">
    <SettingsSection title="Organization roles">
      <p className="text-sm text-muted-foreground">Your role in this organization is <strong className="capitalize text-foreground">{role}</strong>.</p>
      <SettingsCard>
        <SettingsRow title="Owner" description="Manages billing, member roles, ownership, and organization exports." />
        <SettingsRow title="Admin" description="Manages labels, creates spaces, and can manage members within the organization’s billing rules." />
        <SettingsRow title="Member" description="Works in spaces they’ve been granted access to." />
      </SettingsCard>
      <Link href={settingsHref("people", from)} className={buttonVariants({ variant: "outline", className: "w-fit" })}>View members</Link>
    </SettingsSection>
    <SettingsSection title="Space access" description="Each space has its own members and admins. Space admins manage access and workflow for that space.">
      <Link href={settingsHref(spaceName ? "access" : "spaces", from)} className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        {spaceName ? `View access for ${spaceName}` : "Browse spaces"}
      </Link>
    </SettingsSection>
  </div>;
}

export function OrganizationUsage({ seats, paidSeats, from }: { seats: number; paidSeats: number; from?: string }) {
  return <div className="grid gap-6">
    <SettingsSection title="Seats" description="A seat is counted when someone joins the organization.">
      <SettingsCard>
        <SettingsRow title="Accepted seats"><strong className="text-sm tabular-nums">{seats}</strong></SettingsRow>
        {paidSeats > 0 && <SettingsRow title="Seats on subscription"><strong className="text-sm tabular-nums">{paidSeats}</strong></SettingsRow>}
      </SettingsCard>
      <Link href={settingsHref("billing", from)} className={buttonVariants({ variant: "outline", className: "w-fit" })}>View billing</Link>
    </SettingsSection>
    <SettingsSection title="Import limits">
      <SettingsCard>
        <SettingsRow title="Issues per CSV import"><span className="text-sm tabular-nums">{maxCsvImportIssues}</span></SettingsRow>
      </SettingsCard>
    </SettingsSection>
  </div>;
}

export function OrganizationTransfer({ userId, workspaceId, slug, owner }: {
  userId: string; workspaceId: string; slug: string; owner: boolean;
}) {
  return <div className="grid gap-6">
    {owner && <SettingsSection title="Organization export" description="Download a JSON export of the spaces you can access, including issues, comments, and field definitions.">
      <a href={`/api/workspaces/${workspaceId}/settings/export`} className={buttonVariants({ variant: "outline", className: "w-fit" })}>
        <IconDownload aria-hidden /> Export accessible spaces
      </a>
    </SettingsSection>}
    <SettingsSection title="Space CSV" description="Choose a space to preview a CSV import or export its issues.">
      <SpaceDirectory userId={userId} workspaceId={workspaceId} organizationSlug={slug} transfer />
    </SettingsSection>
  </div>;
}
