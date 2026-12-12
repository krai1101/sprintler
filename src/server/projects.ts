import "server-only";

import { and, asc, desc, eq, exists, ilike, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { demoAccountLocked, demoUserId } from "@/lib/demo-account";
import { spaceKeyPattern } from "@/lib/organization-paths";
import { projectKinds, statusCategories } from "@/lib/project-types";
import { ApiError, idSchema } from "./api";
import { requireWorkspaceRead, requireWorkspaceWrite } from "./billing";
import { getDatabase } from "./db";
import { issue, membership, project, spaceMember, status, user, workspace } from "./db/schema";

export type Database = ReturnType<typeof getDatabase>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Queryable = Database | Transaction;

const projectColumns = {
  id: project.id, workspaceId: project.workspaceId, key: project.key, name: project.name,
  description: project.description, kind: project.kind, archivedAt: project.archivedAt,
};

export const projectInput = z.object({
  name: z.string().trim().min(1, "Enter a space name.").max(80),
  key: z.string().trim().toUpperCase().regex(spaceKeyPattern, "Use 2–8 letters or numbers for the space key."),
  description: z.string().trim().max(1000).default(""),
  kind: z.enum(projectKinds),
}).strict();

export const projectUpdate = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().trim().max(1000).optional(),
  archived: z.boolean().optional(),
}).strict();

export const projectDeletion = z.object({ name: z.string().trim().min(1).max(80) }).strict();

export const columnInput = z.object({
  name: z.string().trim().min(1, "Enter a column name.").max(40),
  category: z.enum(statusCategories),
}).strict();

export const columnUpdate = columnInput.partial().extend({ direction: z.enum(["up", "down"]).optional() });

export async function workspaceAccess(userId: string, workspaceId: string, db: Queryable = getDatabase()) {
  const [access] = await db.select({ id: workspace.id, name: workspace.name, slug: workspace.slug, role: membership.role })
    .from(workspace)
    .innerJoin(membership, eq(workspace.id, membership.workspaceId))
    .where(and(eq(workspace.id, workspaceId), eq(membership.userId, userId)));
  if (!access) throw new ApiError(404, "Workspace not found.");
  return access;
}

function accessibleProject(userId: string, db: Queryable) {
  return db.select({ ...projectColumns, role: spaceMember.role, workspaceName: workspace.name, workspaceSlug: workspace.slug })
    .from(project)
    .innerJoin(workspace, eq(project.workspaceId, workspace.id))
    .innerJoin(spaceMember, and(eq(project.id, spaceMember.projectId), eq(spaceMember.userId, userId)));
}

export function spaceVisibility(userId: string, db: Queryable = getDatabase()) {
  return exists(db.select({ id: spaceMember.projectId }).from(spaceMember)
    .where(and(eq(spaceMember.projectId, project.id), eq(spaceMember.userId, userId))));
}

export async function findSpace(userId: string, workspaceId: string, identifier: { segment: string } | { id: string }) {
  const match = "id" in identifier ? eq(project.id, identifier.id)
    : spaceKeyPattern.test(identifier.segment) ? eq(project.key, identifier.segment)
    : eq(project.slug, identifier.segment);
  const [access] = await accessibleProject(userId, getDatabase())
    .where(and(eq(project.workspaceId, workspaceId), match)).limit(1);
  return access;
}

export async function projectAccess(userId: string, projectId: string, db: Queryable = getDatabase()) {
  const [access] = await accessibleProject(userId, db).where(eq(project.id, projectId));
  if (!access) throw new ApiError(404, "Space not found.");
  await requireWorkspaceRead(access.workspaceId, db);
  return access;
}

export function requireAdmin(role: "owner" | "admin" | "member") {
  if (role === "member") throw new ApiError(403, "Ask a workspace admin to make this change.");
}

export async function lockProject(userId: string, projectId: string, transaction: Transaction, admin = false, allowArchived = false) {
  await projectAccess(userId, projectId, transaction);
  await transaction.select({ id: project.id }).from(project).where(eq(project.id, projectId)).for("update");
  const access = await projectAccess(userId, projectId, transaction);
  if (admin && access.role !== "admin") throw new ApiError(403, "Ask a space admin to make this change.");
  if (access.archivedAt && !allowArchived) throw new ApiError(409, "This space is archived.");
  await requireWorkspaceWrite(access.workspaceId, transaction);
  return access;
}

export const projectLookup = z.object({
  archived: z.enum(["true", "false"]).optional(),
  q: z.string().trim().max(100).optional(),
  key: z.string().regex(spaceKeyPattern).optional(),
  ids: z.string().transform((value) => value.split(",")).pipe(z.array(idSchema).max(40)).optional(),
});
export const sidebarSpaceLimit = 5;

export async function listProjects(userId: string, workspaceId: string, input: z.infer<typeof projectLookup> = {}) {
  await workspaceAccess(userId, workspaceId);
  await requireWorkspaceRead(workspaceId);
  const pattern = "%" + (input.q ?? "").replace(/[\\%_]/g, "\\$&") + "%";
  const lookup = input.ids || input.key;
  return getDatabase().select(projectColumns).from(project)
    .where(and(eq(project.workspaceId, workspaceId), spaceVisibility(userId),
      input.archived === "true" ? undefined : isNull(project.archivedAt),
      lookup ? or(input.ids ? inArray(project.id, input.ids) : undefined, input.key ? eq(project.key, input.key) : undefined) : undefined,
      input.q ? or(ilike(project.name, pattern), ilike(project.key, pattern)) : undefined))
    .orderBy(asc(project.name), asc(project.id)).limit(lookup ? 41 : sidebarSpaceLimit);
}

export const spaceDirectoryInput = z.object({
  q: z.string().trim().max(100).optional(),
  status: z.enum(["active", "archived", "all"]).default("active"),
  order: z.enum(["asc", "desc"]).default("asc"),
  page: z.coerce.number().int().positive().max(100_000).default(1),
});
const spacePageSize = 50;

export async function listSpaceDirectory(userId: string, workspaceId: string, input: z.infer<typeof spaceDirectoryInput>) {
  await workspaceAccess(userId, workspaceId);
  await requireWorkspaceRead(workspaceId);
  const db = getDatabase();
  const pattern = "%" + (input.q ?? "").replace(/[\\%_]/g, "\\$&") + "%";
  const sort = input.order === "asc" ? asc : desc;
  const rows = await db.select({
    ...projectColumns,
    createdAt: project.createdAt,
    members: db.$count(spaceMember, eq(spaceMember.projectId, project.id)),
    issues: db.$count(issue, eq(issue.projectId, project.id)),
  }).from(project).where(and(eq(project.workspaceId, workspaceId), spaceVisibility(userId, db),
    input.status === "all" ? undefined : input.status === "active" ? isNull(project.archivedAt) : isNotNull(project.archivedAt),
    input.q ? or(ilike(project.name, pattern), ilike(project.key, pattern)) : undefined))
    .orderBy(asc(isNotNull(project.archivedAt)), sort(sql`lower(${project.name})`), sort(project.key))
    .limit(spacePageSize + 1).offset((input.page - 1) * spacePageSize);
  return { spaces: rows.slice(0, spacePageSize), hasNext: rows.length > spacePageSize };
}

export function createProject(userId: string, workspaceId: string, input: z.infer<typeof projectInput>) {
  return getDatabase().transaction(async (transaction) => {
    await workspaceAccess(userId, workspaceId, transaction);
    await transaction.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, workspaceId)).for("update");
    const access = await workspaceAccess(userId, workspaceId, transaction);
    requireAdmin(access.role);
    await requireWorkspaceWrite(workspaceId, transaction);
    return insertProject(transaction, userId, workspaceId, input);
  });
}

export async function insertProject(transaction: Transaction, userId: string, workspaceId: string, input: z.infer<typeof projectInput>) {
  const [created] = await transaction.insert(project).values({ ...input, workspaceId })
    .onConflictDoNothing({ target: [project.workspaceId, project.key] }).returning(projectColumns);
  if (!created) throw new ApiError(409, "That space key is already in use in this organization.");
  await transaction.insert(spaceMember).values({ workspaceId, projectId: created.id, userId, role: "admin" });
  await transaction.insert(status).values([
    { projectId: created.id, name: "To Do", category: "todo", position: 1 },
    { projectId: created.id, name: "In Progress", category: "in_progress", position: 2 },
    { projectId: created.id, name: "Done", category: "done", position: 3 },
  ]);
  return created;
}

export function updateProject(userId: string, projectId: string, input: z.infer<typeof projectUpdate>) {
  return getDatabase().transaction(async (transaction) => {
    const access = await lockProject(userId, projectId, transaction, true, true);
    const [updated] = await transaction.update(project).set({
      name: input.name ?? access.name,
      description: input.description ?? access.description,
      archivedAt: input.archived === undefined ? access.archivedAt : input.archived ? new Date() : null,
    }).where(eq(project.id, projectId)).returning(projectColumns);
    return updated;
  });
}

export function deleteProject(userId: string, projectId: string, name: string) {
  return getDatabase().transaction(async (tx) => {
    const access = await lockProject(userId, projectId, tx, true, true);
    if (name !== access.name) throw new ApiError(409, "Enter the current space name to confirm.");
    await tx.delete(project).where(eq(project.id, projectId));
  });
}

export function listStatuses(projectId: string, db: Queryable = getDatabase()) {
  return db.select({ id: status.id, name: status.name, category: status.category, position: status.position })
    .from(status).where(eq(status.projectId, projectId)).orderBy(asc(status.position), asc(status.id));
}

export async function spaceMemberCounts(projectId: string, userId: string) {
  const [counts] = await getDatabase().select({
    members: sql<number>`count(*)`.mapWith(Number),
    otherAdmins: sql<number>`count(*) filter (where ${spaceMember.role} = 'admin' and ${spaceMember.userId} <> ${userId})`.mapWith(Number),
  }).from(spaceMember).where(eq(spaceMember.projectId, projectId));
  return counts;
}

export const assigneeSearch = z.object({ query: z.string().trim().max(100).default(""), excludeCurrent: z.literal("1").optional() });

export async function searchAssignees(userId: string, projectId: string, input: z.infer<typeof assigneeSearch>) {
  await projectAccess(userId, projectId);
  const query = input.query.replace(/[\\%_]/g, "\\$&");
  const prefix = `${query}%`;
  const contains = `%${query}%`;
  return getDatabase().select({ id: user.id, name: user.name }).from(spaceMember)
    .innerJoin(user, eq(spaceMember.userId, user.id))
    .where(and(eq(spaceMember.projectId, projectId), input.excludeCurrent ? ne(user.id, userId) : undefined,
      query ? or(ilike(user.name, contains), ilike(user.username, contains)) : undefined))
    .orderBy(sql`case when ${user.name} ilike ${prefix} or ${user.username} ilike ${prefix} then 0 else 1 end`, asc(user.name), asc(user.id))
    .limit(5);
}

export const spaceMemberInput = z.object({
  userId: z.string().min(1).max(128),
  role: z.enum(["admin", "member"]).nullable(),
}).strict();

export const memberListInput = z.object({ query: z.string().trim().max(100).default(""), page: z.coerce.number().int().min(1).max(100000).default(1) });
export const memberPageSize = 50;

export async function readSpacePeople(userId: string, projectId: string, { query, page }: z.infer<typeof memberListInput> = { query: "", page: 1 }) {
  await projectAccess(userId, projectId);
  const match = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
  const rows = await getDatabase().select({ id: user.id, name: user.name, role: spaceMember.role }).from(spaceMember)
    .innerJoin(user, eq(spaceMember.userId, user.id)).where(and(eq(spaceMember.projectId, projectId),
      query ? or(ilike(user.name, match), ilike(user.username, match)) : undefined))
    .orderBy(asc(user.name), asc(user.id)).limit(memberPageSize + 1).offset((page - 1) * memberPageSize);
  return { members: rows.slice(0, memberPageSize), hasNext: rows.length > memberPageSize };
}

export async function keepSpaceAdmin(tx: Transaction, projectId: string, userId: string) {
  const [target] = await tx.select({ role: spaceMember.role }).from(spaceMember)
    .where(and(eq(spaceMember.projectId, projectId), eq(spaceMember.userId, userId)));
  if (target?.role !== "admin") return;
  const [other] = await tx.select({ id: spaceMember.userId }).from(spaceMember)
    .where(and(eq(spaceMember.projectId, projectId), ne(spaceMember.userId, userId), eq(spaceMember.role, "admin"))).limit(1);
  if (!other) throw new ApiError(409, "Make someone else a space admin first.");
}

async function removeSpaceMember(tx: Transaction, projectId: string, userId: string) {
  await keepSpaceAdmin(tx, projectId, userId);
  await tx.delete(spaceMember).where(and(eq(spaceMember.projectId, projectId), eq(spaceMember.userId, userId)));
  await tx.update(issue).set({ assigneeId: null, updatedAt: new Date() })
    .where(and(eq(issue.projectId, projectId), eq(issue.assigneeId, userId)));
}

export function leaveSpace(userId: string, projectId: string) {
  if (userId === demoUserId) throw new ApiError(403, demoAccountLocked);
  return getDatabase().transaction(async (tx) => {
    const initial = await projectAccess(userId, projectId, tx);
    await tx.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, initial.workspaceId)).for("update");
    await tx.select({ id: project.id }).from(project).where(eq(project.id, projectId)).for("update");
    await projectAccess(userId, projectId, tx);
    await removeSpaceMember(tx, projectId, userId);
  });
}

export function addSpaceMember(actorId: string, projectId: string, email: string) {
  return getDatabase().transaction(async (tx) => {
    const initial = await projectAccess(actorId, projectId, tx);
    await tx.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, initial.workspaceId)).for("update");
    const { workspaceId } = await lockProject(actorId, projectId, tx, true);
    const [account] = await tx.select({ id: membership.userId }).from(membership)
      .innerJoin(user, eq(user.id, membership.userId))
      .where(and(eq(membership.workspaceId, workspaceId), sql`lower(${user.email}) = ${email}`)).limit(1);
    if (!account) throw new ApiError(404, "No organization member found for that email. Add their Sprintler account in Members first.");
    const [added] = await tx.insert(spaceMember).values({ workspaceId, projectId, userId: account.id, role: "member" })
      .onConflictDoNothing({ target: [spaceMember.projectId, spaceMember.userId] }).returning({ id: spaceMember.userId });
    if (!added) throw new ApiError(409, "This account already has access to the space.");
  });
}

export async function changeSpaceMember(actorId: string, projectId: string, { userId, role }: z.infer<typeof spaceMemberInput>) {
  return getDatabase().transaction(async (tx) => {
    const initial = await projectAccess(actorId, projectId, tx);
    await tx.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, initial.workspaceId)).for("update");
    const access = await lockProject(actorId, projectId, tx, true, true);
    if (actorId === userId) throw new ApiError(400, "Ask another space admin to change your access.");
    if (role) {
      const [member] = await tx.select({ id: membership.userId }).from(membership)
        .where(and(eq(membership.workspaceId, access.workspaceId), eq(membership.userId, userId)));
      if (!member) throw new ApiError(404, "Organization member not found.");
      if (role !== "admin") await keepSpaceAdmin(tx, projectId, userId);
      await tx.insert(spaceMember).values({ workspaceId: access.workspaceId, projectId, userId, role })
        .onConflictDoUpdate({ target: [spaceMember.projectId, spaceMember.userId], set: { role } });
    } else {
      await removeSpaceMember(tx, projectId, userId);
    }
  });
}

export function changeColumn(
  userId: string,
  projectId: string,
  change: { kind: "create"; input: z.infer<typeof columnInput> }
    | { kind: "update"; id: string; input: z.infer<typeof columnUpdate> }
    | { kind: "delete"; id: string },
) {
  return getDatabase().transaction(async (transaction) => {
    await lockProject(userId, projectId, transaction, true);
    const columns = await listStatuses(projectId, transaction);
    if (change.kind === "create") {
      if (columns.length >= 16) throw new ApiError(409, "A board can have up to 16 columns.");
      await transaction.insert(status).values({
        ...change.input, projectId, position: (columns.at(-1)?.position ?? 0) + 1,
      });
      return listStatuses(projectId, transaction);
    }

    const index = columns.findIndex((column) => column.id === change.id);
    if (index === -1) throw new ApiError(404, "Column not found.");
    const current = columns[index];
    const changesCategory = change.kind === "delete" || (change.input.category && change.input.category !== current.category);
    if (changesCategory && current.category !== "in_progress" && columns.filter((column) => column.category === current.category).length === 1) {
      throw new ApiError(409, "Keep at least one To Do column and one Done column.");
    }

    if (change.kind === "delete") {
      const [occupied] = await transaction.select({ exists: sql<number>`1` }).from(issue)
        .where(and(eq(issue.projectId, projectId), eq(issue.statusId, current.id))).limit(1);
      if (occupied) throw new ApiError(409, "Move all issues out of this column first.");
      await transaction.delete(status).where(eq(status.id, current.id));
    } else {
      const neighbor = change.input.direction === "up" ? columns[index - 1]
        : change.input.direction === "down" ? columns[index + 1] : undefined;
      await transaction.update(status).set({
        name: change.input.name ?? current.name,
        category: change.input.category ?? current.category,
        position: neighbor?.position ?? current.position,
      }).where(eq(status.id, current.id));
      if (neighbor) {
        await transaction.update(status).set({ position: current.position }).where(eq(status.id, neighbor.id));
      }
    }
    return listStatuses(projectId, transaction);
  });
}
