import "server-only";

import { and, asc, eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { z } from "zod";
import { demoUserId } from "@/lib/demo-account";
import { lastOrganizationCookie, reservedOrganizationSlug, slugMaxLength, slugPattern, suggestSlug, validSlug } from "@/lib/organization-paths";
import { ApiError } from "./api";
import { getDatabase } from "./db";
import { membership, workspace, workspaceUrl } from "./db/schema";
import { insertProject, projectInput } from "./projects";

const workspaceFields = { id: workspace.id, name: workspace.name, slug: workspace.slug, role: membership.role };
const workspaceIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function accessibleWorkspaces(userId: string) {
  return getDatabase()
    .select(workspaceFields)
    .from(workspace)
    .innerJoin(membership, and(eq(workspace.id, membership.workspaceId), eq(membership.userId, userId)));
}

export function listWorkspaces(userId: string) {
  return accessibleWorkspaces(userId).orderBy(asc(workspace.name), asc(workspace.id));
}

export async function preferredOrganization(userId: string) {
  const [workspaces, browserCookies] = await Promise.all([listWorkspaces(userId), cookies()]);
  const last = browserCookies.get(lastOrganizationCookie)?.value;
  return workspaces.find(({ id }) => id === last) ?? workspaces.at(0);
}

export async function findWorkspace(userId: string, id: string) {
  if (!workspaceIdPattern.test(id)) return undefined;

  const [result] = await accessibleWorkspaces(userId).where(eq(workspace.id, id)).limit(1);
  return result;
}

export async function findOrganization(userId: string, slug: string) {
  if (!validSlug(slug) || reservedOrganizationSlug(slug)) return undefined;
  const [result] = await accessibleWorkspaces(userId)
    .innerJoin(workspaceUrl, and(eq(workspaceUrl.workspaceId, workspace.id), eq(workspaceUrl.slug, slug))).limit(1);
  return result;
}

export const organizationSlugInput = z.string().trim().toLowerCase().max(slugMaxLength)
  .regex(slugPattern, "Use letters, numbers, and hyphens in the organization URL.")
  .refine((slug) => !reservedOrganizationSlug(slug), "Choose a different organization URL.");

export function handleOrganizationSlugConflict(error: unknown): never {
  const cause = error instanceof Error && error.cause ? error.cause : error;
  if (cause && typeof cause === "object" && "constraint" in cause &&
      (cause.constraint === "workspace_slug_idx" || cause.constraint === "workspace_url_pkey")) {
    throw new ApiError(409, "That organization URL is already in use.");
  }
  throw error;
}

export const organizationInput = z.object({
  name: z.string().trim().min(1, "Enter an organization name.").max(80),
  slug: organizationSlugInput.optional(),
  firstSpace: projectInput.optional(),
}).strict();

export function createWorkspace(userId: string, input: z.infer<typeof organizationInput>) {
  if (userId === demoUserId) throw new ApiError(403, "The shared demo account can only use the sample organization.");
  const { name, firstSpace } = input;
  const slug = input.slug ?? suggestSlug(name);
  if (!validSlug(slug) || reservedOrganizationSlug(slug)) throw new ApiError(400, "Choose a different organization URL.");
  return getDatabase().transaction(async (transaction) => {
    const [created] = await transaction.insert(workspace).values({ name, slug })
      .onConflictDoNothing({ target: workspace.slug }).returning({
      id: workspace.id,
      name: workspace.name,
      slug: workspace.slug,
    });
    if (!created) throw new ApiError(409, "That organization URL is already in use.");
    await transaction.insert(membership).values({
      workspaceId: created.id,
      userId,
      role: "owner",
    });
    const space = firstSpace ? await insertProject(transaction, userId, created.id, firstSpace) : undefined;
    return { workspace: { ...created, role: "owner" as const }, space };
  }).catch(handleOrganizationSlugConflict);
}
