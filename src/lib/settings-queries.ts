import { queryOptions } from "@tanstack/react-query";
import { apiRequest } from "@/lib/http";
import { projectQueryKey, workspaceQueryKey, type ProjectQueryScope } from "@/lib/project-queries";
import type { Preferences } from "@/lib/preferences";
import type { billingOverview } from "@/server/billing";
import type { readCatalog, readSpaceCatalog } from "@/server/issue-catalog";
import type { readProfile } from "@/server/profile";
import type { listSpaceDirectory, readSpacePeople } from "@/server/projects";
import type { listAccountSessions } from "@/server/session";
import type { readTeam } from "@/server/team";

const settingsPath = (id: string) => `/api/workspaces/${id}/settings`;
const settingsKey = (userId: string, id: string) => [...workspaceQueryKey(userId, id), "settings"] as const;

function readSetting<T>(queryKey: readonly (string | boolean)[], path: string) {
  // Let reads finish and populate the cache if the user switches sections.
  return queryOptions({ queryKey, queryFn: () => apiRequest<T>(path, { signal: AbortSignal.timeout(20_000) }) });
}

export const profileQuery = (userId: string) =>
  readSetting<Awaited<ReturnType<typeof readProfile>>>(["account", userId, "profile"], "/api/profile");
export const preferencesQuery = (userId: string) =>
  readSetting<Preferences>(["account", userId, "preferences"], "/api/profile/preferences");
export const sessionsQuery = (userId: string, sessionId: string) =>
  readSetting<Awaited<ReturnType<typeof listAccountSessions>>>(["account", userId, "sessions", sessionId], "/api/profile/sessions");
export const teamCacheKey = (userId: string, id: string) => [...settingsKey(userId, id), "team"] as const;
export const teamQuery = (userId: string, id: string, role: string) =>
  readSetting<Awaited<ReturnType<typeof readTeam>>>([...teamCacheKey(userId, id), role], settingsPath(id) + "?summary=1");
export const teamDirectoryKey = (userId: string, id: string, role: string) => [...teamCacheKey(userId, id), role, "directory"] as const;
export const teamDirectoryQuery = (userId: string, id: string, role: string, params: string) =>
  readSetting<Awaited<ReturnType<typeof readTeam>>>([...teamDirectoryKey(userId, id, role), params], `${settingsPath(id)}?${params}`);
export const billingQuery = (userId: string, id: string) =>
  readSetting<Awaited<ReturnType<typeof billingOverview>>>([...settingsKey(userId, id), "billing"], settingsPath(id) + "/billing");
export const catalogKey = (userId: string, id: string) => [...settingsKey(userId, id), "catalog"] as const;
export const spaceCatalogKey = (scope: ProjectQueryScope) => [...projectQueryKey(scope), "settings-labels"] as const;
export const catalogQuery = (userId: string, id: string, params: string) =>
  readSetting<Awaited<ReturnType<typeof readCatalog>>>([...catalogKey(userId, id), params], settingsPath(id) + "/labels?" + params);
export const spaceCatalogQuery = (scope: ProjectQueryScope, params: string) =>
  readSetting<Awaited<ReturnType<typeof readSpaceCatalog>>>(
    [...spaceCatalogKey(scope), params], `/api/projects/${scope.project.id}/labels?${params}`);
export const spaceDirectoryKey = (userId: string, id: string) => [...settingsKey(userId, id), "spaces"] as const;
export const spaceDirectoryQuery = (userId: string, id: string, params: string) =>
  readSetting<Awaited<ReturnType<typeof listSpaceDirectory>> & { canCreate: boolean }>(
    [...spaceDirectoryKey(userId, id), params], settingsPath(id) + "/spaces?" + params);
export const spacePeopleKey = (scope: ProjectQueryScope) => [...projectQueryKey(scope), "settings-people"] as const;
export const spacePeopleQuery = (scope: ProjectQueryScope, params: string) =>
  readSetting<Awaited<ReturnType<typeof readSpacePeople>>>(
    [...spacePeopleKey(scope), params], `/api/projects/${scope.project.id}/people?${params}`);
export const spaceOverviewQuery = (scope: ProjectQueryScope) =>
  readSetting<{ members: number; statuses: number; labels: number; archived: boolean; canLeave: boolean }>(
    [...projectQueryKey(scope), "settings-overview"], `/api/projects/${scope.project.id}/overview`);
