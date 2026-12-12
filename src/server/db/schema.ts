import { sql } from "drizzle-orm";
import type { IssueTypeIcon } from "@/lib/issue-catalog";
import type { IssueField, SavedIssueFields } from "@/lib/issue-fields";
import {
  boolean,
  check,
  date as calendarDate,
  doublePrecision,
  foreignKey,
  index,
  integer,
  jsonb,
  pgSchema,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const sprintler = pgSchema("sprintler");
const date = (name: string) => timestamp(name, { withTimezone: true });

export const user = sprintler.table("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").default(false).notNull(),
  image: text("image"),
  jobTitle: text("job_title").default("").notNull(),
  username: text("username").unique(),
  createdAt: date("created_at").defaultNow().notNull(),
  updatedAt: date("updated_at").defaultNow().notNull(),
});

export const session = sprintler.table("session", {
  id: text("id").primaryKey(),
  token: text("token").notNull().unique(),
  expiresAt: date("expires_at").notNull(),
  createdAt: date("created_at").defaultNow().notNull(),
  updatedAt: date("updated_at").defaultNow().notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (table) => [index("session_user_idx").on(table.userId)]);

export const account = sprintler.table("account", {
  id: text("id").primaryKey(),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: date("access_token_expires_at"),
  refreshTokenExpiresAt: date("refresh_token_expires_at"),
  scope: text("scope"),
  password: text("password"),
  createdAt: date("created_at").defaultNow().notNull(),
  updatedAt: date("updated_at").defaultNow().notNull(),
}, (table) => [
  index("account_user_idx").on(table.userId),
  uniqueIndex("account_provider_idx").on(table.providerId, table.accountId),
]);

export const verification = sprintler.table("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: date("expires_at").notNull(),
  createdAt: date("created_at").defaultNow().notNull(),
  updatedAt: date("updated_at").defaultNow().notNull(),
}, (table) => [index("verification_identifier_idx").on(table.identifier)]);

export const workspaceRole = sprintler.enum("workspace_role", ["owner", "admin", "member"]);

export const workspace = sprintler.table("workspace", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull(),
  createdAt: date("created_at").defaultNow().notNull(),
  trialEndsAt: date("trial_ends_at").default(sql`now() + interval '14 days'`).notNull(),
}, (table) => [
  uniqueIndex("workspace_slug_idx").on(table.slug),
  check("workspace_slug_format", sql`length(${table.slug}) <= 60 and ${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
]);

export const workspaceUrl = sprintler.table("workspace_url", {
  slug: text("slug").primaryKey(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
}, (table) => [index("workspace_url_workspace_idx").on(table.workspaceId)]);

export const membership = sprintler.table("membership", {
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
  userId: text("user_id").notNull().references(() => user.id),
  role: workspaceRole("role").notNull(),
  createdAt: date("created_at").defaultNow().notNull(),
}, (table) => [
  primaryKey({ columns: [table.workspaceId, table.userId] }),
  index("membership_user_idx").on(table.userId),
  uniqueIndex("membership_single_owner_idx").on(table.workspaceId).where(sql`${table.role} = 'owner'`),
]);

export const invitation = sprintler.table("invitation", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
  email: text("email").notNull(),
  role: workspaceRole("role").notNull(),
  tokenHash: text("token_hash").notNull().unique(),
  seatAuthorized: boolean("seat_authorized").default(false).notNull(),
  createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
  createdAt: date("created_at").defaultNow().notNull(),
  expiresAt: date("expires_at").notNull(),
  acceptedAt: date("accepted_at"),
  revokedAt: date("revoked_at"),
}, (table) => [
  index("invitation_workspace_idx").on(table.workspaceId, table.createdAt),
  uniqueIndex("invitation_pending_email_idx").on(table.workspaceId, table.email)
    .where(sql`${table.acceptedAt} is null and ${table.revokedAt} is null`),
]);

export const projectKind = sprintler.enum("project_kind", ["scrum", "kanban"]);
export const statusCategory = sprintler.enum("status_category", ["todo", "in_progress", "done"]);
export const issueType = sprintler.enum("issue_type", ["epic", "story", "task", "bug", "subtask"]);
export const issuePriority = sprintler.enum("issue_priority", ["low", "medium", "high", "urgent", "none"]);
export const sprintPhase = sprintler.enum("sprint_phase", ["planned", "active", "completed"]);

export const project = sprintler.table("project", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  slug: text("slug"), // Preserves links created before space URLs used keys.
  key: text("key").notNull(),
  description: text("description").default("").notNull(),
  kind: projectKind("kind").notNull(),
  nextIssueNumber: integer("next_issue_number").default(1).notNull(),
  archivedAt: date("archived_at"),
  createdAt: date("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("project_workspace_key_idx").on(table.workspaceId, table.key),
  uniqueIndex("project_workspace_slug_idx").on(table.workspaceId, table.slug),
  uniqueIndex("project_workspace_id_idx").on(table.workspaceId, table.id),
  check("project_slug_format", sql`length(${table.slug}) <= 60 and ${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
]);

export const spaceRole = sprintler.enum("space_role", ["admin", "member"]);

export const spaceMember = sprintler.table("space_member", {
  workspaceId: uuid("workspace_id").notNull(),
  projectId: uuid("project_id").notNull(),
  userId: text("user_id").notNull(),
  role: spaceRole("role").notNull(),
}, (table) => [
  primaryKey({ columns: [table.projectId, table.userId] }),
  index("space_member_workspace_user_idx").on(table.workspaceId, table.userId),
  foreignKey({
    name: "space_member_project_fk",
    columns: [table.workspaceId, table.projectId],
    foreignColumns: [project.workspaceId, project.id],
  }).onDelete("cascade"),
  foreignKey({
    name: "space_member_organization_member_fk",
    columns: [table.workspaceId, table.userId],
    foreignColumns: [membership.workspaceId, membership.userId],
  }).onDelete("cascade"),
]);

export const status = sprintler.table("status", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id").notNull().references(() => project.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  category: statusCategory("category").notNull(),
  position: integer("position").notNull(),
}, (table) => [
  index("status_project_position_idx").on(table.projectId, table.position),
  uniqueIndex("status_project_id_idx").on(table.projectId, table.id),
]);

export const sprint = sprintler.table("sprint", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id").notNull().references(() => project.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  goal: text("goal").default("").notNull(),
  phase: sprintPhase("phase").default("planned").notNull(),
  startsOn: calendarDate("starts_on"),
  endsOn: calendarDate("ends_on"),
  startedAt: date("started_at"),
  completedAt: date("completed_at"),
  createdAt: date("created_at").defaultNow().notNull(),
}, (table) => [
  index("sprint_project_idx").on(table.projectId, table.createdAt),
  index("sprint_completed_page_idx").on(table.projectId, table.completedAt, table.id).where(sql`${table.phase} = 'completed'`),
  uniqueIndex("sprint_project_id_idx").on(table.projectId, table.id),
  uniqueIndex("sprint_single_active_idx").on(table.projectId).where(sql`${table.phase} = 'active'`),
  check("sprint_date_order", sql`${table.startsOn} <= ${table.endsOn}`),
]);

export const customIssueType = sprintler.table("custom_issue_type", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
  projectId: uuid("project_id"),
  name: text("name").notNull(),
  description: text("description").default("").notNull(),
  icon: text("icon").$type<IssueTypeIcon>().default("check").notNull(),
  baseType: issueType("base_type").notNull(),
  color: text("color").notNull(),
  archivedAt: date("archived_at"),
  deletedAt: date("deleted_at"),
}, (table) => [
  uniqueIndex("custom_issue_type_workspace_name_idx").on(table.workspaceId, sql`lower(${table.name})`)
    .where(sql`${table.deletedAt} is null and ${table.projectId} is null`),
  uniqueIndex("custom_issue_type_project_name_idx").on(table.projectId, sql`lower(${table.name})`)
    .where(sql`${table.deletedAt} is null and ${table.projectId} is not null`),
  index("custom_issue_type_project_idx").on(table.projectId),
  foreignKey({
    name: "custom_issue_type_project_fk",
    columns: [table.workspaceId, table.projectId],
    foreignColumns: [project.workspaceId, project.id],
  }).onDelete("cascade"),
]);

export const starterIssueTypeSetting = sprintler.table("starter_issue_type_setting", {
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
  typeKey: issueType("type_key").notNull(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  icon: text("icon").$type<IssueTypeIcon>().notNull(),
  color: text("color").notNull(),
  archivedAt: date("archived_at"),
  deletedAt: date("deleted_at"),
}, (table) => [primaryKey({ columns: [table.workspaceId, table.typeKey] })]);

export const issueTemplate = sprintler.table("issue_template", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  summary: text("summary").default("").notNull(),
  formFields: jsonb("form_fields").$type<IssueField[]>().default([]).notNull(),
  title: text("title").default("").notNull(),
  description: text("description").default("").notNull(),
  type: issueType("type").notNull(),
  customTypeId: uuid("custom_type_id").references(() => customIssueType.id),
  priority: issuePriority("priority").notNull(),
  archivedAt: date("archived_at"),
}, (table) => [
  uniqueIndex("issue_template_workspace_name_idx").on(table.workspaceId, sql`lower(${table.name})`),
]);

export const issueFieldLayout = sprintler.table("issue_field_layout", {
  projectId: uuid("project_id").notNull().references(() => project.id, { onDelete: "cascade" }),
  typeKey: text("type_key").notNull(),
  fields: jsonb("fields").$type<IssueField[]>().notNull(),
  revision: integer("revision").notNull(),
}, (table) => [primaryKey({ columns: [table.projectId, table.typeKey] })]);

export const organizationIssueFieldLayout = sprintler.table("organization_issue_field_layout", {
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
  typeKey: text("type_key").notNull(),
  fields: jsonb("fields").$type<IssueField[]>().notNull(),
  revision: integer("revision").notNull(),
}, (table) => [primaryKey({ columns: [table.workspaceId, table.typeKey] })]);

export const issue = sprintler.table("issue", {
  id: uuid("id").defaultRandom().primaryKey(),
  projectId: uuid("project_id").notNull().references(() => project.id, { onDelete: "cascade" }),
  number: integer("number").notNull(),
  title: text("title").notNull(),
  description: text("description").default("").notNull(),
  customFields: jsonb("custom_fields").$type<SavedIssueFields>().default({}).notNull(),
  type: issueType("type").notNull(),
  customTypeId: uuid("custom_type_id").references(() => customIssueType.id),
  labelIds: text("label_ids").array().notNull().default(sql`'{}'::text[]`),
  statusId: uuid("status_id").notNull(),
  priority: issuePriority("priority").notNull(),
  assigneeId: text("assignee_id").references(() => user.id, { onDelete: "set null" }),
  reporterId: text("reporter_id").references(() => user.id, { onDelete: "set null" }),
  parentId: uuid("parent_id"),
  sprintId: uuid("sprint_id"),
  points: integer("points"),
  boardRank: doublePrecision("board_rank").notNull(),
  backlogRank: doublePrecision("backlog_rank").notNull(),
  createdAt: date("created_at").defaultNow().notNull(),
  updatedAt: date("updated_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("issue_project_number_idx").on(table.projectId, table.number),
  index("issue_project_created_idx").on(table.projectId, table.createdAt, table.number),
  uniqueIndex("issue_project_id_idx").on(table.projectId, table.id),
  index("issue_project_status_idx").on(table.projectId, table.statusId, table.boardRank),
  index("issue_board_column_rank_idx").on(table.projectId, table.sprintId, table.statusId, table.boardRank, table.number),
  index("issue_project_sprint_idx").on(table.projectId, table.sprintId, table.backlogRank),
  index("issue_parent_idx").on(table.parentId),
  index("issue_children_page_idx").on(table.projectId, table.parentId, table.number).where(sql`${table.parentId} is not null`),
  index("issue_label_ids_idx").using("gin", table.labelIds),
  check("issue_points_range", sql`${table.points} between 0 and 100`),
  foreignKey({ name: "issue_project_status_fk", columns: [table.projectId, table.statusId], foreignColumns: [status.projectId, status.id] }),
  foreignKey({ name: "issue_project_sprint_fk", columns: [table.projectId, table.sprintId], foreignColumns: [sprint.projectId, sprint.id] }),
  foreignKey({ name: "issue_project_parent_fk", columns: [table.projectId, table.parentId], foreignColumns: [table.projectId, table.id] }),
]);

// Retained so schema migrations preserve data from the retired issue-label feature.
export const issueLabel = sprintler.table("issue_label", {
  id: uuid("id").defaultRandom().primaryKey(),
  workspaceId: uuid("workspace_id").notNull().references(() => workspace.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description").default("").notNull(),
  color: text("color").notNull(),
  createdAt: date("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("issue_label_workspace_name_idx").on(table.workspaceId, sql`lower(${table.name})`),
  uniqueIndex("issue_label_workspace_id_idx").on(table.workspaceId, table.id),
  check("issue_label_name_length", sql`length(${table.name}) between 1 and 60`),
  check("issue_label_color_format", sql`${table.color} ~ '^#[0-9a-f]{6}$'`),
]);

export const issueLabelAssignment = sprintler.table("issue_label_assignment", {
  workspaceId: uuid("workspace_id").notNull(),
  projectId: uuid("project_id").notNull(),
  issueId: uuid("issue_id").notNull(),
  labelId: uuid("label_id").notNull(),
}, (table) => [
  primaryKey({ columns: [table.projectId, table.issueId, table.labelId] }),
  index("issue_label_assignment_label_idx").on(table.workspaceId, table.labelId),
  foreignKey({ name: "issue_label_assignment_project_fk", columns: [table.workspaceId, table.projectId], foreignColumns: [project.workspaceId, project.id] }).onDelete("cascade"),
  foreignKey({ name: "issue_label_assignment_issue_fk", columns: [table.projectId, table.issueId], foreignColumns: [issue.projectId, issue.id] }).onDelete("cascade"),
  foreignKey({ name: "issue_label_assignment_label_fk", columns: [table.workspaceId, table.labelId], foreignColumns: [issueLabel.workspaceId, issueLabel.id] }).onDelete("cascade"),
]);

export const comment = sprintler.table("comment", {
  id: uuid("id").defaultRandom().primaryKey(),
  issueId: uuid("issue_id").notNull().references(() => issue.id, { onDelete: "cascade" }),
  authorId: text("author_id").references(() => user.id, { onDelete: "set null" }),
  body: text("body").notNull(),
  parentId: uuid("parent_id"),
  deletedAt: date("deleted_at"),
  createdAt: date("created_at").defaultNow().notNull(),
}, (table) => [
  index("comment_issue_idx").on(table.issueId, table.createdAt),
  uniqueIndex("comment_issue_id_idx").on(table.issueId, table.id),
  index("comment_thread_page_idx").on(table.issueId, table.parentId, table.createdAt, table.id),
  foreignKey({ name: "comment_issue_parent_fk", columns: [table.issueId, table.parentId], foreignColumns: [table.issueId, table.id] }).onDelete("cascade"),
]);

export const issueEvent = sprintler.table("issue_event", {
  id: uuid("id").defaultRandom().primaryKey(),
  issueId: uuid("issue_id").notNull().references(() => issue.id, { onDelete: "cascade" }),
  actorId: text("actor_id").references(() => user.id, { onDelete: "set null" }),
  details: jsonb("details").$type<string[]>().notNull(),
  createdAt: date("created_at").defaultNow().notNull(),
}, (table) => [index("event_issue_idx").on(table.issueId, table.createdAt)]);

export const sprintResult = sprintler.table("sprint_result", {
  sprintId: uuid("sprint_id").notNull().references(() => sprint.id, { onDelete: "cascade" }),
  issueNumber: integer("issue_number").notNull(),
  title: text("title").notNull(),
  type: issueType("type").notNull(),
  statusName: text("status_name").notNull(),
  points: integer("points"),
  done: boolean("done").notNull(),
}, (table) => [primaryKey({ columns: [table.sprintId, table.issueNumber] })]);

export const subscription = sprintler.table("subscription", {
  workspaceId: uuid("workspace_id").primaryKey().references(() => workspace.id, { onDelete: "cascade" }),
  stripeCustomerId: text("stripe_customer_id").unique(),
  stripeSubscriptionId: text("stripe_subscription_id").unique(),
  checkoutSessionId: text("checkout_session_id"),
  status: text("status").default("unsubscribed").notNull(),
  quantity: integer("quantity").default(0).notNull(),
  periodEndsAt: date("period_ends_at"),
  pastDueAt: date("past_due_at"),
  cancelAtPeriodEnd: boolean("cancel_at_period_end").default(false).notNull(),
  updatedAt: date("updated_at").defaultNow().notNull(),
});

export const billingEvent = sprintler.table("billing_event", {
  id: text("id").primaryKey(),
  createdAt: date("created_at").defaultNow().notNull(),
});
