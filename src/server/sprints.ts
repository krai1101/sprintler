import "server-only";

import { and, asc, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import { issuePageSize, plannedSprintLimit } from "@/lib/project-types";
import { ApiError, idSchema } from "./api";
import { getDatabase } from "./db";
import { issue, issueEvent, sprint, sprintResult, status } from "./db/schema";
import { lockProject, projectAccess, type Database, type Transaction } from "./projects";

const dates = { startsOn: z.iso.date().nullable(), endsOn: z.iso.date().nullable() };
const sprintDetails = z.object({
  name: z.string().trim().min(1, "Enter a sprint name.").max(80),
  goal: z.string().trim().max(2000).default(""),
  startsOn: dates.startsOn.default(null), endsOn: dates.endsOn.default(null),
}).strict();

export const newSprint = sprintDetails;
export const sprintChange = z.discriminatedUnion("action", [
  z.object({ action: z.literal("plan"), ...sprintDetails.shape }).strict(),
  z.object({ action: z.literal("start"), startsOn: z.iso.date(), endsOn: z.iso.date() }).strict(),
  z.object({
    action: z.literal("complete"), nextSprintId: idSchema.nullable().default(null),
    previewToken: z.string().regex(/^[a-f0-9]{64}$/),
  }).strict(),
]);

function assertDates(startsOn: string | null, endsOn: string | null) {
  if (startsOn && endsOn && endsOn < startsOn) throw new ApiError(400, "The sprint end must be on or after its start.");
}

function assertScrum(kind: "scrum" | "kanban") {
  if (kind !== "scrum") throw new ApiError(409, "Only Scrum spaces use sprints.");
}

async function getSprint(db: Database | Transaction, projectId: string, sprintId: string) {
  const [record] = await db.select().from(sprint).where(and(eq(sprint.projectId, projectId), eq(sprint.id, sprintId)));
  if (!record) throw new ApiError(404, "Sprint not found.");
  return record;
}

async function getSprintResults(db: Database | Transaction, projectId: string, sprintId: string, page: number) {
  const issues = await db.select({
    id: issue.id, issueNumber: issue.number, title: issue.title, type: issue.type,
    category: status.category, statusName: status.name, points: issue.points, rank: issue.backlogRank,
  }).from(issue).innerJoin(status, eq(issue.statusId, status.id))
    .where(and(eq(issue.projectId, projectId), eq(issue.sprintId, sprintId)))
    .orderBy(asc(issue.backlogRank), asc(issue.number)).limit(issuePageSize + 1).offset((page - 1) * issuePageSize);
  return issues.map((row) => ({ ...row, done: row.category === "done" }));
}

async function sprintPreview(db: Database | Transaction, projectId: string, sprintId: string) {
  const [summary] = await db.select({
    total: sql<number>`count(*)`.mapWith(Number),
    done: sql<number>`count(*) filter (where ${status.category} = 'done')`.mapWith(Number),
    previewToken: sql<string>`encode(sha256(convert_to(coalesce(string_agg(json_build_array(${issue.id}, ${issue.number}, ${issue.title},
      ${issue.type}, ${status.category}, ${status.name}, ${issue.points}, ${issue.backlogRank})::text, ',' order by ${issue.number}), ''), 'UTF8')), 'hex')`,
  }).from(issue).innerJoin(status, eq(issue.statusId, status.id))
    .where(and(eq(issue.projectId, projectId), eq(issue.sprintId, sprintId)));
  return summary;
}

export async function listCompletedSprints(userId: string, projectId: string, page: number) {
  const access = await projectAccess(userId, projectId);
  assertScrum(access.kind);
  const rows = await getDatabase().select().from(sprint).where(and(eq(sprint.projectId, projectId), eq(sprint.phase, "completed")))
    .orderBy(desc(sprint.completedAt), desc(sprint.id)).limit(issuePageSize + 1).offset((page - 1) * issuePageSize);
  return { rows: rows.slice(0, issuePageSize), hasNext: rows.length > issuePageSize };
}

export async function readSprint(userId: string, projectId: string, sprintId: string, page = 1) {
  const access = await projectAccess(userId, projectId);
  assertScrum(access.kind);
  return getDatabase().transaction(async (tx) => {
    const record = await getSprint(tx, projectId, sprintId);
    if (record.phase === "completed") {
      const [results, [totals]] = await Promise.all([
        tx.select().from(sprintResult).where(eq(sprintResult.sprintId, sprintId)).orderBy(asc(sprintResult.issueNumber))
          .limit(issuePageSize + 1).offset((page - 1) * issuePageSize),
        tx.select({ total: sql<number>`count(*)`.mapWith(Number), done: sql<number>`count(*) filter (where ${sprintResult.done})`.mapWith(Number) })
          .from(sprintResult).where(eq(sprintResult.sprintId, sprintId)),
      ]);
      return { sprint: record, results: results.slice(0, issuePageSize), hasNext: results.length > issuePageSize, totals, previewToken: null };
    }
    const [{ previewToken, ...totals }, results] = await Promise.all([
      sprintPreview(tx, projectId, sprintId), getSprintResults(tx, projectId, sprintId, page),
    ]);
    return { sprint: record, results: results.slice(0, issuePageSize), hasNext: results.length > issuePageSize, totals, previewToken };
  }, { isolationLevel: "repeatable read", accessMode: "read only" });
}

export function createSprint(userId: string, projectId: string, input: z.infer<typeof newSprint>) {
  assertDates(input.startsOn, input.endsOn);
  return getDatabase().transaction(async (tx) => {
    const access = await lockProject(userId, projectId, tx);
    assertScrum(access.kind);
    const planned = await tx.select({ id: sprint.id }).from(sprint)
      .where(and(eq(sprint.projectId, projectId), eq(sprint.phase, "planned"))).limit(plannedSprintLimit);
    if (planned.length >= plannedSprintLimit) {
      throw new ApiError(409, `A space can have up to ${plannedSprintLimit} planned sprints.`);
    }
    const [created] = await tx.insert(sprint).values({ ...input, projectId }).returning();
    return created;
  });
}

export function changeSprint(userId: string, projectId: string, sprintId: string, input: z.infer<typeof sprintChange>) {
  return getDatabase().transaction(async (tx) => {
    const access = await lockProject(userId, projectId, tx);
    assertScrum(access.kind);
    const current = await getSprint(tx, projectId, sprintId);

    if (input.action === "complete") {
      if (current.phase !== "active") throw new ApiError(409, "Only an active sprint can be completed.");
      if (input.nextSprintId) {
        const target = await getSprint(tx, projectId, input.nextSprintId);
        if (target.phase !== "planned") throw new ApiError(400, "Choose a planned sprint for unfinished work.");
      }
      const { previewToken, total, done } = await sprintPreview(tx, projectId, sprintId);
      if (previewToken !== input.previewToken) throw new ApiError(409, "Sprint work changed. Reopen the preview and review the latest results.");
      const scope = and(eq(issue.projectId, projectId), eq(issue.sprintId, sprintId));
      await tx.execute(sql`insert into ${sprintResult} (sprint_id, issue_number, title, type, status_name, points, done)
        select ${sprintId}::uuid, ${issue.number}, ${issue.title}, ${issue.type}, ${status.name}, ${issue.points}, ${status.category} = 'done'
        from ${issue} inner join ${status} on ${issue.statusId} = ${status.id} where ${scope}`);

      const carried = total - done;
      if (carried) {
        const destination = and(eq(issue.projectId, projectId), input.nextSprintId ? eq(issue.sprintId, input.nextSprintId) : isNull(issue.sprintId));
        await tx.execute(sql`with carryover as (
          select ${issue.id} as id, row_number() over (order by ${issue.backlogRank}, ${issue.number}) as position
          from ${issue} inner join ${status} on ${issue.statusId} = ${status.id} where ${and(scope, ne(status.category, "done"))}
        ), moved as (
          update ${issue} set sprint_id = ${input.nextSprintId}::uuid, updated_at = now(),
            backlog_rank = (select coalesce(max(${issue.backlogRank}), 0) from ${issue} where ${destination}) + carryover.position * 1024
          from carryover where ${issue.id} = carryover.id returning ${issue.id}
        ) insert into ${issueEvent} (issue_id, actor_id, details)
          select moved.id, ${userId}, jsonb_build_array('Carried over at sprint completion') from moved`);
      }
      const [completed] = await tx.update(sprint).set({ phase: "completed", completedAt: new Date() })
        .where(eq(sprint.id, sprintId)).returning();
      return { sprint: completed, carried };
    }

    if (current.phase !== "planned") throw new ApiError(409, "Only a planned sprint can be edited or started.");
    assertDates(input.startsOn, input.endsOn);
    if (input.action === "start") {
      const [active] = await tx.select({ id: sprint.id }).from(sprint)
        .where(and(eq(sprint.projectId, projectId), eq(sprint.phase, "active"))).limit(1);
      if (active) throw new ApiError(409, "Complete the current active sprint first.");
    }
    const [updated] = await tx.update(sprint).set(input.action === "start"
      ? { phase: "active", startedAt: new Date(), startsOn: input.startsOn, endsOn: input.endsOn }
      : { name: input.name, goal: input.goal, startsOn: input.startsOn, endsOn: input.endsOn })
      .where(eq(sprint.id, sprintId)).returning();
    return { sprint: updated };
  });
}

export function deleteSprint(userId: string, projectId: string, sprintId: string) {
  return getDatabase().transaction(async (tx) => {
    await lockProject(userId, projectId, tx);
    const record = await getSprint(tx, projectId, sprintId);
    if (record.phase !== "planned") throw new ApiError(409, "Only a planned sprint can be deleted.");
    const [assigned] = await tx.select({ id: issue.id }).from(issue).where(eq(issue.sprintId, sprintId)).limit(1);
    if (assigned) throw new ApiError(409, "Move the issues out of this sprint first.");
    await tx.delete(sprint).where(and(eq(sprint.projectId, projectId), eq(sprint.id, sprintId)));
  });
}
