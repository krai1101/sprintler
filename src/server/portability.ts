import "server-only";

import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { and, asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { isActiveIssueType } from "@/lib/issue-catalog";
import { issueKey, maxCsvImportIssues } from "@/lib/project-types";
import { plainRichText } from "@/lib/rich-text";
import { ApiError } from "./api";
import { getDatabase } from "./db";
import { comment, issue, issueEvent, project, sprint, sprintResult, status } from "./db/schema";
import { listLegacyTemplates, listOrganizationIssueTypes, listProjectIssueTypes, listSpaceIssueTypes } from "./issue-catalog";
import { listIssueFieldLayouts, listLegacySpaceFieldLayouts } from "./issue-fields";
import { createIssues, newIssue } from "./issues";
import { listStatuses, projectAccess, spaceVisibility, workspaceAccess } from "./projects";

export const csvInput = z.object({ csv: z.string().min(1), preview: z.boolean() }).strict();

export async function processImport(userId: string, projectId: string, { csv, preview }: z.infer<typeof csvInput>) {
  const access = await projectAccess(userId, projectId);
  const [columns, definitions] = await Promise.all([
    listStatuses(projectId), listProjectIssueTypes(access.workspaceId, projectId),
  ]);
  const available = definitions.filter(isActiveIssueType);
  let source: Record<string, string>[];
  try {
    source = parse(csv, {
      bom: true, skip_empty_lines: true, max_record_size: 384_000,
      columns: (headers: string[]) => {
        const normalized = headers.map((header) => header.trim().toLowerCase());
        if (!normalized.includes("title")) throw new Error("Missing title header");
        if (new Set(normalized).size !== normalized.length) throw new Error("Duplicate header");
        return normalized;
      },
    });
  } catch {
    throw new ApiError(400, "Use a valid CSV with a title column and equal numbers of fields on each row.");
  }
  if (source.length === 0 || source.length > maxCsvImportIssues) throw new ApiError(400, `Import between 1 and ${maxCsvImportIssues} issues at a time.`);

  const valid: z.infer<typeof newIssue>[] = [];
  const errors: { row: number; message: string }[] = [];
  const rows = source.map((row, index) => {
    const number = index + 2;
    const column = row.status?.trim();
    const statusId = column ? columns.find((item) => item.name.toLowerCase() === column.toLowerCase())?.id : undefined;
    const labelText = (row.labels ?? row.label ?? row.type ?? "").trim();
    let names: unknown = labelText ? [labelText] : [];
    if (labelText.startsWith("[")) {
      try {
        names = JSON.parse(labelText);
      } catch {
        names = null;
      }
    }
    const labelNames = z.array(z.string().trim().min(1)).safeParse(names);
    let ambiguous = false;
    const labels = (labelNames.data ?? []).map((value) => {
      const key = value.toLowerCase();
      const exactId = available.find((item) => item.id === value);
      if (exactId) return exactId;
      const matches = available.filter((item) => item.name.toLowerCase() === key);
      if (matches.length > 1) {
        ambiguous = true;
        return undefined;
      }
      return matches[0] ?? available.find((item) => item.id === key);
    });
    const input = newIssue.safeParse({
      title: row.title, description: row.description ?? "", labelIds: labels.map((label) => label?.id),
      priority: row.priority?.trim().toLowerCase() || "none",
      points: row.points?.trim() ? Number(row.points) : null, statusId,
    });
    const saved = row["custom fields"]?.trim().replace(/\s/g, "");
    const message = saved && saved !== "{}" ? "Move the saved answers into the description before importing this row."
      : !labelNames.success ? "Use a label name or a JSON array of label names."
      : ambiguous ? "A label name matches more than one label. Use its ID from a space CSV export."
      : labels.some((label) => !label) ? "Choose active labels available in this space."
      : !input.success ? input.error.issues[0]?.message ?? "Invalid row."
      : column && !statusId ? "Status does not match a column in this project."
      : undefined;
    if (message) errors.push({ row: number, message });
    else if (input.success) valid.push(input.data);
    return { row: number, title: (row.title ?? "").slice(0, 200), labels: labels.flatMap((label) => label?.name ?? []), error: message };
  });

  if (preview) return { rows, errors, count: valid.length };
  if (errors.length) throw new ApiError(400, "Fix the rows with errors before importing.");
  const imported = await createIssues(userId, projectId, valid);
  return { rows, errors, count: imported.length };
}

export async function exportProject(userId: string, projectId: string) {
  const access = await projectAccess(userId, projectId);
  const [records, labels] = await Promise.all([getDatabase().select({
    number: issue.number, title: issue.title, description: issue.description,
    priority: issue.priority, status: status.name, points: issue.points,
    labelIds: issue.labelIds,
  }).from(issue).innerJoin(status, eq(status.id, issue.statusId))
    .where(eq(issue.projectId, projectId)).orderBy(asc(issue.number)), listProjectIssueTypes(access.workspaceId, projectId)]);
  const byId = new Map(labels.map(({ id, name }) => {
    const key = name.toLowerCase();
    const ambiguous = labels.some((other) => other.id !== id && (other.name.toLowerCase() === key || other.id === key));
    return [id, ambiguous ? id : name];
  }));
  return {
    filename: access.key + "-issues.csv",
    body: stringify(records.map(({ labelIds, ...row }) => ({
      key: issueKey(access.key, row.number), ...row, description: plainRichText(row.description), labels: JSON.stringify(labelIds.map((id) => byId.get(id) ?? id)),
    })), {
      header: true, escape_formulas: true, columns: ["key", "title", "description", "labels", "priority", "status", "points"],
    }),
  };
}

export async function exportWorkspace(userId: string, workspaceId: string) {
  const access = await workspaceAccess(userId, workspaceId);
  if (access.role !== "owner") throw new ApiError(403, "Only the workspace owner can export workspace data.");
  return getDatabase().transaction(async (tx) => {
    const projects = await tx.select().from(project)
      .where(and(eq(project.workspaceId, workspaceId), spaceVisibility(userId, tx)));
    const ids = projects.map(({ id }) => id);
    const statuses = ids.length ? await tx.select().from(status).where(inArray(status.projectId, ids)) : [];
    const issues = ids.length ? await tx.select().from(issue).where(inArray(issue.projectId, ids)) : [];
    const sprints = ids.length ? await tx.select().from(sprint).where(inArray(sprint.projectId, ids)) : [];
    const issueIds = issues.map(({ id }) => id);
    const completedIds = sprints.filter(({ phase }) => phase === "completed").map(({ id }) => id);
    const comments = issueIds.length ? await tx.select().from(comment).where(inArray(comment.issueId, issueIds)) : [];
    const activity = issueIds.length ? await tx.select().from(issueEvent).where(inArray(issueEvent.issueId, issueIds)) : [];
    const results = completedIds.length ? await tx.select().from(sprintResult).where(inArray(sprintResult.sprintId, completedIds)) : [];
    const issueTypes = await listOrganizationIssueTypes(workspaceId, tx);
    const spaceLabels = await listSpaceIssueTypes(workspaceId, ids, tx);
    const legacyTemplates = await listLegacyTemplates(workspaceId, tx);
    const issueFieldLayouts = await listIssueFieldLayouts(workspaceId, tx);
    const legacySpaceFieldLayouts = await listLegacySpaceFieldLayouts(ids, tx);
    return { workspace: { id: access.id, name: access.name }, projects, statuses, issues, comments, activity, sprints, results,
      issueTypes, spaceLabels, customTypes: issueTypes.filter((type) => type.id !== type.baseType), issueFieldLayouts, legacySpaceFieldLayouts, templates: legacyTemplates };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}
