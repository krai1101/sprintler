"use client";

import { useQuery } from "@tanstack/react-query";
import { IconArrowsExchange, IconChevronRight, IconColumns3, IconSettings, IconTag, IconUsers } from "@tabler/icons-react";
import Link from "next/link";
import { SettingsCard, SettingsSection } from "@/components/settings-section";
import { SettingsQueryState } from "@/components/settings-query-state";
import { buttonVariants } from "@/components/ui/button";
import type { ProjectQueryScope } from "@/lib/project-queries";
import { spaceOverviewQuery } from "@/lib/settings-queries";
import { settingsHref, settingsSections } from "@/lib/settings-navigation";
import { SpaceDangerZone } from "./space-danger-zone";

export function SpaceSettingsOverview({ from, spaceHref, scope }: {
  from: string;
  spaceHref: string;
  scope: ProjectQueryScope;
}) {
  const { data, error, refetch } = useQuery(spaceOverviewQuery(scope));
  const archived = data?.archived ?? Boolean(scope.project.archivedAt);
  const labels = data?.labels;
  return <div className="grid gap-7">
    <header className="grid gap-1">
      <h1 className="text-2xl font-semibold tracking-tight">{scope.project.name}</h1>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="text-sm text-muted-foreground">{archived ? "This space is archived." : "Available to members of this space."}</p>
        {!archived && <Link href={spaceHref} className={buttonVariants({ variant: "outline", size: "sm" })}>Open space</Link>}
      </div>
    </header>
    <SettingsCard>
      <SettingsLink section="space" from={from} icon={IconSettings} description="Name and description" />
      <SettingsLink section="access" from={from} icon={IconUsers} description="Space members and their roles"
        detail={data ? `${data.members} ${data.members === 1 ? "member" : "members"}` : undefined} />
    </SettingsCard>
    <SettingsSection title="Issues">
      <SettingsCard>
        <SettingsLink section="spaceLabels" from={from} icon={IconTag} description="Manage labels for issues in this space"
          detail={labels === undefined ? undefined : labels ? `${labels} ${labels === 1 ? "label" : "labels"}` : "None"} />
        <SettingsLink section="workflow" from={from} icon={IconColumns3} description="Board columns and issue statuses"
          detail={data ? `${data.statuses} ${data.statuses === 1 ? "status" : "statuses"}` : undefined} />
        <SettingsLink section="transfer" from={from} icon={IconArrowsExchange} description="Import or export issues as CSV" />
      </SettingsCard>
    </SettingsSection>
    <SpaceDangerZone scope={scope} archived={archived} canLeave={scope.project.role === "member" || data?.canLeave} />
    {error && <SettingsQueryState error={error} retry={() => void refetch()} />}
  </div>;
}

function SettingsLink({ section, from, icon: Icon, description, detail }: {
  section: "space" | "access" | "spaceLabels" | "workflow" | "transfer";
  from: string;
  icon: typeof IconSettings;
  description: string;
  detail?: string;
}) {
  return <Link href={settingsHref(section, from)}
    className="flex min-w-0 items-center gap-3 p-3 first:rounded-t-lg last:rounded-b-lg hover:bg-accent/55 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-4">
    <span className="grid size-8 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground"><Icon aria-hidden className="size-4" /></span>
    <span className="grid min-w-0 flex-1 gap-0.5">
      <span className="text-sm font-medium">{settingsSections[section]}</span>
      <span className="text-xs text-muted-foreground">{description}</span>
    </span>
    {detail && <span className="min-w-0 shrink-0 text-xs text-muted-foreground">{detail}</span>}
    <IconChevronRight aria-hidden className="size-4 shrink-0 text-muted-foreground" />
  </Link>;
}
