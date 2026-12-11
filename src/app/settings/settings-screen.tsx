import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { SecuritySettings } from "@/components/account-settings";
import { ProfileSettings } from "@/components/profile-settings";
import { IssueCatalogSettings } from "@/components/issue-catalog-settings";
import { PreferencesSettings } from "@/components/preferences-settings";
import { ProjectSettings } from "@/components/projects/project-settings";
import { SpaceAccessSettings } from "@/components/projects/space-access-settings";
import { SettingsSpaceDirectory } from "@/components/projects/space-directory";
import { SpaceSettingsOverview } from "@/components/projects/space-settings-overview";
import { SettingsLayout } from "@/components/settings-layout";
import { OrganizationPermissions, OrganizationTransfer } from "@/components/organization-admin-settings";
import { PageLoading } from "@/components/page-loading";
import { WorkspaceSettings } from "@/components/workspace-settings";
import { organizationPath, spacePath } from "@/lib/organization-paths";
import { settingsHref, settingsOrigin, settingsSections, type SettingsGroup, type SettingsSectionId } from "@/lib/settings-navigation";
import { ApiError, idSchema } from "@/server/api";
import { billingAccess } from "@/server/billing";
import { emailConfigured } from "@/server/email";
import { readPreferences } from "@/server/preferences";
import { readProfile } from "@/server/profile";
import { profilePicturesConfigured } from "@/server/profile-picture";
import { findSpace, listProjects, readSpacePeople } from "@/server/projects";
import { getSession, listAccountSessions } from "@/server/session";
import { findOrganization, findWorkspace, preferredOrganization } from "@/server/workspaces";

const spaceSections: SettingsSectionId[] = ["spaceOverview", "space", "spaceLabels", "workflow", "access", "transfer"];

type SettingsScreenProps = Pick<PageProps<"/settings">, "searchParams"> & {
  initialSection?: SettingsSectionId;
};

export function SettingsScreen(props: SettingsScreenProps) {
  return <Suspense fallback={<PageLoading label="Loading settings" fullPage />}><SettingsArea {...props} /></Suspense>;
}

async function SettingsArea({ searchParams, initialSection }: SettingsScreenProps) {
  const [session, query] = await Promise.all([getSession(), searchParams]);
  if (!session) redirect("/sign-in");
  const origin = settingsOrigin(query.from);
  const requestedOrganization = origin.organizationSlug
    ? await findOrganization(session.user.id, origin.organizationSlug)
    : origin.workspaceId ? await findWorkspace(session.user.id, origin.workspaceId) : undefined;
  const workspace = requestedOrganization ?? await preferredOrganization(session.user.id);
  const from = requestedOrganization ? settingsOrigin(origin.href, requestedOrganization.slug).href : workspace ? organizationPath(workspace.slug) : undefined;
  if (query.section === "issueFields" || query.section === "issueTypes") redirect(settingsHref("labels", from));
  const [space, spaces] = await Promise.all([
    requestedOrganization && (origin.spaceSegment
      ? findSpace(session.user.id, requestedOrganization.id, { segment: origin.spaceSegment })
      : origin.projectId && idSchema.safeParse(origin.projectId).success
        ? findSpace(session.user.id, requestedOrganization.id, { id: origin.projectId })
        : undefined),
    workspace ? listProjects(session.user.id, workspace.id).catch((error) => {
      if (error instanceof ApiError && (error.status === 402 || error.status === 404)) return [];
      throw error;
    }) : [],
  ]);
  const sections: { name: string; ids: SettingsSectionId[] }[] = [
    { name: "Personal", ids: ["preferences", "profile", "security"] },
  ];
  if (workspace || initialSection === "labels") sections.push({ name: "Issues", ids: ["labels"] });
  const administration: SettingsSectionId[] = ["workspace", "spaces", "people", "permissions"];
  if (workspace?.role === "owner") administration.push("billing", "usage");
  administration.push("organizationTransfer");
  if (workspace) sections.push({ name: "Administration", ids: administration });
  const requested = initialSection ?? (query.section === "appearance" ? "preferences" : query.section);
  const section = [...sections.flatMap(({ ids }) => ids), ...(space ? spaceSections : [])].find((id) => id === requested)
    ?? (requested === "billing" && workspace ? "workspace" : "profile");
  const inSpaceSettings = spaceSections.includes(section);
  const backLink = inSpaceSettings && space ? {
      href: settingsHref(section === "spaceOverview" ? "spaces" : "spaceOverview", from),
      label: section === "spaceOverview" ? "Spaces" : space.name,
      ariaLabel: section === "spaceOverview" ? "Back to spaces" : `Back to ${space.name} settings`,
    } : undefined;
  const groups: SettingsGroup[] = sections.map(({ name, ids }) => ({
    name,
    items: ids.map((id) => ({ label: settingsSections[id], href: settingsHref(id, from), section: id })),
  }));
  const navigationSpaces = space && !spaces.some((item) => item.id === space.id) ? [space, ...spaces] : spaces;
  if (workspace && navigationSpaces.length > 0) groups.push({
    name: "Your spaces",
    items: navigationSpaces.map((item) => ({
      label: item.name,
      href: settingsHref("spaceOverview", item.id === space?.id ? from : spacePath(workspace.slug, item.key)),
      current: item.id === space?.id && inSpaceSettings,
    })),
  });

  return (
    <SettingsLayout backTo={from ?? origin.href} groups={groups} section={section}
      title={section === "spaceOverview" ? undefined : settingsSections[section]}
      backLink={backLink}
      wide={section === "spaces" || section === "people"}>
      <Suspense key={JSON.stringify([section, workspace?.id, space?.id])}
        fallback={<PageLoading label="Loading settings" />}>
        <SettingsContent section={section} account={session.user} sessionId={session.session.id} workspace={workspace} space={space}
          from={from} />
      </Suspense>
    </SettingsLayout>
  );
}

async function SettingsContent({ section, account, sessionId, workspace, space, from }: {
  section: SettingsSectionId; account: { id: string; name: string; email: string }; sessionId: string;
  workspace?: Awaited<ReturnType<typeof findOrganization>>;
  space?: Awaited<ReturnType<typeof findSpace>>;
  from?: string;
}) {
  if (section === "profile") return <ProfileSettings userId={account.id} initial={await readProfile(account.id)} organization={workspace} picturesEnabled={profilePicturesConfigured()} emailChangeEnabled={emailConfigured()} />;
  if (section === "security") return <SecuritySettings userId={account.id} sessionId={sessionId} initialSessions={await listAccountSessions(account.id, sessionId)} />;
  if (section === "preferences") return <PreferencesSettings userId={account.id} initial={await readPreferences()} />;
  if (section === "labels") {
    if (!workspace) return <p className="text-sm text-muted-foreground">Create or join an organization to manage labels.</p>;
    return <IssueCatalogSettings userId={account.id} workspaceId={workspace.id} workspaceName={workspace.name} />;
  }
  if (!workspace) notFound();
  const userId = account.id;
  const { id: workspaceId, slug } = workspace;
  function routeError(error: unknown): never {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError && error.status === 402) redirect(settingsHref("billing", organizationPath(slug)));
    throw error;
  }

  if (section === "workspace" || section === "people" || section === "billing" || section === "usage") {
    return <WorkspaceSettings userId={userId} workspaceId={workspaceId} role={workspace.role} section={section} from={from} />;
  }
  if (section === "permissions") {
    return <OrganizationPermissions role={workspace.role} from={from} spaceName={space?.name} />;
  }
  if (section === "organizationTransfer") {
    return <OrganizationTransfer userId={userId} workspaceId={workspaceId} slug={slug} owner={workspace.role === "owner"} />;
  }
  if (section === "spaces") return <SettingsSpaceDirectory userId={userId} workspaceId={workspaceId} organizationSlug={slug} />;
  if (!space) notFound();
  const billing = await billingAccess(workspaceId).catch(routeError);
  if (!billing.canReadProjects) routeError(new ApiError(402, "Space access is paused."));
  const scope = { userId, project: space, canWrite: billing.canWrite };
  if (section === "spaceLabels") {
    return <IssueCatalogSettings userId={userId} workspaceId={workspaceId} workspaceName={workspace.name} space={scope} />;
  }
  if (section === "spaceOverview") {
    const spaceHref = spacePath(slug, space.key);
    return <SpaceSettingsOverview scope={scope} from={from ?? spaceHref} spaceHref={spaceHref} />;
  }
  if (section === "access") {
    const people = await readSpacePeople(userId, space.id).catch(routeError);
    return <SpaceAccessSettings initial={people} scope={scope} />;
  }
  return <ProjectSettings scope={scope} section={section} />;
}
