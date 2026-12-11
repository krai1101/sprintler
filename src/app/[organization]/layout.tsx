import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { PageLoading } from "@/components/page-loading";
import { WorkspaceShell } from "@/components/workspace-shell";
import { billingAccess } from "@/server/billing";
import { listProjects } from "@/server/projects";
import { getSession } from "@/server/session";
import { findOrganization, listWorkspaces } from "@/server/workspaces";

type Props = { children: ReactNode; params: Promise<{ organization: string }> };

export default function WorkspaceShellLayout(props: Props) {
  return <Suspense fallback={<PageLoading label="Loading organization" fullPage />}><WorkspaceContent {...props} /></Suspense>;
}

async function WorkspaceContent({ children, params }: Props) {
  const session = await getSession();
  if (!session) return children;
  const { organization } = await params;
  const workspaces = await listWorkspaces(session.user.id);
  const workspace = workspaces.find((item) => item.slug === organization) ?? await findOrganization(session.user.id, organization);
  if (!workspace) notFound();
  const billing = await billingAccess(workspace.id);
  const projects = billing.canReadProjects ? await listProjects(session.user.id, workspace.id) : [];

  return <WorkspaceShell userId={session.user.id} workspace={workspace} workspaces={workspaces} projects={projects} canRead={billing.canReadProjects} canWrite={billing.canWrite} canCreateProject={workspace.role !== "member" && billing.canWrite}>{children}</WorkspaceShell>;
}
