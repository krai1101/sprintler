import { infiniteQueryOptions, queryOptions } from "@tanstack/react-query";
import type { IssueDetails, IssueRow, ProjectData, Sprint, SprintDetails } from "@/components/projects/types";
import { apiRequest } from "@/lib/http";

export function workspaceCacheKey(workspaceId: string) {
  return ["workspace", workspaceId] as const;
}

export function workspaceQueryKey(userId: string, workspaceId: string) {
  return [...workspaceCacheKey(workspaceId), userId] as const;
}

export type ProjectQueryScope = Pick<ProjectData, "userId" | "project" | "canWrite">;

export function projectCacheKey(userId: string, workspaceId: string, projectId: string) {
  return [...workspaceQueryKey(userId, workspaceId), "project", projectId] as const;
}

export function projectQueryKey({ userId, project, canWrite }: ProjectQueryScope) {
  return [...projectCacheKey(userId, project.workspaceId, project.id), project.role, project.workspaceSlug, canWrite] as const;
}

export function projectQuery(data: ProjectQueryScope) {
  return projectSummaryQuery(data.project.id, projectQueryKey(data));
}

export function projectSummaryQuery(projectId: string, queryKey: readonly unknown[]) {
  return queryOptions({
    queryKey,
    queryFn: () => apiRequest<ProjectData>("/api/projects/" + projectId + "?summary=1", { signal: AbortSignal.timeout(20_000) }),
  });
}

export function issueDetailsKey(data: ProjectData, issueNumber: number) {
  return [...projectQueryKey(data), "issue", issueNumber] as const;
}

export function issueDetailsQuery(data: ProjectData, issueNumber: number) {
  return queryOptions({
    queryKey: issueDetailsKey(data, issueNumber),
    // Let quick close and reopen reuse the same in-flight read.
    queryFn: () => apiRequest<IssueDetails>(`/api/projects/${data.project.id}/issues/${issueNumber}`),
  });
}

export function issueSearchQuery(data: ProjectData, parameters: string) {
  return queryOptions({
    queryKey: [...projectQueryKey(data), "issue-search", parameters] as const,
    // Let a quick view switch reuse the page already in flight.
    queryFn: () => apiRequest<{ issues: IssueRow[]; hasNext: boolean }>(
      `/api/projects/${data.project.id}/issues?${parameters}`, { signal: AbortSignal.timeout(20_000) },
    ),
  });
}

export function planningIssuesQuery(data: ProjectData, parameters: string) {
  return infiniteQueryOptions({
    queryKey: [...projectQueryKey(data), "issue-search", "planning", parameters] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => {
      const params = new URLSearchParams(parameters);
      params.set("page", String(pageParam));
      return apiRequest<{ issues: IssueRow[]; hasNext: boolean; statusTotals?: Record<string, number> }>(`/api/projects/${data.project.id}/issues?${params}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]),
      });
    },
    getNextPageParam: (last, pages) => last.hasNext ? pages.length + 1 : undefined,
  });
}

export function completedSprintsQuery(data: ProjectData) {
  return infiniteQueryOptions({
    queryKey: [...projectQueryKey(data), "completed-sprints"] as const,
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => apiRequest<{ rows: Sprint[]; hasNext: boolean }>(`/api/projects/${data.project.id}/sprints?page=${pageParam}`, { signal }),
    getNextPageParam: (last, _pages, page) => last.hasNext ? page + 1 : undefined,
  });
}

export function sprintResultsQuery(data: ProjectData, sprint: Sprint | undefined, page: number) {
  return queryOptions({
    queryKey: [...projectQueryKey(data), "sprint", sprint?.id, sprint?.phase, page] as const,
    staleTime: sprint?.phase === "completed" ? Infinity : 0,
    queryFn: async (context) => {
      const timeout = AbortSignal.timeout(12_000);
      try {
        const response = await apiRequest<SprintDetails>(`/api/projects/${data.project.id}/sprints/${sprint?.id}?page=${page}`, {
          signal: sprint?.phase === "completed" ? timeout : AbortSignal.any([context.signal, timeout]),
        });
        if (timeout.aborted) throw timeout.reason;
        if (!Array.isArray(response?.results)) throw new Error("Could not read sprint results.");
        return response;
      } catch (error) {
        if (timeout.aborted) throw new Error("Sprint results took too long to load.");
        throw error;
      }
    },
  });
}
