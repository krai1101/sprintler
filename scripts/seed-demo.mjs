import { createHash, randomUUID } from "node:crypto";
import nextEnv from "@next/env";
import { hashPassword } from "better-auth/crypto";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { postgresConnectionString } from "../src/server/db/connection.ts";
import { account, comment, issue, issueEvent, membership, project, spaceMember, sprint, sprintResult, status, user, workspace } from "../src/server/db/schema.ts";
import { demoEmail, demoPassword, demoUserId } from "../src/lib/demo-account.ts";

const demoName = "Northstar Studio (Demo)";
const team = ["Maya Chen", "Jordan Patel", "Elena Reyes", "Sam Okafor", "Riley Park"];
const issues = [
  { title: "First-run onboarding", type: "epic", state: 1, description: "Help a new admin get from signup to their first published field guide without a call with support." },
  { title: "Offline field guides", type: "epic", state: 0, description: "Let field teams read guides when a site has unreliable connectivity." },
  { title: "Add a checklist to the first-run screen", type: "story", state: 1, group: 1, epic: 1, points: 5, priority: "high", description: "Show the three steps that get a workspace ready. Check each step when the admin completes it, and keep the checklist available until all steps are done." },
  { title: "Fix invite links behind a company proxy", type: "bug", state: 2, group: 1, priority: "high", description: "Invitations sometimes open the sign-in page and lose the invite code. Verify the full flow using the test proxy and an account that hasn't joined yet." },
  { title: "Save draft guides automatically", type: "story", state: 1, group: 1, epic: 2, points: 5 },
  { title: "Add a preview to the publish dialog", type: "story", state: 0, group: 1, epic: 1, points: 3 },
  { title: "Write first-run help text", type: "task", state: 3, group: 1, epic: 1, points: 2 },
  { title: "Fix duplicate entries in guide search", type: "bug", state: 0, group: 1 },
  { title: "Expose last-saved time in the editor", type: "task", state: 2, group: 1, points: 2 },
  { title: "Add focus styles to the onboarding checklist", type: "subtask", state: 1, group: 1, epic: 3 },
  { title: "Keep the checklist state after reloading", type: "subtask", state: 3, group: 1, epic: 3 },
  { title: "Ship the new workspace welcome email", type: "story", state: 3, group: 1, epic: 1, points: 2 },
  { title: "Download a guide for offline reading", type: "story", state: 0, group: 2, epic: 2, points: 8 },
  { title: "Show when a guide is out of date", type: "story", state: 0, group: 2, epic: 2, points: 3 },
  { title: "Test editing with a slow connection", type: "task", state: 0, group: 2, points: 3 },
  { title: "Add keyboard shortcuts for opening search", type: "story", state: 0, group: 2, points: 2 },
  { title: "Compare guide revisions side by side", type: "story", state: 0, points: 8 },
  { title: "Preserve draft text when leaving the editor", type: "bug", state: 0, priority: "high" },
  { title: "Audit empty states across the workspace", type: "task", state: 0, points: 2, priority: "low" },
  { title: "Let editors pin frequently used templates", type: "story", state: 0, points: 5 },
  { title: "Export a guide with its attachments", type: "story", state: 0, epic: 2 },
  { title: "Improve the mobile table of contents", type: "task", state: 0, priority: "low" },
  { title: "Add workspace roles to the invite dialog", type: "story", state: 3, group: 0, points: 3 },
  { title: "Create the first guide template", type: "task", state: 3, group: 0, points: 2 },
];

const email = process.argv[2]?.trim().toLowerCase();
const publicDemo = email === "--public";
if (!email || process.argv.length !== 3) {
  console.error("Usage: npm run db:seed-demo -- --public or npm run db:seed-demo -- <existing account email>");
  process.exit(1);
}

function dateFromToday(days) {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date;
}

function calendarDate(days) {
  return dateFromToday(days).toISOString().slice(0, 10);
}

async function seed(db) {
  const password = publicDemo ? await hashPassword(demoPassword) : undefined;
  return db.transaction(async (tx) => {
    const [owner] = publicDemo ? [{ id: demoUserId }]
      : await tx.select({ id: user.id }).from(user).where(eq(user.email, email));
    if (!owner) return null;
    const scope = "sprintler-northstar-demo:" + owner.id;
    const hash = createHash("sha256").update(scope).digest("hex");
    const workspaceId = hash.replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, "$1-$2-4$3-a$4-$5");
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${scope}))`);
    const [existing] = await tx.select({ spaceKey: project.key, organizationSlug: workspace.slug }).from(project)
      .innerJoin(workspace, eq(workspace.id, project.workspaceId)).where(eq(project.workspaceId, workspaceId))
      .orderBy(project.key);
    if (existing) return { ...existing, created: false };

    const organizationSlug = publicDemo ? "northstar-studio-demo" : "northstar-studio-demo-" + hash.slice(0, 16);
    const spaceKey = "FIELD";
    if (publicDemo) {
      await tx.insert(user).values({ id: demoUserId, name: "Demo Visitor", email: demoEmail, emailVerified: true });
      await tx.insert(account).values({ id: randomUUID(), userId: demoUserId, accountId: demoUserId, providerId: "credential", password });
    }
    await tx.insert(workspace).values({ id: workspaceId, name: demoName, slug: organizationSlug });
    const demoUsers = await tx.insert(user).values(team.map((name, index) => ({
      id: randomUUID(),
      name,
      email: `northstar-${workspaceId}-${index}@example.test`,
    }))).returning({ id: user.id });
    await tx.insert(membership).values([
      { workspaceId, userId: owner.id, role: publicDemo ? "member" : "owner" },
      ...demoUsers.map(({ id }, index) => ({ workspaceId, userId: id, role: index === 0 ? (publicDemo ? "owner" : "admin") : "member" })),
    ]);

    const projectId = randomUUID();
    await tx.insert(project).values({ id: projectId, workspaceId, name: "Field Guide", key: spaceKey, kind: "scrum", nextIssueNumber: issues.length + 1 });
    await tx.insert(spaceMember).values([
      { workspaceId, projectId, userId: owner.id, role: publicDemo ? "member" : "admin" },
      ...demoUsers.map(({ id }, index) => ({ workspaceId, projectId, userId: id, role: index === 0 ? "admin" : "member" })),
    ]);
    const states = [
      ["To Do", "todo"], ["In Progress", "in_progress"], ["In Review", "in_progress"], ["Done", "done"],
    ].map(([name, category], index) => ({ id: randomUUID(), projectId, name, category, position: index + 1 }));
    await tx.insert(status).values(states);

    const groups = [
      { name: "Sprint 11", phase: "completed", goal: "Prepare the workspace for early testers.", begins: -18, ends: -5, startedAt: dateFromToday(-18), completedAt: dateFromToday(-5) },
      { name: "Sprint 12", phase: "active", goal: "Get new workspace admins to their first published guide.", begins: -4, ends: 9, startedAt: dateFromToday(-4) },
      { name: "Sprint 13", phase: "planned", goal: "Make guides useful in the field without a connection.", begins: 10, ends: 23 },
    ].map(({ begins, ends, ...group }) => ({ ...group, id: randomUUID(), projectId, startsOn: calendarDate(begins), endsOn: calendarDate(ends) }));
    await tx.insert(sprint).values(groups);

    const ids = issues.map(() => randomUUID());
    const records = issues.map(({ title, description, type, state, group, epic, priority, points }, index) => ({
      id: ids[index], projectId, number: index + 1, title, description, type, labelIds: [type], priority: priority ?? "medium", points,
      statusId: states[state].id, parentId: epic ? ids[epic - 1] : undefined, sprintId: group === undefined ? undefined : groups[group].id,
      assigneeId: index >= 16 && index < 22 ? null : demoUsers[index % demoUsers.length].id,
      reporterId: demoUsers[(index + 2) % demoUsers.length].id,
      boardRank: (index + 1) * 1024, backlogRank: (index + 1) * 1024,
      createdAt: dateFromToday(-21 + Math.floor(index / 4)), updatedAt: dateFromToday(-1),
    }));
    await tx.insert(issue).values(records);
    await tx.insert(sprintResult).values(records.filter((record) => record.sprintId === groups[0].id).map((record) => ({
      sprintId: groups[0].id, issueNumber: record.number, title: record.title, type: record.type,
      statusName: "Done", points: record.points, done: true,
    })));
    await tx.insert(comment).values([
      { issueId: ids[2], authorId: demoUsers[0].id, body: "The three steps are invite a teammate, start from a template, and publish a guide. Let's let admins do them in any order.", createdAt: dateFromToday(-3) },
      { issueId: ids[2], authorId: demoUsers[1].id, body: "I’ve wired up completion for two of the three steps. The publish event is the last piece.", createdAt: dateFromToday(-2) },
      { issueId: ids[2], authorId: demoUsers[3].id, body: "I’ll test keyboard navigation at 390 px once the publish flow is ready.", createdAt: dateFromToday(-1) },
      { issueId: ids[3], authorId: demoUsers[4].id, body: "Confirmed the link survives a redirect through the proxy in staging. The branch is ready for review.", createdAt: dateFromToday(-1) },
      { issueId: ids[4], authorId: demoUsers[2].id, body: "For the first pass, show the last successful save time and keep unsaved edits in memory while the tab stays open.", createdAt: dateFromToday(-1) },
    ]);
    await tx.insert(issueEvent).values([
      { issueId: ids[2], actorId: demoUsers[0].id, details: ["Moved to Sprint 12"], createdAt: dateFromToday(-4) },
      { issueId: ids[2], actorId: demoUsers[2].id, details: ["Status changed to In Progress"], createdAt: dateFromToday(-2) },
      { issueId: ids[3], actorId: demoUsers[4].id, details: ["Status changed to In Review"], createdAt: dateFromToday(-1) },
    ]);
    if (publicDemo) await seedSupportSpace(tx, workspaceId, demoUsers);
    return { organizationSlug, spaceKey, created: true };
  });
}

async function seedSupportSpace(tx, workspaceId, demoUsers) {
  const projectId = randomUUID();
  const tickets = [
    { title: "Create a troubleshooting checklist for sign-in", state: 0, label: "task", body: "Cover expired links, mistyped email addresses, and browser settings." },
    { title: "Explain why archived guides are hidden from search", state: 0, label: "story" },
    { title: "Fix the link to the guide export instructions", state: 1, label: "bug" },
    { title: "Review screenshots in the offline guide", state: 2, label: "task" },
    { title: "Add keyboard navigation to the help center", state: 3, label: "story" },
    { title: "Publish the first support FAQ", state: 3, label: "task" },
  ];
  await tx.insert(project).values({
    id: projectId, workspaceId, name: "Support Desk", key: "HELP", kind: "kanban", nextIssueNumber: tickets.length + 1,
  });
  await tx.insert(spaceMember).values([
    { workspaceId, projectId, userId: demoUserId, role: "member" },
    ...demoUsers.map(({ id }, index) => ({ workspaceId, projectId, userId: id, role: index === 0 ? "admin" : "member" })),
  ]);
  const states = [
    ["To Do", "todo"], ["In Progress", "in_progress"], ["In Review", "in_progress"], ["Done", "done"],
  ].map(([name, category], index) => ({ id: randomUUID(), projectId, name, category, position: index + 1 }));
  await tx.insert(status).values(states);
  await tx.insert(issue).values(tickets.map(({ title, state, label, body }, index) => ({
    projectId, number: index + 1, title, description: body, type: label, labelIds: [label],
    statusId: states[state].id, assigneeId: state === 0 ? null : demoUsers[index % demoUsers.length].id,
    reporterId: demoUsers[0].id, priority: label === "bug" ? "high" : "medium",
    boardRank: (index + 1) * 1024, backlogRank: (index + 1) * 1024,
    createdAt: dateFromToday(-7 + index), updatedAt: dateFromToday(-1),
  })));
}

try {
  nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
  if (!process.env.DATABASE_URL) throw new Error("Database configuration missing.");
  const pool = new pg.Pool({ connectionString: postgresConnectionString(process.env.DATABASE_URL), max: 1, connectionTimeoutMillis: 5000 });
  try {
    const result = await seed(drizzle(pool));
    if (!result) {
      console.error("That account does not exist in the configured development database.");
      process.exitCode = 1;
    } else {
      console.log(result.created ? "Created Northstar Studio (Demo)." : "Northstar Studio (Demo) already exists.");
      console.log(`/${result.organizationSlug}/${result.spaceKey}?view=backlog`);
      if (publicDemo) console.log(`/${result.organizationSlug}/HELP`);
    }
  } finally {
    await pool.end();
  }
} catch {
  console.error("The demo could not be seeded. Verify the development connection and apply the Sprintler migrations.");
  process.exitCode = 1;
}
