import type { loadProject, readIssue, searchIssues, updateIssue } from "@/server/issues";
import type { listProjects } from "@/server/projects";
import type { readSprint } from "@/server/sprints";

export type ProjectData = Awaited<ReturnType<typeof loadProject>>;
export type ProjectListItem = Awaited<ReturnType<typeof listProjects>>[number];
export type IssueRow = Awaited<ReturnType<typeof searchIssues>>["issues"][number];
export type IssueLinkTarget = Pick<IssueRow, "number" | "title">;
export type IssueDetails = Awaited<ReturnType<typeof readIssue>>;
export type IssuePatchResult = Awaited<ReturnType<typeof updateIssue>>;
export type PatchIssue = (id: string, fields: Record<string, unknown>) => Promise<IssueDetails>;
export type IssuePropertyPatch = Partial<Pick<IssueRow, "statusId" | "priority" | "assigneeId">>;
export type IssuePropertyChange = (id: string, fields: IssuePropertyPatch) => Promise<unknown>;
export type SprintDetails = Awaited<ReturnType<typeof readSprint>>;
export type Sprint = ProjectData["sprints"][number];
export type ProjectMutation = (path: string, method: "POST" | "PATCH" | "DELETE", json?: unknown) => Promise<void>;
