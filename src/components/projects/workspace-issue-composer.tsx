"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { LoadingStatus } from "@/components/ui/spinner";
import { apiRequest, errorMessage } from "@/lib/http";
import { projectCacheKey, projectQueryKey, projectSummaryQuery, workspaceQueryKey } from "@/lib/project-queries";
import { spaceDirectoryKey } from "@/lib/settings-queries";
import { CreateIssueDialog } from "./issue-editor";
import type { ProjectData } from "./types";

export function WorkspaceIssueComposer({ project, userId, workspaceId, workspaceSlug, close }: {
  project: { id: string; name: string };
  userId: string;
  workspaceId: string;
  workspaceSlug: string;
  close: () => void;
}) {
  const client = useQueryClient();
  const projectKey = projectCacheKey(userId, workspaceId, project.id);
  const cached = client.getQueriesData<ProjectData>({ queryKey: projectKey }).find(([key, data]) =>
    data?.canWrite && data.project?.workspaceSlug === workspaceSlug && key.length === projectQueryKey(data).length)?.[1];
  const summary = useQuery(projectSummaryQuery(project.id, cached ? projectQueryKey(cached) : [...projectKey, "composer"]));
  const data = summary.data;

  return <CreateIssueDialog data={data?.canWrite && !data.project.archivedAt ? data : undefined} target={{}} close={close}
    pendingContent={{ spaceName: project.name, body: data ? <p role="alert" className="text-sm text-destructive">This space is read-only.</p>
      : summary.isError ? <div className="flex items-center justify-between gap-3">
        <p role="alert" className="text-sm text-destructive">{errorMessage(summary.error)}</p>
        <Button size="sm" variant="outline" disabled={summary.isFetching} onClick={() => void summary.refetch()}>Retry</Button>
      </div> : <LoadingStatus label="Loading issue composer" className="py-4" /> }}
    mutate={async (path, method, json) => {
      await apiRequest("/api/projects/" + project.id + path, { method, json });
      void client.invalidateQueries({ queryKey: projectKey });
      void client.invalidateQueries({ queryKey: [...workspaceQueryKey(userId, workspaceId), "search"], refetchType: "none" });
      void client.invalidateQueries({ queryKey: spaceDirectoryKey(userId, workspaceId) });
    }} />;
}
