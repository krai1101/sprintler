import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { ProjectScreen } from "@/components/projects/project-screen";
import { ProjectQueryBoundary, projectSnapshotTime } from "@/components/projects/project-query-boundary";
import { issuePath, organizationPath, parseIssuePath } from "@/lib/organization-paths";
import { isIssueListScope } from "@/lib/project-types";
import { settingsHref } from "@/lib/settings-navigation";
import { ApiError } from "@/server/api";
import { loadProject, readIssue } from "@/server/issues";
import { readPreferences } from "@/server/preferences";
import { findSpace } from "@/server/projects";
import { getSession } from "@/server/session";
import { findOrganization } from "@/server/workspaces";

type Props = PageProps<"/[organization]/issue/[key]/[[...slug]]">;

export default function IssuePage(props: Props) {
  return <Suspense fallback={<PageLoading label="Loading issue" />}><IssueContent {...props} /></Suspense>;
}

async function IssueContent({ params, searchParams }: Props) {
  const { organization, key, slug } = await params;
  if (slug && slug.length > 1) notFound();
  const path = `/${organization}/issue/${key}${slug?.[0] ? "/" + slug[0] : ""}`;
  const match = parseIssuePath(path);
  if (!match) notFound();
  const { from, view, create, scope } = await searchParams;
  const origin = from ?? view;
  const query = new URLSearchParams();
  if (origin === "board" || origin === "backlog") query.set("from", origin);
  if (isIssueListScope(scope) && origin !== "board" && origin !== "backlog") query.set("scope", scope);
  if (create === "issue") query.set("create", create);
  const suffix = query.size ? "?" + query : "";
  const session = await getSession();
  if (!session) redirect("/sign-in?next=" + encodeURIComponent(path + suffix));
  const workspace = await findOrganization(session.user.id, organization);
  if (!workspace) notFound();
  const organizationSlug = workspace.slug;
  const space = await findSpace(session.user.id, workspace.id, { segment: match.space });
  if (!space) notFound();

  function handleError(error: unknown): never {
    if (error instanceof ApiError && error.status === 404) notFound();
    if (error instanceof ApiError && error.status === 402) redirect(settingsHref("billing", organizationPath(organizationSlug)));
    throw error;
  }

  const updatedAt = projectSnapshotTime();
  const [record, data, { spaceView }] = await Promise.all([
    readIssue(session.user.id, space.id, match.number).catch(handleError),
    loadProject(session.user.id, space.id).catch(handleError),
    readPreferences(),
  ]);
  const canonical = issuePath(organizationSlug, space.key, record.number, record.title);
  if (canonical !== path || view !== undefined) redirect(canonical + suffix);
  return <ProjectQueryBoundary data={data} issue={record} updatedAt={updatedAt}>
    <ProjectScreen key={space.id} initial={data} preferredView={spaceView} viewerName={session.user.name} />
  </ProjectQueryBoundary>;
}
