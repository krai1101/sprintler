import "server-only";

import { parse } from "csv-parse/sync";
import { stringify } from "csv-stringify/sync";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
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
const exportBatchSize = 100;
const exportSnapshot = { isolationLevel: "repeatable read", accessMode: "read only" } as const;

type ExportWriter = (chunk: string) => Promise<void>;

function exportStream(produce: (write: ExportWriter) => Promise<void>) {
  const stream = new TextEncoderStream();
  const writer = stream.writable.getWriter();
  void produce((chunk) => writer.write(chunk))
    .then(() => writer.close())
    .catch(() => writer.abort(new Error("Export interrupted.")).catch(() => {}));
  return stream.readable;
}

async function* exportRows<Row>(page: (after?: Row) => PromiseLike<Row[]>) {
  let after: Row | undefined;
  for (;;) {
    const rows = await page(after);
    yield* rows;
    if (rows.length < exportBatchSize) return;
    after = rows.at(-1);
  }
}

async function writeJsonArray(write: ExportWriter, name: string, rows: AsyncIterable<unknown> | Iterable<unknown>) {
  await write("," + JSON.stringify(name) + ":[");
  let separator = "";
  for await (const row of rows) {
    await write(separator + JSON.stringify(row));
    separator = ",";
  }
  await write("]");
}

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
    const skippedLabels: string[] = [];
    const labels = (labelNames.data ?? []).flatMap((value) => {
      const key = value.toLowerCase();
      const exactId = definitions.find((item) => item.id === value);
      const matches = exactId ? [] : available.filter((item) => item.name.toLowerCase() === key);
      if (matches.length > 1) {
        ambiguous = true;
        return [];
      }
      const label = exactId ?? matches[0] ?? available.find((item) => item.id === key);
      if (label && isActiveIssueType(label)) return [label];
      skippedLabels.push(value);
      return [];
    });
    const input = newIssue.safeParse({
      title: row.title, description: row.description ?? "", labelIds: labels.map((label) => label.id),
      priority: row.priority?.trim().toLowerCase() || "none",
      points: row.points?.trim() ? Number(row.points) : null, statusId,
    });
    const saved = row["custom fields"]?.trim().replace(/\s/g, "");
    const message = saved && saved !== "{}" ? "Move the saved answers into the description before importing this row."
      : !labelNames.success ? "Use a label name or a JSON array of label names."
      : ambiguous ? "A label name matches more than one label. Use its ID from a space CSV export."
      : !input.success ? input.error.issues[0]?.message ?? "Invalid row."
      : column && !statusId ? "Status does not match a column in this project."
      : undefined;
    if (message) errors.push({ row: number, message });
    else if (input.success) valid.push(input.data);
    return { row: number, title: (row.title ?? "").slice(0, 200), labels: labels.map((label) => label.name), skippedLabels, error: message };
  });

  if (preview) return { rows, errors, count: valid.length };
  if (errors.length) throw new ApiError(400, "Fix the rows with errors before importing.");
  const imported = await createIssues(userId, projectId, valid);
  return { rows, errors, count: imported.length };
}

export async function exportProject(userId: string, projectId: string) {
  const access = await projectAccess(userId, projectId);
  const columns = ["key", "title", "description", "labels", "priority", "status", "points"];
  const csv = { escape_formulas: true, columns };
  return {
    filename: access.key + "-issues.csv",
    body: exportStream((write) => getDatabase().transaction(async (tx) => {
      const labels = await listProjectIssueTypes(access.workspaceId, projectId, tx);
      const labelIds = new Set(labels.map(({ id }) => id));
      const names = new Map<string, number>();
      for (const { name } of labels) {
        const key = name.toLowerCase();
        names.set(key, (names.get(key) ?? 0) + 1);
      }
      const byId = new Map(labels.map(({ id, name }) => {
        const key = name.toLowerCase();
        return [id, (names.get(key) ?? 0) > 1 || (key !== id && labelIds.has(key)) ? id : name];
      }));
      await write(stringify([], { ...csv, header: true }));
      const rows = exportRows<{ number: number; title: string; description: string; priority: string; status: string; points: number | null; labelIds: string[] }>(
        (after) => tx.select({
          number: issue.number, title: issue.title, description: issue.description,
          priority: issue.priority, status: status.name, points: issue.points, labelIds: issue.labelIds,
        }).from(issue).innerJoin(status, eq(status.id, issue.statusId))
          .where(and(eq(issue.projectId, projectId), after ? gt(issue.number, after.number) : undefined))
          .orderBy(asc(issue.number)).limit(exportBatchSize),
      );
      for await (const { labelIds: assigned, ...row } of rows) {
        await write(stringify([{
          key: issueKey(access.key, row.number), ...row, description: plainRichText(row.description),
          labels: JSON.stringify(assigned.map((id) => byId.get(id) ?? id)),
        }], csv));
      }
    }, exportSnapshot)),
  };
}

export async function exportWorkspace(userId: string, workspaceId: string) {
  const access = await workspaceAccess(userId, workspaceId);
  if (access.role !== "owner") throw new ApiError(403, "Only the workspace owner can export workspace data.");
  return exportStream((write) => getDatabase().transaction(async (tx) => {
    const scope = and(eq(project.workspaceId, workspaceId), spaceVisibility(userId, tx));
    const spaceIds = tx.select({ id: project.id }).from(project).where(scope);
    const issueIds = tx.select({ id: issue.id }).from(issue).where(inArray(issue.projectId, spaceIds));
    const completedIds = tx.select({ id: sprint.id }).from(sprint)
      .where(and(inArray(sprint.projectId, spaceIds), eq(sprint.phase, "completed")));
    const projects = await tx.select().from(project).where(scope);
    const ids = projects.map(({ id }) => id);
    await write('{"workspace":' + JSON.stringify({ id: access.id, name: access.name }));
    await writeJsonArray(write, "projects", projects);
    await writeJsonArray(write, "statuses", await tx.select().from(status).where(inArray(status.projectId, spaceIds)));
    await writeJsonArray(write, "issues", exportRows<typeof issue.$inferSelect>((after) => tx.select().from(issue)
      .where(and(inArray(issue.projectId, spaceIds), after ? gt(issue.id, after.id) : undefined))
      .orderBy(asc(issue.id)).limit(exportBatchSize)));
    await writeJsonArray(write, "comments", exportRows<typeof comment.$inferSelect>((after) => tx.select().from(comment)
      .where(and(inArray(comment.issueId, issueIds), after ? gt(comment.id, after.id) : undefined))
      .orderBy(asc(comment.id)).limit(exportBatchSize)));
    await writeJsonArray(write, "activity", exportRows<typeof issueEvent.$inferSelect>((after) => tx.select().from(issueEvent)
      .where(and(inArray(issueEvent.issueId, issueIds), after ? gt(issueEvent.id, after.id) : undefined))
      .orderBy(asc(issueEvent.id)).limit(exportBatchSize)));
    await writeJsonArray(write, "sprints", exportRows<typeof sprint.$inferSelect>((after) => tx.select().from(sprint)
      .where(and(inArray(sprint.projectId, spaceIds), after ? gt(sprint.id, after.id) : undefined))
      .orderBy(asc(sprint.id)).limit(exportBatchSize)));
    await writeJsonArray(write, "results", exportRows<typeof sprintResult.$inferSelect>((after) => tx.select().from(sprintResult)
      .where(and(inArray(sprintResult.sprintId, completedIds), after
        ? sql`(${sprintResult.sprintId}, ${sprintResult.issueNumber}) > (${after.sprintId}::uuid, ${after.issueNumber}::integer)`
        : undefined))
      .orderBy(asc(sprintResult.sprintId), asc(sprintResult.issueNumber)).limit(exportBatchSize)));
    const issueTypes = await listOrganizationIssueTypes(workspaceId, tx);
    await writeJsonArray(write, "issueTypes", issueTypes);
    await writeJsonArray(write, "spaceLabels", await listSpaceIssueTypes(workspaceId, ids, tx));
    await writeJsonArray(write, "customTypes", issueTypes.filter((type) => type.id !== type.baseType));
    await writeJsonArray(write, "issueFieldLayouts", await listIssueFieldLayouts(workspaceId, tx));
    await writeJsonArray(write, "legacySpaceFieldLayouts", await listLegacySpaceFieldLayouts(ids, tx));
    await writeJsonArray(write, "templates", await listLegacyTemplates(workspaceId, tx));
    await write("}");
  }, exportSnapshot));
}
