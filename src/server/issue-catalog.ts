import "server-only";

import { and, asc, eq, ilike, inArray, isNotNull, isNull, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import { isActiveIssueType, issueTypeColors, issueTypeIcons, starterIssueTypes, type IssueType, type IssueTypeDefinition } from "@/lib/issue-catalog";
import { issueTypes } from "@/lib/project-types";
import { ApiError, idSchema } from "./api";
import { billingAccess, requireWorkspaceWrite } from "./billing";
import { getDatabase } from "./db";
import { customIssueType, issueTemplate, starterIssueTypeSetting, workspace } from "./db/schema";
import { lockProject, projectAccess, requireAdmin, workspaceAccess, type Database, type Transaction } from "./projects";

export const issueTypeKeySchema = z.union([z.enum(issueTypes), idSchema.transform((id) => id.toLowerCase())]);
export const issueTypeInput = z.strictObject({
  name: z.string().trim().min(1, "Enter a name.").max(60),
  color: z.enum(issueTypeColors.map((item) => item.value)),
  icon: z.enum(issueTypeIcons.map((item) => item.value)).default("check"),
  description: z.string().trim().max(300).default(""),
});
export const archiveCatalogEntry = z.strictObject({ archived: z.boolean() });

function listCustomTypes(workspaceId: string, db: Database | Transaction, projectIds?: string[]) {
  return db.select().from(customIssueType).where(and(eq(customIssueType.workspaceId, workspaceId),
    projectIds ? inArray(customIssueType.projectId, projectIds) : isNull(customIssueType.projectId)))
    .orderBy(asc(sql`lower(${customIssueType.name})`), asc(customIssueType.id));
}

export function listSpaceIssueTypes(workspaceId: string, projectIds: string[], db: Database | Transaction = getDatabase()) {
  return projectIds.length ? listCustomTypes(workspaceId, db, projectIds) : Promise.resolve([]);
}

export async function listProjectIssueTypes(workspaceId: string, projectId: string, db: Database | Transaction = getDatabase()) {
  const [organization, local] = await Promise.all([
    listOrganizationIssueTypes(workspaceId, db), listSpaceIssueTypes(workspaceId, [projectId], db),
  ]);
  return [...local, ...organization];
}

export async function listOrganizationIssueTypes(workspaceId: string, db: Database | Transaction = getDatabase()): Promise<IssueTypeDefinition[]> {
  const [starters, custom] = await Promise.all([organizationStarters(workspaceId, db), listCustomTypes(workspaceId, db)]);
  return [...starters, ...custom];
}

async function organizationStarters(workspaceId: string, db: Database | Transaction) {
  const settings = await db.select().from(starterIssueTypeSetting).where(eq(starterIssueTypeSetting.workspaceId, workspaceId));
  return starterIssueTypes.map((type) => ({ ...type, ...settings.find((setting) => setting.typeKey === type.id) }));
}

export async function labelsById(workspaceId: string, projectIds: string[], ids: string[], db: Database | Transaction = getDatabase()): Promise<IssueTypeDefinition[]> {
  const keys = new Set(ids);
  const customIds = [...keys].filter((id) => idSchema.safeParse(id).success);
  const [starters, custom] = await Promise.all([
    starterIssueTypes.some(({ id }) => keys.has(id)) ? organizationStarters(workspaceId, db) : [],
    customIds.length ? db.select().from(customIssueType).where(and(eq(customIssueType.workspaceId, workspaceId),
      or(isNull(customIssueType.projectId), inArray(customIssueType.projectId, projectIds)), sql`${customIssueType.id} = any(${sql.param(customIds)}::uuid[])`)) : [],
  ]);
  return [...starters.filter(({ id }) => keys.has(id)), ...custom];
}

export function assignedLabels<Row extends { labelIds: string[] }>(rows: Row[], labels: IssueTypeDefinition[], projectId: string) {
  const byId = new Map(labels.filter((label) => !label.projectId || label.projectId === projectId).map((label) => [label.id, label]));
  return rows.map((row) => ({
    ...row,
    labels: row.labelIds.flatMap((id) => {
      const label = byId.get(id);
      return label ? [label] : [];
    }),
  }));
}

export const labelSearchInput = z.object({ q: z.string().trim().max(100).default("") });

export async function searchLabels(userId: string, projectId: string, query: string) {
  const { workspaceId } = await projectAccess(userId, projectId);
  const db = getDatabase();
  const escaped = query.replace(/[\\%_]/g, "\\$&");
  const prefix = escaped + "%";
  const [starters, custom] = await Promise.all([
    organizationStarters(workspaceId, db),
    db.select().from(customIssueType).where(and(eq(customIssueType.workspaceId, workspaceId),
      or(isNull(customIssueType.projectId), eq(customIssueType.projectId, projectId)),
      isNull(customIssueType.archivedAt), isNull(customIssueType.deletedAt),
      query ? ilike(customIssueType.name, "%" + escaped + "%") : undefined))
      .orderBy(asc(sql`case when ${customIssueType.name} ilike ${prefix} then 0 else 1 end`), asc(sql`lower(${customIssueType.name})`), asc(customIssueType.id)).limit(10),
  ]);
  const search = query.toLowerCase();
  const priority = (name: string) => name.toLowerCase().startsWith(search) ? 0 : 1;
  const builtIn = starters.filter((item) => isActiveIssueType(item) && item.name.toLowerCase().includes(search));
  return [...builtIn, ...custom].sort((a, b) => priority(a.name) - priority(b.name) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id)).slice(0, 10);
}

// Keep retired template definitions available in organization exports.
export function listLegacyTemplates(workspaceId: string, db: Database | Transaction = getDatabase()) {
  return db.select().from(issueTemplate)
    .where(eq(issueTemplate.workspaceId, workspaceId))
    .orderBy(asc(sql`lower(${issueTemplate.name})`), asc(issueTemplate.id));
}

export const catalogPageInput = labelSearchInput.extend({
  archived: z.literal("1").optional(),
  page: z.coerce.number().int().positive().max(100_000).default(1),
});
type CatalogPage = z.infer<typeof catalogPageInput>;

async function catalogPage(workspaceId: string, input: CatalogPage, projectId?: string) {
  const db = getDatabase();
  const size = 50;
  const offset = (input.page - 1) * size;
  const starters = projectId ? [] : (await organizationStarters(workspaceId, db)).filter((item) =>
    !item.deletedAt && Boolean(item.archivedAt) === Boolean(input.archived) && item.name.toLowerCase().includes(input.q.toLowerCase()));
  const first = starters.slice(offset, offset + size);
  const pattern = "%" + input.q.replace(/[\\%_]/g, "\\$&") + "%";
  const custom = await db.select().from(customIssueType).where(and(
    eq(customIssueType.workspaceId, workspaceId), projectId ? eq(customIssueType.projectId, projectId) : isNull(customIssueType.projectId),
    isNull(customIssueType.deletedAt), input.archived ? isNotNull(customIssueType.archivedAt) : isNull(customIssueType.archivedAt),
    input.q ? ilike(customIssueType.name, pattern) : undefined,
  )).orderBy(asc(sql`lower(${customIssueType.name})`), asc(customIssueType.id)).limit(size + 1 - first.length)
    .offset(Math.max(0, offset - starters.length));
  const rows = [...first, ...custom];
  return { types: rows.slice(0, size), hasNext: rows.length > size };
}

export function activeSpaceLabelCount(workspaceId: string, projectId: string) {
  return getDatabase().$count(customIssueType, and(eq(customIssueType.workspaceId, workspaceId), eq(customIssueType.projectId, projectId),
    isNull(customIssueType.archivedAt), isNull(customIssueType.deletedAt)));
}

export async function readCatalog(userId: string, workspaceId: string, input: CatalogPage) {
  const access = await workspaceAccess(userId, workspaceId);
  const billing = await billingAccess(workspaceId);
  const page = billing.canReadProjects ? await catalogPage(workspaceId, input) : { types: [], hasNext: false };
  return { ...page, available: billing.canReadProjects, canManage: access.role !== "member" && billing.canWrite };
}

export async function readSpaceCatalog(userId: string, projectId: string, input: CatalogPage) {
  const access = await projectAccess(userId, projectId);
  const billing = await billingAccess(access.workspaceId);
  const page = billing.canReadProjects ? await catalogPage(access.workspaceId, input, projectId) : { types: [], hasNext: false };
  return { ...page, available: billing.canReadProjects, canManage: access.role === "admin" && !access.archivedAt && billing.canWrite };
}

export async function activeIssueType(tx: Transaction, workspaceId: string, projectId: string, id: string) {
  const starter = starterIssueTypes.find((type) => type.id === id);
  if (starter) {
    const [setting] = await tx.select().from(starterIssueTypeSetting)
      .where(and(eq(starterIssueTypeSetting.workspaceId, workspaceId), eq(starterIssueTypeSetting.typeKey, starter.baseType)))
      .for("share");
    if (!setting || isActiveIssueType({ ...starter, ...setting })) return { ...starter, ...setting };
  } else {
    const [type] = await tx.select().from(customIssueType)
      .where(and(eq(customIssueType.id, id), eq(customIssueType.workspaceId, workspaceId),
        or(isNull(customIssueType.projectId), eq(customIssueType.projectId, projectId)),
        isNull(customIssueType.archivedAt), isNull(customIssueType.deletedAt)))
      .for("share");
    if (type) return type;
  }
  throw new ApiError(400, "Choose an active label available in this space.");
}

type IssueTypeInput = z.infer<typeof issueTypeInput>;
type Change = { input: IssueTypeInput } | { id: string; input: IssueTypeInput | { archived: boolean } | { deleted: true } };

function existingStarter(type: IssueType, workspaceId: string, { name, description, icon, color, archivedAt, deletedAt }: IssueTypeDefinition) {
  return { workspaceId, typeKey: type, name, description, icon, color,
    archivedAt: archivedAt ? new Date(archivedAt) : null, deletedAt: deletedAt ? new Date(deletedAt) : null };
}

export function changeIssueType(userId: string, workspaceId: string, change: Change) {
  return getDatabase().transaction(async (tx) => {
    requireAdmin((await workspaceAccess(userId, workspaceId, tx)).role);
    await requireWorkspaceWrite(workspaceId, tx);
    // Starter names and custom names share one namespace.
    await tx.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, workspaceId)).for("update");
    await changeCatalogEntry(tx, workspaceId, change);
  });
}

export function changeSpaceIssueType(userId: string, projectId: string, change: Change) {
  return getDatabase().transaction(async (tx) => {
    const initial = await projectAccess(userId, projectId, tx);
    // Organization deletion locks the organization before locking its spaces.
    await tx.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, initial.workspaceId)).for("key share");
    const { workspaceId } = await lockProject(userId, projectId, tx, true);
    await changeCatalogEntry(tx, workspaceId, change, projectId);
  });
}

async function changeCatalogEntry(tx: Transaction, workspaceId: string, change: Change, projectId?: string) {
  const id = "id" in change ? change.id : undefined;
  const input = change.input;
  const starters = projectId ? [] : await organizationStarters(workspaceId, tx);
  const customScope = and(eq(customIssueType.workspaceId, workspaceId), isNull(customIssueType.deletedAt),
    projectId ? eq(customIssueType.projectId, projectId) : isNull(customIssueType.projectId));
  const starter = starters.find((item) => item.id === id && !item.deletedAt);
  const [custom] = !starter && id && idSchema.safeParse(id).success
    ? await tx.select().from(customIssueType).where(and(customScope, eq(customIssueType.id, id))).limit(1) : [];
  const current = starter ?? custom;
  if (id && !current) throw new ApiError(404, "Label not found.");
  if ("name" in input) {
    const name = input.name.toLowerCase();
    const matchingStarter = starters.some((item) => !item.deletedAt && item.id !== id && item.name.toLowerCase() === name);
    const [matchingCustom] = matchingStarter ? [] : await tx.select({ id: customIssueType.id }).from(customIssueType)
      .where(and(customScope, sql`lower(${customIssueType.name}) = ${name}`, custom ? ne(customIssueType.id, custom.id) : undefined)).limit(1);
    if (matchingStarter || matchingCustom) throw new ApiError(409, projectId ? "This name is already in use in this space." : "This name is already in use in this organization.");
  }
  if (!current) {
    if ("name" in input) await tx.insert(customIssueType).values({ ...input, workspaceId, projectId, baseType: "task" });
    return;
  }
  const patch = "deleted" in input ? { deletedAt: new Date() }
    : "archived" in input ? { archivedAt: input.archived ? new Date() : null } : input;
  if (current.id === current.baseType) {
    await tx.insert(starterIssueTypeSetting).values({ ...existingStarter(current.baseType, workspaceId, current), ...patch })
      .onConflictDoUpdate({ target: [starterIssueTypeSetting.workspaceId, starterIssueTypeSetting.typeKey], set: patch });
  } else {
    await tx.update(customIssueType).set(patch).where(eq(customIssueType.id, current.id));
  }
}
