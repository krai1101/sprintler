import "server-only";

import { and, asc, desc, eq, ilike, inArray, isNull, ne, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import { issueKey, issueListScopes, issuePageSize, issueSectionPageSize, issueTypes, priorities, priorityLabels, sprintMoveLimit } from "@/lib/project-types";
import { commentLimit, descriptionLimit, plainRichText, richTextStorageLimit, richTextWithinLimit } from "@/lib/rich-text";
import { ApiError, idSchema } from "./api";
import { billingAccess } from "./billing";
import { getDatabase } from "./db";
import { activeIssueType, assignedLabels, issueTypeKeySchema, labelsById } from "./issue-catalog";
import { comment, issue, issueEvent, project, spaceMember, sprint, status, user } from "./db/schema";
import { listStatuses, lockProject, projectAccess, type Transaction } from "./projects";

const title = z.string().trim().min(1, "Enter an issue title.").max(200);
const description = z.string().trim().refine((value) => richTextWithinLimit(value, descriptionLimit), "Description is too long.");
const assigneeId = z.string().min(1).max(128).nullable();
const points = z.number().int().min(0).max(100).nullable();
const nullableId = idSchema.nullable();
const sprintMoveId = idSchema.transform((id) => id.toLowerCase());
const labelIds = z.array(issueTypeKeySchema)
  .refine((ids) => new Set(ids).size === ids.length, "Select each label once.");

export const newIssue = z.object({
  title, description: description.default(""), type: z.enum(issueTypes).optional(),
  customTypeId: idSchema.nullable().default(null),
  priority: z.enum(priorities).default("none"), statusId: idSchema.optional(),
  assigneeId: assigneeId.default(null), parentId: nullableId.default(null),
  sprintId: nullableId.default(null), points: points.default(null),
  labelIds: labelIds.optional(),
}).strict();

export const issuePatch = z.object({
  title: title.optional(), description: description.optional(), priority: z.enum(priorities).optional(),
  type: z.enum(issueTypes).optional(),
  customTypeId: idSchema.nullable().optional(),
  expectedTitle: z.string().max(200).optional(), expectedDescription: z.string().max(richTextStorageLimit(descriptionLimit)).optional(),
  labelIds: labelIds.optional(), expectedLabelIds: labelIds.optional(),
  statusId: idSchema.optional(), assigneeId: assigneeId.optional(), parentId: nullableId.optional(),
  sprintId: nullableId.optional(), points: points.optional(),
  beforeId: nullableId.optional(), rankMode: z.enum(["board", "backlog"]).optional(),
}).strict().refine((input) => (input.beforeId === undefined && input.rankMode === undefined) ||
  (input.beforeId !== undefined && input.rankMode !== undefined), { message: "Provide an issue position and ranking view." });

const commentBody = z.string().trim().refine((value) => richTextWithinLimit(value, commentLimit), "Comment is too long.")
  .refine((value) => Boolean(plainRichText(value).trim()), "Enter a comment.");
export const newComment = z.object({ body: commentBody, parentId: idSchema.optional() }).strict();
export const commentUpdate = z.object({ body: commentBody, expectedBody: z.string().max(richTextStorageLimit(commentLimit)) }).strict();
export const sprintMove = z.object({
  issues: z.array(z.object({ id: sprintMoveId, fromSprintId: sprintMoveId.nullable() }).strict()).min(1).max(sprintMoveLimit),
  sprintId: sprintMoveId.nullable(),
}).strict().refine(({ issues }) => new Set(issues.map(({ id }) => id)).size === issues.length, { message: "Select each issue once." });
export const issueSearch = z.object({
  query: z.string().trim().max(200).optional(),
  type: z.union([z.enum(issueTypes), idSchema]).optional(),
  label: issueTypeKeySchema.optional(),
  priority: z.enum(priorities).optional(),
  status: idSchema.optional(),
  assignee: z.string().min(1).max(128).optional(),
  backlog: z.literal("1").optional(),
  scope: z.enum(issueListScopes).optional(),
  view: z.enum(["board", "backlog", "issues"]).optional(),
  page: z.coerce.number().int().min(1).max(100000).default(1),
}).strip();

type IssueInput = z.infer<typeof newIssue>;
type Issue = typeof issue.$inferSelect;
type ProjectAccess = Awaited<ReturnType<typeof projectAccess>>;

const issueSummary = {
  id: issue.id, number: issue.number, title: issue.title, type: issue.type, customTypeId: issue.customTypeId, labelIds: issue.labelIds,
  statusId: issue.statusId, priority: issue.priority, assigneeId: issue.assigneeId,
  parentId: issue.parentId, sprintId: issue.sprintId, points: issue.points,
  boardRank: issue.boardRank, backlogRank: issue.backlogRank, createdAt: issue.createdAt,
};

export async function loadProject(userId: string, projectId: string) {
  const access = await projectAccess(userId, projectId);
  const db = getDatabase();
  const liveSprints = and(eq(sprint.projectId, projectId), ne(sprint.phase, "completed"));
  const [statuses, sprints, billing, planningTotals, completedSprintCount] = await Promise.all([
    listStatuses(projectId),
    access.kind === "scrum" ? db.select().from(sprint).where(liveSprints).orderBy(desc(sprint.createdAt), desc(sprint.id)) : [],
    billingAccess(access.workspaceId),
    // Planning totals count the underlying behavior, regardless of its display name.
    access.kind === "scrum" ? db.select({
      sprintId: issue.sprintId,
      count: sql<number>`count(*)`.mapWith(Number),
      points: sql<number>`coalesce(sum(${issue.points}), 0)`.mapWith(Number),
      done: sql<number>`count(*) filter (where ${status.category} = 'done')`.mapWith(Number),
    }).from(issue).innerJoin(status, eq(status.id, issue.statusId))
      .where(and(eq(issue.projectId, projectId), or(isNull(issue.sprintId), inArray(issue.sprintId,
        db.select({ id: sprint.id }).from(sprint).where(liveSprints))))).groupBy(issue.sprintId) : [],
    access.kind === "scrum" ? db.$count(sprint, and(eq(sprint.projectId, projectId), eq(sprint.phase, "completed"))) : 0,
  ]);
  return { project: access, statuses, sprints, planningTotals, completedSprintCount, userId, canWrite: billing.canWrite };
}

export async function searchIssues(userId: string, projectId: string, input: z.infer<typeof issueSearch>) {
  const access = await projectAccess(userId, projectId);
  const search = input.query;
  const keySearch = search?.toUpperCase().startsWith(access.key + "-")
    ? Number(search.slice(access.key.length + 1))
    : NaN;
  const validNumber = Number.isInteger(keySearch) && keySearch > 0 && keySearch <= 2_147_483_647;
  const label = input.label ?? input.type;
  const db = getDatabase();
  const parent = alias(issue, "parent");
  const assignee = alias(user, "assignee");
  const sprintIds = db.select({ id: sprint.id }).from(sprint).where(and(eq(sprint.projectId, projectId),
    input.view === "board" ? eq(sprint.phase, "active") : inArray(sprint.phase, ["active", "planned"])));
  const scope = input.view === "board" && access.kind === "scrum" ? inArray(issue.sprintId, sprintIds)
    : input.view === "backlog" ? or(isNull(issue.sprintId), inArray(issue.sprintId, sprintIds)) : undefined;
  const incompleteStatuses = db.select({ id: status.id }).from(status)
    .where(and(eq(status.projectId, projectId), ne(status.category, "done")));
  const activeSprints = db.select({ id: sprint.id }).from(sprint)
    .where(and(eq(sprint.projectId, projectId), inArray(sprint.phase, ["active", "planned"])));
  const order = input.view === "board" ? [asc(issue.boardRank), asc(issue.number)]
    : input.view === "backlog" ? [asc(issue.backlogRank), asc(issue.number)]
    : input.view === "issues" ? [desc(issue.createdAt), desc(issue.number)] : [desc(issue.number)];
  const matchingIssues = and(
    eq(issue.projectId, projectId),
    scope,
    input.backlog || input.scope === "backlog" ? isNull(issue.sprintId) : undefined,
    input.scope === "active" ? inArray(issue.statusId, incompleteStatuses) : undefined,
    input.scope === "active" && access.kind === "scrum" ? inArray(issue.sprintId, activeSprints) : undefined,
    label ? sql`${issue.labelIds} @> array[${label}]::text[]` : undefined,
    input.priority ? eq(issue.priority, input.priority) : undefined,
    input.status ? eq(issue.statusId, input.status) : undefined,
    input.assignee === "unassigned" ? isNull(issue.assigneeId) : input.assignee ? eq(issue.assigneeId, input.assignee) : undefined,
    search ? or(
      ilike(issue.title, "%" + search.replace(/[\\%_]/g, "\\$&") + "%"),
      validNumber ? eq(issue.number, keySearch) : undefined,
    ) : undefined,
  );
  const rows = await db.select({ ...issueSummary, parentTitle: parent.title, assigneeName: assignee.name }).from(issue)
    .leftJoin(assignee, eq(assignee.id, issue.assigneeId))
    .leftJoin(parent, and(eq(parent.id, issue.parentId), eq(parent.projectId, issue.projectId)))
    .where(matchingIssues).orderBy(...order).limit(issuePageSize + 1).offset((input.page - 1) * issuePageSize);
  const page = rows.slice(0, issuePageSize);
  const hasNext = rows.length > issuePageSize;
  const [labels, totals] = await Promise.all([
    labelsById(access.workspaceId, [projectId], page.flatMap((row) => row.labelIds), db),
    input.view === "board" && input.page === 1 && hasNext
      ? db.select({ statusId: issue.statusId, count: sql<number>`count(*)`.mapWith(Number) })
        .from(issue).where(matchingIssues).groupBy(issue.statusId)
      : undefined,
  ]);
  return { issues: assignedLabels(page, labels, projectId), hasNext,
    ...(totals && { statusTotals: Object.fromEntries(totals.map(({ statusId, count }) => [statusId, count])) }) };
}

function issueInProject(projectId: string, identifier: string | number) {
  const match = typeof identifier === "number" ? eq(issue.number, identifier) : eq(issue.id, identifier);
  return and(eq(issue.projectId, projectId), match);
}

async function getIssue(projectId: string, identifier: string | number, db: Transaction | ReturnType<typeof getDatabase>) {
  const [row] = await db.select().from(issue).where(issueInProject(projectId, identifier));
  if (!row) throw new ApiError(404, "Issue not found.");
  return row;
}

export const issueSection = z.enum(["comments", "history", "children"]);
export const issueSectionQuery = z.object({ page: z.coerce.number().int().min(1).max(100000).default(1) });

type IssueSectionRead = { db: ReturnType<typeof getDatabase>; issueId: string; projectId: string; offset: number };
const reply = alias(comment, "reply");
const commentColumns = { id: comment.id, authorId: comment.authorId, author: user.name, body: comment.body,
  createdAt: comment.createdAt, parentId: comment.parentId, deletedAt: comment.deletedAt };
const issueSections = {
  comments: ({ db, issueId, offset }: IssueSectionRead) =>
    db.select({ ...commentColumns, replyCount: sql<number>`(select count(*) from ${comment} as "reply"
      where ${reply.issueId} = ${comment.issueId} and ${reply.parentId} = ${comment.id})`.mapWith(Number) })
      .from(comment).leftJoin(user, eq(comment.authorId, user.id)).where(and(eq(comment.issueId, issueId), isNull(comment.parentId)))
      .orderBy(desc(comment.createdAt), desc(comment.id)).limit(issueSectionPageSize + 1).offset(offset),
  history: ({ db, issueId, offset }: IssueSectionRead) =>
    db.select({ id: issueEvent.id, actor: user.name, details: issueEvent.details, createdAt: issueEvent.createdAt })
      .from(issueEvent).leftJoin(user, eq(issueEvent.actorId, user.id)).where(eq(issueEvent.issueId, issueId))
      .orderBy(desc(issueEvent.createdAt), desc(issueEvent.id)).limit(issueSectionPageSize + 1).offset(offset),
  children: ({ db, issueId, projectId, offset }: IssueSectionRead) =>
    db.select({ id: issue.id, number: issue.number, title: issue.title, labelIds: issue.labelIds, statusName: status.name, statusCategory: status.category, assigneeName: user.name })
      .from(issue).leftJoin(user, eq(user.id, issue.assigneeId))
      .innerJoin(status, eq(status.id, issue.statusId))
      .where(and(eq(issue.projectId, projectId), eq(issue.parentId, issueId)))
      .orderBy(asc(issue.number)).limit(issueSectionPageSize + 1).offset(offset),
};

export async function readIssueSection(userId: string, projectId: string, issueId: string, section: z.infer<typeof issueSection>, page: number) {
  const access = await projectAccess(userId, projectId);
  const db = getDatabase();
  await getIssue(projectId, issueId, db);
  const input = { db, issueId, projectId, offset: (page - 1) * issueSectionPageSize };
  if (section === "children") {
    const rows = await issueSections.children(input);
    const children = rows.slice(0, issueSectionPageSize);
    const labels = await labelsById(access.workspaceId, [projectId], children.flatMap((row) => row.labelIds), db);
    return { rows: assignedLabels(children, labels, projectId), hasNext: rows.length > issueSectionPageSize };
  }
  const rows = await issueSections[section](input);
  return { rows: rows.slice(0, issueSectionPageSize), hasNext: rows.length > issueSectionPageSize };
}

export async function readIssue(userId: string, projectId: string, identifier: string | number) {
  const access = await projectAccess(userId, projectId);
  const db = getDatabase();
  const [row] = await db.select({ record: issue, assignedSprint: {
    id: sprint.id, name: sprint.name, phase: sprint.phase, startsOn: sprint.startsOn, endsOn: sprint.endsOn,
  } }).from(issue)
    .leftJoin(sprint, and(eq(sprint.projectId, issue.projectId), eq(sprint.id, issue.sprintId)))
    .where(issueInProject(projectId, identifier));
  if (!row) throw new ApiError(404, "Issue not found.");
  const { record, assignedSprint } = row;
  const issueId = record.id;
  const initial = { db, issueId, projectId, offset: 0 };
  const [comments, activity, reporter, parent, children, assignee] = await Promise.all([
    issueSections.comments(initial),
    issueSections.history(initial),
    record.reporterId
      ? db.select({ name: user.name }).from(user).where(eq(user.id, record.reporterId))
      : [],
    record.parentId
      ? db.select({ number: issue.number, title: issue.title }).from(issue)
        .where(and(eq(issue.projectId, projectId), eq(issue.id, record.parentId)))
      : [],
    issueSections.children(initial),
    record.assigneeId ? db.select({ name: user.name }).from(user).where(eq(user.id, record.assigneeId)) : [],
  ]);
  const firstChildren = children.slice(0, issueSectionPageSize);
  const moreChildren = children.length > issueSectionPageSize;
  const [labels, [childTotals]] = await Promise.all([
    labelsById(access.workspaceId, [projectId], [...record.labelIds, ...firstChildren.flatMap((row) => row.labelIds)], db),
    moreChildren ? db.select({
      total: sql<number>`count(*)`.mapWith(Number),
      done: sql<number>`count(*) filter (where ${status.category} = 'done')`.mapWith(Number),
    }).from(issue).innerJoin(status, eq(status.id, issue.statusId))
      .where(and(eq(issue.projectId, projectId), eq(issue.parentId, issueId)))
      : [{ total: children.length, done: children.filter((child) => child.statusCategory === "done").length }],
  ]);
  const [labeledRecord] = assignedLabels([record], labels, projectId);
  return { ...labeledRecord, assignedSprint, assigneeName: assignee[0]?.name ?? null, reporter: reporter[0]?.name ?? null, parent: parent[0] ?? null,
    children: assignedLabels(firstChildren, labels, projectId), childTotals,
    comments: comments.slice(0, issueSectionPageSize), activity: activity.slice(0, issueSectionPageSize),
    more: { children: moreChildren, comments: comments.length > issueSectionPageSize, history: activity.length > issueSectionPageSize } };
}

async function requireSprintDestination(tx: Transaction, projectId: string, sprintId: string) {
  const [target] = await tx.select({ phase: sprint.phase }).from(sprint)
    .where(and(eq(sprint.projectId, projectId), eq(sprint.id, sprintId)));
  if (!target || target.phase === "completed") throw new ApiError(400, "Choose an active or planned sprint.");
}

async function validFields(
  tx: Transaction,
  access: ProjectAccess,
  input: Pick<Issue, "type" | "statusId" | "assigneeId" | "parentId" | "sprintId" | "points">,
  current?: Pick<Issue, "id" | "parentId" | "sprintId">,
) {
  const [column] = await tx.select().from(status).where(and(eq(status.projectId, access.id), eq(status.id, input.statusId)));
  if (!column) throw new ApiError(400, "Choose a column in this space.");
  if (input.assigneeId) {
    const [assignee] = await tx.select({ id: spaceMember.userId }).from(spaceMember)
      .where(and(eq(spaceMember.projectId, access.id), eq(spaceMember.userId, input.assigneeId))).for("key share");
    if (!assignee) throw new ApiError(400, "Choose a member of this space.");
  }

  if (input.parentId && input.parentId !== current?.parentId) {
    await getIssue(access.id, input.parentId, tx);
    if (current) {
      // Issue writes take the space lock before validating the ancestry.
      const { rows } = await tx.execute<{ cyclic: boolean }>(sql`
        with recursive ancestors(id, parent_id) as (
          select ${issue.id}, ${issue.parentId}
          from ${issue}
          where ${issue.projectId} = ${access.id} and ${issue.id} = ${input.parentId}
          union
          select ${issue.id}, ${issue.parentId}
          from ${issue} join ancestors on ${issue.id} = ancestors.parent_id
          where ${issue.projectId} = ${access.id}
        )
        select exists(select 1 from ancestors where id = ${current.id}) as cyclic
      `);
      if (rows[0]?.cyclic) throw new ApiError(400, "An issue cannot be its own ancestor.");
    }
  }
  if (input.sprintId && input.sprintId !== current?.sprintId) {
    if (access.kind !== "scrum") throw new ApiError(400, "Only Scrum spaces use sprints.");
    await requireSprintDestination(tx, access.id, input.sprintId);
  }
  return input;
}

function sameSprint(sprintId: string | null) {
  return sprintId === null ? isNull(issue.sprintId) : eq(issue.sprintId, sprintId);
}

const rankStep = 1024;

async function nextRanks(tx: Transaction, projectId: string, statusId: string, sprintId: string | null, board = true, backlog = true) {
  const scope = and(eq(issue.projectId, projectId), sameSprint(sprintId));
  const [[lastBoard], [lastBacklog]] = await Promise.all([
    board ? tx.select({ rank: issue.boardRank }).from(issue).where(and(scope, eq(issue.statusId, statusId)))
      .orderBy(desc(issue.boardRank)).limit(1) : [],
    backlog ? tx.select({ rank: issue.backlogRank }).from(issue).where(scope).orderBy(desc(issue.backlogRank)).limit(1) : [],
  ]);
  return { boardRank: (lastBoard?.rank ?? 0) + rankStep, backlogRank: (lastBacklog?.rank ?? 0) + rankStep };
}

function readActiveLabels(tx: Transaction, access: ProjectAccess, labels: string[]) {
  return Promise.all(labels.map((id) => activeIssueType(tx, access.workspaceId, access.id, id)));
}

async function insertIssue(tx: Transaction, access: ProjectAccess, userId: string, input: IssueInput, defaultStatusId: string) {
  const typeKey = input.customTypeId ?? input.type;
  const labels = input.labelIds ?? (typeKey ? [typeKey] : []);
  const definitions = await readActiveLabels(tx, access, labels);
  const definition = definitions[0];
  const fields = await validFields(tx, access, {
    type: definition?.baseType ?? "task", statusId: input.statusId ?? defaultStatusId,
    assigneeId: input.assigneeId, parentId: input.parentId, sprintId: input.sprintId, points: input.points,
  });
  const ranks = await nextRanks(tx, access.id, fields.statusId, fields.sprintId);
  const [counter] = await tx.update(project).set({ nextIssueNumber: sql`${project.nextIssueNumber} + 1` })
    .where(eq(project.id, access.id)).returning({ number: sql<number>`${project.nextIssueNumber} - 1` });
  const [created] = await tx.insert(issue).values({
    ...fields, ...ranks, title: input.title, description: input.description, labelIds: labels, priority: input.priority,
    customTypeId: definition && definition.id !== definition.baseType ? definition.id : null,
    projectId: access.id, number: counter.number, reporterId: userId,
  }).returning();
  return created;
}

export function createIssues(userId: string, projectId: string, inputs: IssueInput[]) {
  return getDatabase().transaction(async (tx) => {
    const access = await lockProject(userId, projectId, tx);
    const columns = await listStatuses(projectId, tx);
    const defaultStatus = columns.find((column) => column.category === "todo");
    if (!defaultStatus) throw new ApiError(409, "This space needs a To Do column.");
    const created: Issue[] = [];
    for (const input of inputs) created.push(await insertIssue(tx, access, userId, input, defaultStatus.id));
    return created;
  });
}

async function setRank(tx: Transaction, record: Issue, mode: "board" | "backlog", beforeId: string | null) {
  if (beforeId === record.id) return [];
  const board = mode === "board";
  const rank = board ? issue.boardRank : issue.backlogRank;
  const scope = and(eq(issue.projectId, record.projectId), sameSprint(record.sprintId),
    board ? eq(issue.statusId, record.statusId) : undefined, ne(issue.id, record.id));
  async function position() {
    const [before] = beforeId === null ? [] : await tx.select({ rank, number: issue.number }).from(issue)
      .where(and(scope, eq(issue.id, beforeId))).limit(1);
    if (beforeId !== null && !before) throw new ApiError(409, "That position changed. Reload and try again.");
    const [previous] = await tx.select({ rank }).from(issue).where(and(scope,
      before ? sql`(${rank}, ${issue.number}) < (${before.rank}, ${before.number})` : undefined))
      .orderBy(desc(rank), desc(issue.number)).limit(1);
    const next = before && previous ? previous.rank + (before.rank - previous.rank) / 2
      : before ? before.rank - rankStep : (previous?.rank ?? 0) + rankStep;
    return { next, fits: (!previous || next > previous.rank) && (!before || next < before.rank) && Math.abs(next) < Number.MAX_SAFE_INTEGER };
  }
  let candidate = await position();
  if (!candidate.fits) {
    // Legacy ties and floating-point exhaustion are repaired only in the destination group.
    const ranks = tx.select({ id: issue.id, value: sql<number>`row_number() over (order by ${rank}, ${issue.number}) * ${rankStep}`.as("value") })
      .from(issue).where(scope).as("ranks");
    const value = sql<number>`"ranks"."value"`;
    await tx.update(issue).set(board ? { boardRank: value } : { backlogRank: value })
      .from(ranks).where(and(eq(issue.projectId, record.projectId), eq(issue.id, ranks.id)));
    candidate = await position();
  }
  await tx.update(issue).set(board ? { boardRank: candidate.next } : { backlogRank: candidate.next })
    .where(and(eq(issue.projectId, record.projectId), eq(issue.id, record.id)));
  return [{ id: record.id, rank: candidate.next }];
}

const eventList = new Intl.ListFormat("en", { type: "conjunction" });

function differentIds(before: string | null, after: string | null) {
  return before === after ? [] : [before, after].filter((id): id is string => id !== null);
}

async function sprintNames(tx: Transaction, projectId: string, ids: string[]) {
  const rows = ids.length ? await tx.select({ id: sprint.id, name: sprint.name }).from(sprint)
    .where(and(eq(sprint.projectId, projectId), inArray(sprint.id, ids))) : [];
  const names = new Map(rows.map(({ id, name }) => [id, name]));
  return (id: string | null) => id ? names.get(id) ?? "a former sprint" : "Backlog";
}

async function issueChangeDetails(tx: Transaction, access: ProjectAccess, actorId: string, before: Issue, after: Issue) {
  const statusIds = differentIds(before.statusId, after.statusId);
  const assigneeIds = differentIds(before.assigneeId, after.assigneeId);
  const parentIds = differentIds(before.parentId, after.parentId);
  const added = after.labelIds.filter((id) => !before.labelIds.includes(id));
  const removed = before.labelIds.filter((id) => !after.labelIds.includes(id));
  const [statuses, assignees, parents, sprintName, labels] = await Promise.all([
    statusIds.length ? tx.select({ id: status.id, name: status.name }).from(status)
      .where(and(eq(status.projectId, access.id), inArray(status.id, statusIds))) : [],
    assigneeIds.length ? tx.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, assigneeIds)) : [],
    parentIds.length ? tx.select({ id: issue.id, number: issue.number }).from(issue)
      .where(and(eq(issue.projectId, access.id), inArray(issue.id, parentIds))) : [],
    sprintNames(tx, access.id, differentIds(before.sprintId, after.sprintId)),
    added.length || removed.length ? labelsById(access.workspaceId, [access.id], [...added, ...removed], tx) : [],
  ]);
  const changes: string[] = [];
  const statusName = (id: string) => statuses.find((row) => row.id === id)?.name ?? "a former status";
  const assigneeName = (id: string | null) => assignees.find((row) => row.id === id)?.name ?? "a former member";
  const parentName = (id: string) => {
    const parent = parents.find((row) => row.id === id);
    return parent ? issueKey(access.key, parent.number) : "a former issue";
  };
  const labelNames = (ids: string[]) => eventList.format(ids.map((id) => labels.find((label) => label.id === id)?.name ?? "a former label"));

  if (statusIds.length) changes.push(`moved from ${statusName(before.statusId)} to ${statusName(after.statusId)}`);
  if (before.assigneeId !== after.assigneeId) {
    if (!after.assigneeId) changes.push(before.assigneeId === actorId ? "unassigned themselves" : `unassigned ${assigneeName(before.assigneeId)}`);
    else if (after.assigneeId === actorId) changes.push("self-assigned the issue");
    else if (before.assigneeId) changes.push(`reassigned the issue from ${assigneeName(before.assigneeId)} to ${assigneeName(after.assigneeId)}`);
    else changes.push(`assigned the issue to ${assigneeName(after.assigneeId)}`);
  }
  if (before.priority !== after.priority) changes.push(after.priority === "none" ? "removed the priority" : `set priority to ${priorityLabels[after.priority]}`);
  if (before.title !== after.title) changes.push(`changed the title to “${after.title}”`);
  if (before.description !== after.description) {
    const previous = plainRichText(before.description).trim();
    const next = plainRichText(after.description).trim();
    changes.push(!next ? "cleared the description" : !previous ? "added a description"
      : previous === next ? "updated the description formatting" : "edited the description text");
  }
  if (before.sprintId !== after.sprintId) changes.push(`moved from ${sprintName(before.sprintId)} to ${sprintName(after.sprintId)}`);
  if (before.points !== after.points) changes.push(after.points === null ? "cleared story points" : `set story points to ${after.points}`);
  if (before.parentId !== after.parentId) changes.push(after.parentId ? `set the parent issue to ${parentName(after.parentId)}` : "removed the parent issue");
  if (added.length) changes.push(`added ${added.length === 1 ? "the label" : "the labels"} ${labelNames(added)}`);
  if (removed.length) changes.push(`removed ${removed.length === 1 ? "the label" : "the labels"} ${labelNames(removed)}`);
  return changes;
}

export async function updateIssue(userId: string, projectId: string, issueId: string, input: z.infer<typeof issuePatch>) {
  const boardRanks = await getDatabase().transaction(async (tx) => {
    const access = await lockProject(userId, projectId, tx);
    const current = await getIssue(projectId, issueId, tx);
    const oldTypeKey = current.customTypeId ?? current.type;
    const legacyType = input.labelIds === undefined && (input.customTypeId !== undefined || input.type !== undefined)
      ? input.customTypeId ?? input.type ?? current.type : undefined;
    const definition = legacyType && legacyType !== oldTypeKey ? await activeIssueType(tx, access.workspaceId, projectId, legacyType) : undefined;
    const nextLabels = input.labelIds ?? (legacyType ? [legacyType] : current.labelIds);
    const labelsChanged = nextLabels.length !== current.labelIds.length || nextLabels.some((id) => !current.labelIds.includes(id));
    const expectedLabels = input.expectedLabelIds;
    if (labelsChanged && expectedLabels &&
        (expectedLabels.length !== current.labelIds.length || expectedLabels.some((id) => !current.labelIds.includes(id)))) {
      throw new ApiError(409, "Labels changed while you were editing. Reopen Labels to see the latest selection.");
    }
    if (labelsChanged) await readActiveLabels(tx, access, nextLabels.filter((id) => !current.labelIds.includes(id)));
    if ((input.title !== undefined && input.expectedTitle !== undefined && input.expectedTitle !== current.title && input.title !== current.title) ||
        (input.description !== undefined && input.expectedDescription !== undefined && input.expectedDescription !== current.description && input.description !== current.description)) {
      throw new ApiError(409, "This field changed while you were editing. Copy your changes, then reload the issue to try again.");
    }
    const fields = await validFields(tx, access, {
      type: definition?.baseType ?? current.type, statusId: input.statusId ?? current.statusId,
      assigneeId: input.assigneeId === undefined ? current.assigneeId : input.assigneeId,
      parentId: input.parentId === undefined ? current.parentId : input.parentId,
      sprintId: input.sprintId === undefined ? current.sprintId : input.sprintId,
      points: input.points === undefined ? current.points : input.points,
    }, current);
    const boardChanged = fields.statusId !== current.statusId || fields.sprintId !== current.sprintId;
    const backlogChanged = fields.sprintId !== current.sprintId;
    const rank = boardChanged || backlogChanged ? await nextRanks(tx, projectId, fields.statusId, fields.sprintId, boardChanged, backlogChanged) : undefined;
    const [updated] = await tx.update(issue).set({
      ...fields, title: input.title ?? current.title, description: input.description ?? current.description,
      labelIds: labelsChanged ? nextLabels : undefined,
      customTypeId: definition ? (definition.id === definition.baseType ? null : definition.id) : undefined,
      priority: input.priority ?? current.priority, updatedAt: new Date(),
      boardRank: boardChanged ? rank?.boardRank : undefined,
      backlogRank: backlogChanged ? rank?.backlogRank : undefined,
    }).where(eq(issue.id, issueId)).returning();

    const rankChanges = input.rankMode && input.beforeId !== undefined
      ? await setRank(tx, updated, input.rankMode, input.beforeId) : undefined;

    const changes = await issueChangeDetails(tx, access, userId, current, updated);
    if (changes.length) await tx.insert(issueEvent).values({ issueId, actorId: userId, details: changes });
    return input.rankMode === "board" ? rankChanges : undefined;
  });
  return { ...await readIssue(userId, projectId, issueId), boardRanks };
}

export function moveIssuesToSprint(userId: string, projectId: string, input: z.infer<typeof sprintMove>) {
  return getDatabase().transaction(async (tx) => {
    const access = await lockProject(userId, projectId, tx);
    if (access.kind !== "scrum") throw new ApiError(400, "Only Scrum spaces use sprints.");
    if (input.sprintId) await requireSprintDestination(tx, projectId, input.sprintId);

    const projectScope = eq(issue.projectId, projectId);
    const rows = await tx.select({ id: issue.id, sprintId: issue.sprintId }).from(issue)
      .where(and(projectScope, inArray(issue.id, input.issues.map(({ id }) => id))));
    const byId = new Map(rows.map((row) => [row.id, row]));
    const changed: string[] = [];
    for (const { id, fromSprintId } of input.issues) {
      const row = byId.get(id);
      if (!row) throw new ApiError(404, "An issue is no longer available in this space.");
      if (row.sprintId === input.sprintId) continue;
      if (row.sprintId !== fromSprintId) throw new ApiError(409, "Sprint assignments changed. Review the latest backlog and select the issues again.");
      changed.push(id);
    }
    if (!changed.length) return { moved: 0 };

    const [rank] = await tx.select({
      maximum: sql<number>`coalesce(max(${issue.backlogRank}), 0)`.mapWith(Number),
    }).from(issue).where(and(projectScope, sameSprint(input.sprintId)));
    await tx.update(issue).set({
      sprintId: input.sprintId,
      backlogRank: sql<number>`${rank.maximum} + moves.position * ${rankStep}`,
      updatedAt: new Date(),
    }).from(sql`unnest(${sql.param(changed)}::uuid[]) with ordinality as moves(id, position)`)
      .where(and(projectScope, sql`${issue.id} = moves.id`));
    const sprintName = await sprintNames(tx, projectId, [...new Set(rows.flatMap((row) => differentIds(row.sprintId, input.sprintId)))]);
    await tx.insert(issueEvent).values(changed.map((issueId) => ({
      issueId, actorId: userId, details: [`moved from ${sprintName(byId.get(issueId)?.sprintId ?? null)} to ${sprintName(input.sprintId)}`],
    })));
    return { moved: changed.length };
  });
}

export function deleteIssue(userId: string, projectId: string, issueId: string) {
  return getDatabase().transaction(async (tx) => {
    await lockProject(userId, projectId, tx);
    const record = await getIssue(projectId, issueId, tx);
    const [child] = await tx.select({ id: issue.id }).from(issue)
      .where(and(eq(issue.projectId, projectId), eq(issue.parentId, record.id))).limit(1);
    if (child) throw new ApiError(409, "Move or remove this issue's children first.");
    await tx.delete(issue).where(eq(issue.id, record.id));
  });
}

export async function readCommentReplies(userId: string, projectId: string, issueId: string, parentId: string, page: number) {
  await projectAccess(userId, projectId);
  const db = getDatabase();
  const [parent] = await db.select({ id: comment.id }).from(comment)
    .innerJoin(issue, eq(issue.id, comment.issueId))
    .where(and(eq(issue.projectId, projectId), eq(comment.issueId, issueId), eq(comment.id, parentId), isNull(comment.parentId)));
  if (!parent) throw new ApiError(404, "Comment not found.");
  const rows = await db.select({ ...commentColumns, replyCount: sql<number>`0` }).from(comment)
    .leftJoin(user, eq(comment.authorId, user.id)).where(and(eq(comment.issueId, issueId), eq(comment.parentId, parentId)))
    .orderBy(desc(comment.createdAt), desc(comment.id)).limit(issueSectionPageSize + 1).offset((page - 1) * issueSectionPageSize);
  return { rows: rows.slice(0, issueSectionPageSize), hasNext: rows.length > issueSectionPageSize };
}

export function addComment(userId: string, projectId: string, issueId: string, { body, parentId }: z.infer<typeof newComment>) {
  return getDatabase().transaction(async (tx) => {
    await lockProject(userId, projectId, tx);
    await getIssue(projectId, issueId, tx);
    if (parentId) {
      const [parent] = await tx.select({ id: comment.id }).from(comment)
        .where(and(eq(comment.issueId, issueId), eq(comment.id, parentId), isNull(comment.parentId), isNull(comment.deletedAt)));
      if (!parent) throw new ApiError(404, "Comment not found.");
    }
    const [created] = await tx.insert(comment).values({ issueId, authorId: userId, body, parentId }).returning();
    return { ...created, replyCount: 0 };
  });
}

export function changeComment(userId: string, projectId: string, issueId: string, commentId: string, edit?: z.infer<typeof commentUpdate>) {
  return getDatabase().transaction(async (tx) => {
    await lockProject(userId, projectId, tx);
    await getIssue(projectId, issueId, tx);
    const target = and(eq(comment.id, commentId), eq(comment.issueId, issueId));
    const [current] = await tx.select({ authorId: comment.authorId, body: comment.body, deletedAt: comment.deletedAt, parentId: comment.parentId }).from(comment).where(target);
    if (!current || current.deletedAt) throw new ApiError(404, "Comment not found.");
    if (current.authorId !== userId) throw new ApiError(403, "You can only change comments you wrote.");
    if (!edit) {
      if (!current.parentId) {
        const [child] = await tx.select({ id: comment.id }).from(comment)
          .where(and(eq(comment.issueId, issueId), eq(comment.parentId, commentId))).limit(1);
        if (child) {
          const deletedAt = new Date();
          await tx.update(comment).set({ body: "", authorId: null, deletedAt }).where(target);
          return { deleted: true, deletedAt };
        }
      }
      await tx.delete(comment).where(target);
      if (current.parentId) {
        const [remaining] = await tx.select({ id: comment.id }).from(comment)
          .where(and(eq(comment.issueId, issueId), eq(comment.parentId, current.parentId))).limit(1);
        if (!remaining) await tx.delete(comment)
          .where(and(eq(comment.issueId, issueId), eq(comment.id, current.parentId), sql`${comment.deletedAt} is not null`));
      }
      return { deleted: true };
    }
    if (current.body !== edit.expectedBody && current.body !== edit.body) {
      throw new ApiError(409, "This comment changed. Cancel and reopen it to edit the latest version.");
    }
    await tx.update(comment).set({ body: edit.body }).where(target);
    return { body: edit.body };
  });
}
