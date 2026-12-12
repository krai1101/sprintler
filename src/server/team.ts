import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { and, asc, desc, eq, ilike, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { demoAccountLocked, demoUserId } from "@/lib/demo-account";
import { accountEmailSchema, ApiError } from "./api";
import { billingAccess, prepareBillingForWorkspaceDeletion, requireWorkspaceWrite } from "./billing";
import { getDatabase } from "./db";
import { invitation, issue, membership, project, spaceMember, user, workspace } from "./db/schema";
import { emailConfigured, publicOrigin, sendEmail } from "./email";
import { keepSpaceAdmin, memberListInput, memberPageSize, requireAdmin, spaceVisibility, workspaceAccess, type Transaction } from "./projects";
import { handleOrganizationSlugConflict, organizationSlugInput } from "./workspaces";

export const organizationMemberInput = z.object({
  email: accountEmailSchema,
  role: z.enum(["member", "admin"]).default("member"),
  authorizeSeat: z.boolean().default(false),
}).strict();
export const inviteInput = organizationMemberInput;

export const acceptInput = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) }).strict();
export const updateWorkspaceDetailsInput = z.strictObject({
  name: z.string().trim().min(1).max(80).optional(),
  slug: organizationSlugInput.optional(),
}).refine(({ name, slug }) => name !== undefined || slug !== undefined, "Enter a name or URL to update.");
export const deleteWorkspaceInput = z.strictObject({ name: z.string().trim().min(1).max(80) });
export const memberChange = z.object({ role: z.enum(["member", "admin", "owner"]) }).strict();

const digest = (token: string) => createHash("sha256").update(token).digest("hex");

export async function lockWorkspace(tx: Transaction, workspaceId: string) {
  const [record] = await tx.select().from(workspace).where(eq(workspace.id, workspaceId)).for("update");
  if (!record) throw new ApiError(404, "Workspace not found.");
  return record;
}

export const teamDirectoryInput = memberListInput.extend({
  query: z.string().trim().max(254).default(""),
  role: z.enum(["owner", "admin", "member"]).optional(),
  order: z.enum(["asc", "desc"]).default("asc"),
  summary: z.literal("1").optional(),
});

export async function readTeam(userId: string, workspaceId: string, input: z.infer<typeof teamDirectoryInput>) {
  const access = await workspaceAccess(userId, workspaceId);
  const billing = await billingAccess(workspaceId);
  const db = getDatabase();
  const match = `%${input.query.replace(/[\\%_]/g, "\\$&")}%`;
  const order = input.order === "asc" ? asc : desc;
  const offset = (input.page - 1) * memberPageSize;
  const visibleSpaces = db.select({ id: project.id }).from(project)
    .where(and(eq(project.workspaceId, workspaceId), isNull(project.archivedAt), spaceVisibility(userId, db)));
  const members = input.summary ? [] : await db.select({
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: membership.role,
    joinedAt: membership.createdAt,
    sharedSpaces: db.$count(spaceMember, and(eq(spaceMember.userId, user.id), inArray(spaceMember.projectId, visibleSpaces))),
  })
    .from(membership).innerJoin(user, eq(membership.userId, user.id))
    .where(and(eq(membership.workspaceId, workspaceId), input.role ? eq(membership.role, input.role) : undefined,
      input.query ? or(ilike(user.name, match), ilike(user.username, match), access.role !== "member" ? ilike(user.email, match) : undefined) : undefined))
    .orderBy(order(user.name), order(user.id)).limit(memberPageSize + 1).offset(offset);
  const invites = !input.summary && access.role !== "member" && input.role !== "owner" ? await db.select({
    id: invitation.id, email: invitation.email, role: invitation.role, expiresAt: invitation.expiresAt,
  }).from(invitation)
    .where(and(eq(invitation.workspaceId, workspaceId), isNull(invitation.acceptedAt), isNull(invitation.revokedAt),
      input.role ? eq(invitation.role, input.role) : undefined, input.query ? ilike(invitation.email, match) : undefined))
    .orderBy(order(invitation.email), order(invitation.id)).limit(memberPageSize + 1).offset(offset) : [];
  return { workspace: access, members: members.slice(0, memberPageSize).map((member) => ({
    ...member, email: access.role === "member" ? undefined : member.email,
  })), invites: invites.slice(0, memberPageSize), membersHaveNext: members.length > memberPageSize, invitesHaveNext: invites.length > memberPageSize,
    selfId: userId, canWrite: billing.canWrite, billingState: billing.state };
}

export function updateWorkspaceDetails(userId: string, workspaceId: string, fields: z.infer<typeof updateWorkspaceDetailsInput>) {
  return getDatabase().transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const access = await workspaceAccess(userId, workspaceId, tx);
    requireAdmin(access.role);
    await requireWorkspaceWrite(workspaceId, tx);
    const [updated] = await tx.update(workspace).set(fields).where(eq(workspace.id, workspaceId))
      .returning({ name: workspace.name, slug: workspace.slug });
    return { ...access, ...updated };
  }).catch(handleOrganizationSlugConflict);
}

export function deleteWorkspace(userId: string, workspaceId: string, name: string) {
  return getDatabase().transaction(async (tx) => {
    // The same lock protects ownership transfers and new checkouts.
    const record = await lockWorkspace(tx, workspaceId);
    const access = await workspaceAccess(userId, workspaceId, tx);
    if (access.role !== "owner") throw new ApiError(403, "Only the organization owner can delete it.");
    if (record.name !== name) throw new ApiError(400, "Enter the organization’s exact name to confirm deletion.");
    await prepareBillingForWorkspaceDeletion(tx, workspaceId);
    await tx.select({ id: project.id }).from(project).where(eq(project.workspaceId, workspaceId)).orderBy(asc(project.id)).for("update");
    await tx.delete(workspace).where(eq(workspace.id, workspaceId));
  });
}

export function addOrganizationMember(userId: string, workspaceId: string, input: z.infer<typeof organizationMemberInput>) {
  return getDatabase().transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const { role } = await workspaceAccess(userId, workspaceId, tx);
    requireAdmin(role);
    const billing = await billingAccess(workspaceId, tx);
    if (!billing.canWrite) throw new ApiError(402, "This workspace is read-only. Ask the owner to manage billing.");
    if (billing.current?.checkoutSessionId && !["active", "past_due"].includes(billing.state)) {
      throw new ApiError(409, "Wait for checkout to finish before adding a member.");
    }
    if (["active", "past_due"].includes(billing.state) && (role !== "owner" || !input.authorizeSeat)) {
      throw new ApiError(403, "Only the owner can authorize another paid seat.");
    }
    if (input.role === "admin" && role !== "owner") throw new ApiError(403, "Only the organization owner can add an admin.");

    const [account] = await tx.select({ id: user.id, verified: user.emailVerified }).from(user)
      .where(sql`lower(${user.email}) = ${input.email}`).limit(1).for("share");
    if (!account) throw new ApiError(404, "No Sprintler account found for that email address.");
    if (emailConfigured() && !account.verified) throw new ApiError(409, "This account needs to verify its email address first.");

    const [added] = await tx.insert(membership).values({ workspaceId, userId: account.id, role: input.role })
      .onConflictDoNothing({ target: [membership.workspaceId, membership.userId] }).returning({ id: membership.userId });
    if (!added) throw new ApiError(409, "This account is already a member of the organization.");
    await tx.update(invitation).set({ revokedAt: new Date() })
      .where(and(eq(invitation.workspaceId, workspaceId), eq(invitation.email, input.email),
        isNull(invitation.acceptedAt), isNull(invitation.revokedAt)));
  });
}

export async function createInvite(userId: string, workspaceId: string, input: z.infer<typeof inviteInput>) {
  const configured = emailConfigured();
  if (!configured && process.env.NODE_ENV === "production") throw new ApiError(503, "Invitation email is not configured.");
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 7 * 86_400_000);

  const { invite, name } = await getDatabase().transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const access = await workspaceAccess(userId, workspaceId, tx);
    requireAdmin(access.role);
    const billing = await billingAccess(workspaceId, tx);
    if (!billing.canWrite) throw new ApiError(402, "This workspace is read-only. Ask the owner to manage billing.");
    if (["active", "past_due"].includes(billing.state) && (access.role !== "owner" || !input.authorizeSeat)) {
      throw new ApiError(403, "The workspace owner must authorize billing for this seat.");
    }
    if (input.role === "admin" && access.role !== "owner") throw new ApiError(403, "Only the workspace owner can invite an admin.");
    const [member] = await tx.select({ id: user.id }).from(membership).innerJoin(user, eq(membership.userId, user.id))
      .where(and(eq(membership.workspaceId, workspaceId), sql`lower(${user.email}) = ${input.email}`)).limit(1);
    if (member) throw new ApiError(409, "That person is already a member.");
    await tx.update(invitation).set({ revokedAt: new Date() })
      .where(and(eq(invitation.workspaceId, workspaceId), eq(invitation.email, input.email), isNull(invitation.acceptedAt), isNull(invitation.revokedAt)));
    const [invite] = await tx.insert(invitation).values({
      workspaceId, email: input.email, role: input.role, expiresAt, createdBy: userId, tokenHash: digest(token),
      seatAuthorized: access.role === "owner" && input.authorizeSeat,
    }).returning({ id: invitation.id, email: invitation.email, role: invitation.role, expiresAt: invitation.expiresAt });
    return { invite, name: access.name };
  });

  const url = publicOrigin() + "/invite/" + token;
  if (!configured) return { invite, developmentLink: url };
  try {
    await sendEmail(input.email, "You’re invited to Sprintler", "Join " + name + " on Sprintler:\n\n" + url + "\n\nThis invitation expires in 7 days.");
  } catch {
    await getDatabase().update(invitation).set({ revokedAt: new Date() }).where(eq(invitation.id, invite.id));
    throw new ApiError(502, "Could not send the invitation email. Try again.");
  }
  return { invite };
}

export function revokeInvite(userId: string, workspaceId: string, inviteId: string) {
  return getDatabase().transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const access = await workspaceAccess(userId, workspaceId, tx);
    requireAdmin(access.role);
    const [revoked] = await tx.update(invitation).set({ revokedAt: new Date() })
      .where(and(eq(invitation.id, inviteId), eq(invitation.workspaceId, workspaceId),
        isNull(invitation.acceptedAt), isNull(invitation.revokedAt),
        access.role === "owner" ? undefined : eq(invitation.role, "member")))
      .returning({ id: invitation.id });
    if (!revoked) throw new ApiError(404, "Invitation not found.");
  });
}

export async function acceptInvite(person: { id: string; email: string; emailVerified: boolean }, token: string) {
  if (emailConfigured() && !person.emailVerified) throw new ApiError(403, "Verify your email before accepting this invitation.");
  const db = getDatabase();
  const hash = digest(token);
  const [candidate] = await db.select({ workspaceId: invitation.workspaceId }).from(invitation).where(eq(invitation.tokenHash, hash));
  if (!candidate) throw new ApiError(404, "Invitation is invalid or expired.");

  return db.transaction(async (tx) => {
    await lockWorkspace(tx, candidate.workspaceId);
    const [record] = await tx.select().from(invitation).where(eq(invitation.tokenHash, hash));
    if (!record || record.revokedAt || record.expiresAt.getTime() <= Date.now()) {
      throw new ApiError(404, "Invitation is invalid or expired.");
    }
    if (record.email !== person.email.toLowerCase()) throw new ApiError(403, "Sign in with the email address that received this invitation.");
    if (record.acceptedAt) {
      const organization = await workspaceAccess(person.id, record.workspaceId, tx);
      return { workspaceId: record.workspaceId, organizationSlug: organization.slug };
    }
    const billing = await billingAccess(record.workspaceId, tx);
    if (!billing.canWrite) throw new ApiError(402, "This workspace is read-only. Ask the owner to manage billing.");
    if ((["active", "past_due"].includes(billing.state) || billing.current?.checkoutSessionId) && !record.seatAuthorized) {
      throw new ApiError(409, "Ask the workspace owner to send a new invitation with seat billing confirmed.");
    }
    await tx.insert(membership).values({
      userId: person.id, workspaceId: record.workspaceId, role: record.role,
    }).onConflictDoNothing({ target: [membership.workspaceId, membership.userId] });
    await tx.update(invitation).set({ acceptedAt: new Date() }).where(eq(invitation.id, record.id));
    const organization = await workspaceAccess(person.id, record.workspaceId, tx);
    return { workspaceId: record.workspaceId, organizationSlug: organization.slug };
  });
}

export async function changeMember(userId: string, workspaceId: string, memberId: string, role?: z.infer<typeof memberChange>["role"]) {
  if (!role && userId === memberId) throw new ApiError(400, "Ask another workspace admin to remove your membership.");
  return getDatabase().transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const access = await workspaceAccess(userId, workspaceId, tx);
    requireAdmin(access.role);
    if (role) await requireWorkspaceWrite(workspaceId, tx);
    const scope = and(eq(membership.workspaceId, workspaceId), eq(membership.userId, memberId));
    const [target] = await tx.select({ role: membership.role }).from(membership).where(scope);
    if (!target) throw new ApiError(404, "Member not found.");
    if (target.role === "owner") throw new ApiError(409, "Transfer ownership before changing the owner's membership.");
    if (access.role !== "owner" && (target.role !== "member" || role && role !== "member")) {
      throw new ApiError(403, "Only the workspace owner can manage admins.");
    }
    if (role === "owner") {
      await tx.update(membership).set({ role: "admin" })
        .where(and(eq(membership.workspaceId, workspaceId), eq(membership.userId, userId)));
    }
    if (role) {
      await tx.update(membership).set({ role }).where(scope);
    } else {
      await removeMembership(tx, workspaceId, memberId);
    }
  });
}

async function removeMembership(tx: Transaction, workspaceId: string, memberId: string) {
  const administered = await tx.select({ id: spaceMember.projectId }).from(spaceMember)
    .where(and(eq(spaceMember.workspaceId, workspaceId), eq(spaceMember.userId, memberId), eq(spaceMember.role, "admin")));
  for (const { id } of administered) await keepSpaceAdmin(tx, id, memberId);
  await tx.delete(membership).where(and(eq(membership.workspaceId, workspaceId), eq(membership.userId, memberId)));
  const projects = tx.select({ id: project.id }).from(project).where(eq(project.workspaceId, workspaceId));
  await tx.update(issue).set({ assigneeId: null, updatedAt: new Date() })
    .where(and(eq(issue.assigneeId, memberId), inArray(issue.projectId, projects)));
}

export function leaveOrganization(userId: string, workspaceId: string) {
  if (userId === demoUserId) throw new ApiError(403, demoAccountLocked);
  return getDatabase().transaction(async (tx) => {
    await lockWorkspace(tx, workspaceId);
    const access = await workspaceAccess(userId, workspaceId, tx);
    if (access.role === "owner") throw new ApiError(409, "Transfer ownership before leaving the organization.");
    await removeMembership(tx, workspaceId, userId);
  });
}
