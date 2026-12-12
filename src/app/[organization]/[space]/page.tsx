import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { ProjectScreen } from "@/components/projects/project-screen";
import { ProjectQueryBoundary, projectSnapshotTime } from "@/components/projects/project-query-boundary";
import { PageLoading } from "@/components/page-loading";
import { issuePath, organizationPath, parseSpacePath, spacePath } from "@/lib/organization-paths";
import { isIssueListScope } from "@/lib/project-types";
import { settingsHref } from "@/lib/settings-navigation";
import { ApiError, idSchema } from "@/server/api";
import { loadProject, readIssue } from "@/server/issues";
import { readPreferences } from "@/server/preferences";
import { findSpace } from "@/server/projects";
import { findOrganization } from "@/server/workspaces";
import { getSession } from "@/server/session";

type Props = PageProps<"/[organization]/[space]">;

export default function ProjectPage(props: Props) {
  return <Suspense fallback={<PageLoading label="Loading space" />}><ProjectContent {...props} /></Suspense>;
}

async function ProjectContent({ params, searchParams }: Props) {
  const { organization, space } = await params;
  const path = spacePath(organization, space);
  if (!parseSpacePath(path)) notFound();
  const { issue, view, create, scope } = await searchParams;
  const issueId = idSchema.safeParse(issue);
  const query = new URLSearchParams();
  if (typeof view === "string" && ["board", "backlog", "issues", "settings"].includes(view)) query.set("view", view);
  if (view === "issues" && isIssueListScope(scope)) query.set("scope", scope);
  if (issueId.success) query.set("issue", issueId.data);
  if (create === "issue") query.set("create", create);
  const suffix = query.size ? "?" + query : "";
  const session = await getSession();
  if (!session) redirect("/sign-in?next=" + encodeURIComponent(path + suffix));
  const workspace = await findOrganization(session.user.id, organization);
  if (!workspace) notFound();
  const access = await findSpace(session.user.id, workspace.id, { segment: space });
  if (!access) notFound();
  if (workspace.slug !== organization || access.key !== space) redirect(spacePath(workspace.slug, access.key) + suffix);
  const projectId = access.id;
  if (view === "settings" && !issue) redirect(settingsHref("space", path));
  if (issueId.success) {
    const record = await readIssue(session.user.id, projectId, issueId.data).catch(handleError);
    query.delete("issue");
    query.delete("view");
    if (view === "board" || view === "backlog") query.set("from", view);
    redirect(issuePath(organization, access.key, record.number, record.title) + (query.size ? "?" + query : ""));
  }

  function handleError(error: unknown): never {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError && error.status === 402) redirect(settingsHref("billing", organizationPath(organization)));
    throw error;
  }
  const updatedAt = projectSnapshotTime();
  const [data, { spaceView }] = await Promise.all([loadProject(session.user.id, projectId).catch(handleError), readPreferences()]);
  return <ProjectQueryBoundary data={data} updatedAt={updatedAt}>
    <ProjectScreen key={projectId} initial={data} preferredView={spaceView} viewerName={session.user.name} />
  </ProjectQueryBoundary>;
}
