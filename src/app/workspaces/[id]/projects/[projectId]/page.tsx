import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { PageLoading } from "@/components/page-loading";
import { spacePath } from "@/lib/organization-paths";
import { settingsOrigin } from "@/lib/settings-navigation";
import { idSchema } from "@/server/api";
import { findSpace } from "@/server/projects";
import { getSession } from "@/server/session";

type Props = PageProps<"/workspaces/[id]/projects/[projectId]">;

export default function LegacySpace(props: Props) {
  return <Suspense fallback={<PageLoading label="Loading space" fullPage />}><SpaceRedirect {...props} /></Suspense>;
}

async function SpaceRedirect({ params, searchParams }: Props): Promise<never> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  const { id, projectId } = await params;
  if (!idSchema.safeParse(id).success || !idSchema.safeParse(projectId).success) notFound();
  const space = await findSpace(session.user.id, id, { id: projectId });
  if (!space) notFound();
  const query = await searchParams;
  const path = spacePath(space.workspaceSlug, space.key);
  const safe = new URLSearchParams();
  for (const key of ["view", "issue", "create"]) {
    if (typeof query[key] === "string") safe.set(key, query[key]);
  }
  const destination = settingsOrigin(path + "?" + safe.toString()).href;
  if (query.view === "settings" && !query.issue) redirect(path + "?view=settings");
  if (query.create === "issue") redirect(destination + (destination.includes("?") ? "&" : "?") + "create=issue");
  redirect(destination);
}
