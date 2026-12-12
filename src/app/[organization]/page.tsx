import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { SpaceDirectory } from "@/components/projects/space-directory";
import { PageLoading } from "@/components/page-loading";
import { organizationPath, spacePath, parseSpacePath } from "@/lib/organization-paths";
import { billingAccess } from "@/server/billing";
import { listSpaceDirectory } from "@/server/projects";
import { getSession } from "@/server/session";
import { findOrganization } from "@/server/workspaces";

type Props = PageProps<"/[organization]">;
const directoryClass = "mx-auto grid w-full max-w-[92rem] gap-5 px-4 py-6 sm:px-7 sm:py-10 lg:px-10 lg:py-12";

export default function WorkspacePage(props: Props) {
  return <Suspense fallback={<div className={directoryClass}>
    <h1 className="text-2xl font-semibold tracking-tight">Spaces</h1>
    <PageLoading label="Loading spaces" />
  </div>}><WorkspaceOverview {...props} /></Suspense>;
}

async function WorkspaceOverview({ params, searchParams }: Props) {
  const { organization } = await params;
  const path = organizationPath(organization);
  if (!parseSpacePath(path)) notFound();
  const session = await getSession();
  if (!session) redirect("/sign-in?next=" + encodeURIComponent(path));
  const workspace = await findOrganization(session.user.id, organization);
  if (!workspace) notFound();
  const query = await searchParams;
  if (workspace.slug !== organization) {
    const options = new URLSearchParams();
    if (query.open === "1") options.set("open", "1");
    if (query.archived === "1") options.set("archived", "1");
    if (query.status === "all") options.set("status", "all");
    redirect(organizationPath(workspace.slug) + (options.size ? "?" + options : ""));
  }
  const billing = await billingAccess(workspace.id);
  const initialFilter = query.archived === "1" ? "archived" : query.status === "all" ? "all" : "active";
  const directory = billing.canReadProjects ? await listSpaceDirectory(session.user.id, workspace.id, { status: initialFilter, order: "asc", page: 1 }) : undefined;
  if (query.open === "1" && initialFilter === "active" && directory?.spaces.length === 1) redirect(spacePath(workspace.slug, directory.spaces[0].key));
  const canCreate = workspace.role !== "member" && billing.canWrite;

  return (
    <div className={directoryClass}>
      <h1 className="text-2xl font-semibold tracking-tight">Spaces</h1>
      {!billing.canWrite && <p className="rounded-md border px-4 py-3 text-sm text-muted-foreground">
        {billing.canReadProjects ? "This organization is read-only." : "Space access is paused."} The organization owner can manage billing in Settings.
      </p>}
      {directory && <SpaceDirectory key={initialFilter} initialData={{ ...directory, canCreate }} userId={session.user.id} workspaceId={workspace.id}
        organizationSlug={workspace.slug} initialFilter={initialFilter} />}
    </div>
  );
}
