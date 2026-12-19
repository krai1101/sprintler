import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";

const origin = new URL(process.env.SPRINTLER_SMOKE_URL || "http://localhost:3091");
if (!["localhost", "127.0.0.1", "[::1]"].includes(origin.hostname) || process.env.SPRINTLER_SMOKE_ALLOW_FIXTURES !== "1") {
  throw new Error("Run the smoke test against a local server backed by a disposable database.");
}
const base = origin.origin;
const password = "aB7!x2Qm";
const suffix = randomBytes(6).toString("hex");

async function request(path, { status = 200, method = "GET", json, cookie, source = base, headers, body } = {}) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(json === undefined ? {} : { "content-type": "application/json", origin: source }),
      ...(cookie ? { cookie } : {}),
      ...headers,
    },
    body: json === undefined ? body : JSON.stringify(json),
    signal: AbortSignal.timeout(60_000),
  });
  assert.equal(response.status, status, method + " " + path + " returned an unexpected status");
  return response;
}

async function json(path, options) {
  return (await request(path, options)).json();
}

async function account(name) {
  const email = name.toLowerCase() + "-" + suffix + "@example.test";
  const response = await request("/api/auth/sign-up/email", {
    method: "POST", json: { name, email, password },
  });
  const cookie = response.headers.getSetCookie().map((value) => value.split(";")[0]).join("; ");
  assert.ok(cookie, "Signup did not create a session.");
  return { cookie, email, id: (await response.json()).user.id };
}

const signup = await request("/sign-up");
assert.match(await (await request("/")).text(), /Follow an issue/);
assert.match(await signup.text(), /minLength="8"/i);
await request("/api/workspaces", { status: 401 });
await request("/api/auth/sign-up/email", {
  method: "POST", status: 400, json: { name: "Short", email: "short-" + suffix + "@example.test", password: "ab12345" },
});

const owner = await account("Owner");
const other = await account("Member");
const outsider = await account("Outsider");
const ownerAuth = { cookie: owner.cookie };
const memberAuth = { cookie: other.cookie };
const outsideAuth = { cookie: outsider.cookie };
assert.match(await (await request("/organizations", ownerAuth)).text(), /Create your first organization/);
const name = "Smoke organization " + suffix;
await request("/api/workspaces", { ...ownerAuth, method: "POST", status: 403, source: "https://example.test", json: { name } });
const { workspace } = await json("/api/workspaces", { ...ownerAuth, method: "POST", status: 201, json: { name } });
assert.equal(workspace.role, "owner");
assert.deepEqual((await json("/api/workspaces", outsideAuth)).workspaces, []);
const settings = "/api/workspaces/" + workspace.id + "/settings";
const workspacePage = "/" + workspace.slug;
const resumed = await request("/organizations?open=1", ownerAuth);
assert.ok(new URL(resumed.url).pathname === workspacePage || (await resumed.text()).includes(workspacePage), "Sign-in continuation should open the only organization.");
const workspaceHtml = await (await request(workspacePage, ownerAuth)).text();
assert.match(workspaceHtml, /aria-label="Organization navigation"/);
assert.match(workspaceHtml, /aria-label="Resize or collapse sidebar"/);
assert.doesNotMatch(workspaceHtml, /aria-label="Search organization"/);
assert.match(workspaceHtml, /aria-label="Organization menu, current organization/);
assert.doesNotMatch(workspaceHtml, /<legend[^>]*>Color theme/);
assert.match(await (await request("/settings", ownerAuth)).text(), /Profile picture/);
assert.match(await (await request("/settings?section=appearance", ownerAuth)).text(), /Color theme/);
assert.match(workspaceHtml, /No spaces yet/);
assert.match(workspaceHtml, /New space/);
const inbox = await json(settings + "/invitations", {
  ...ownerAuth, method: "POST", status: 201, json: { email: other.email, role: "member" },
});
const token = new URL(inbox.developmentLink).pathname.split("/").pop();
await request("/api/invitations/accept", { ...outsideAuth, method: "POST", status: 403, json: { token } });
assert.equal((await json("/api/invitations/accept", { ...memberAuth, method: "POST", json: { token } })).workspaceId, workspace.id);

const projects = "/api/workspaces/" + workspace.id + "/projects";
const { project } = await json(projects, {
  ...ownerAuth, method: "POST", status: 201, json: { name: "Scrum smoke test", key: "SMK", kind: "scrum" },
});
await request(projects, { ...memberAuth, method: "POST", status: 403, json: { name: "Unauthorized", key: "BAD", kind: "scrum" } });
const path = "/api/projects/" + project.id;
const projectPage = workspacePage + "/" + project.key;
const openedSpace = await request(workspacePage + "?open=1", ownerAuth);
assert.ok(new URL(openedSpace.url).pathname === projectPage || (await openedSpace.text()).includes(projectPage + ";307"), "App entry should open the only active space.");
await request(path, { ...outsideAuth, status: 404 });
await request(path, { ...memberAuth, status: 404 });
await request(path + "/issues", { ...memberAuth, method: "POST", status: 404, json: { title: "Blocked issue" } });
assert.deepEqual((await json(projects, memberAuth)).projects, []);
assert.deepEqual((await json("/api/workspaces/" + workspace.id + "/search?q=Scrum", memberAuth)).spaces, []);
await request(path + "/people", { ...ownerAuth, method: "PATCH", status: 404, json: { userId: outsider.id, role: "member" } });
await request(path + "/people", { ...ownerAuth, method: "PATCH", json: { userId: other.id, role: "member" } });
await request(path + "/people", { ...memberAuth, method: "PATCH", status: 403, json: { userId: outsider.id, role: "member" } });
const { project: privateSpace } = await json(projects, {
  ...ownerAuth, method: "POST", status: 201, json: { name: "Private second space", key: "PRIVATE", kind: "kanban" },
});
await request("/api/projects/" + privateSpace.id, { ...memberAuth, status: 404 });
assert.deepEqual((await json(projects, memberAuth)).projects.map(({ id }) => id), [project.id]);
await request(projects, { ...ownerAuth, method: "POST", status: 409, json: { name: "Duplicate space", key: "PRIVATE", kind: "scrum" } });
await request("/api/workspaces", { ...outsideAuth, method: "POST", status: 409, json: { name, slug: workspace.slug } });
const { workspace: secondOrg, space: secondOrgSpace } = await json("/api/workspaces", {
  ...outsideAuth, method: "POST", status: 201, json: {
    name: "Second organization " + suffix,
    firstSpace: { name: "Private in another organization", key: "PRIVATE", kind: "kanban" },
  },
});
assert.equal(secondOrgSpace.key, privateSpace.key);
assert.notEqual(secondOrg.slug, workspace.slug);
await request(settings + "/export", { ...memberAuth, status: 403 });
const data = await json(path, memberAuth);
const beforeSprint = await (await request(projectPage, ownerAuth)).text();
assert.match(beforeSprint, /aria-label="Space views"/);
assert.match(beforeSprint, /aria-label="Create issue"/);
assert.match(beforeSprint, /Open organization navigation/);
assert.match(beforeSprint, /New sprint/);
const overviewTree = ["", { children: [
  ["organization", workspace.slug, "d", null], { children: ["__PAGE__", {}] },
] }];
const navigation = await request(projectPage, {
  ...ownerAuth,
  headers: { RSC: "1", "Next-Router-State-Tree": encodeURIComponent(JSON.stringify(overviewTree)) },
});
assert.match(navigation.headers.get("content-type") ?? "", /text\/x-component/);
const flight = await navigation.text();
assert.match(flight, /Loading space/);
assert.match(flight, /Scrum smoke test/);
assert.doesNotMatch(flight, /Next\.js encountered uncached data during prerendering or a navigation/);
assert.equal(data.statuses.length, 3);
const toDo = data.statuses.find(({ category }) => category === "todo");
const done = data.statuses.find(({ category }) => category === "done");

async function createIssue(title, details = {}) {
  return (await json(path + "/issues", { ...ownerAuth, method: "POST", status: 201, json: { title, ...details } })).issue;
}
const epic = await createIssue("Release epic", { type: "epic" });
const { sprint: active } = await json(path + "/sprints", { ...ownerAuth, method: "POST", status: 201, json: { name: "First sprint" } });
const { sprint: next } = await json(path + "/sprints", { ...ownerAuth, method: "POST", status: 201, json: { name: "Second sprint" } });
const description = "Regression fixture for the issue reader.";
const story = await createIssue("Story with open subtask", { description, type: "story", parentId: epic.id, assigneeId: other.id, sprintId: active.id, points: 3 });
const search = "/api/workspaces/" + workspace.id + "/search?q=SMK-" + story.number;
const results = await json(search, memberAuth);
assert.deepEqual(results.issues.map(({ id }) => id), [story.id]);
await request(search, { ...outsideAuth, status: 404 });
const child = await createIssue("Prepare tests", { type: "subtask", parentId: story.id });
const finished = await createIssue("Completed task", { sprintId: active.id, statusId: done.id });
assert.equal(child.sprintId, null);
await request(path + "/issues/" + child.id, { ...ownerAuth, method: "PATCH", json: { sprintId: active.id } });
await request(path + "/issues/" + epic.id, { ...ownerAuth, method: "PATCH", status: 400, json: { parentId: child.id } });
const start = { action: "start", startsOn: "2026-12-01", endsOn: "2026-12-15" };
await request(path + "/sprints/" + active.id, { ...ownerAuth, method: "PATCH", json: start });
const duringSprint = await (await request(projectPage, ownerAuth)).text();
assert.match(duringSprint, /aria-label="Sprint completion"/);
assert.deepEqual(
  (await json(path + "/issues?view=board", ownerAuth)).issues.map(({ id }) => id).sort(),
  [story.id, child.id, finished.id].sort(),
);
const issueLink = "/" + workspace.slug + "/issue/SMK-" + story.number + "/story-with-open-subtask";
const issuePage = await (await request(issueLink, ownerAuth)).text();
assert.match(issuePage, /aria-label="Organization navigation"/);
assert.match(issuePage, /aria-label="Issue details"/);
assert.match(issuePage, /href="[^"]+\?view=issues"/, "A shared issue link should offer a return to the Issues list.");
assert.match(issuePage, /id="issue-screen-title"/);
assert.doesNotMatch(issuePage, /<input[^>]+name="title"/);
const issueFlight = await (await request(issueLink, { ...ownerAuth, headers: { RSC: "1" } })).text();
assert.ok(issueFlight.includes(description), "Issue deep link should load the issue description.");
const outsiderIssue = await (await fetch(base + issueLink, { headers: { RSC: "1", cookie: outsider.cookie } })).text();
assert.ok(!outsiderIssue.includes(description), "Issue deep link exposed details outside the workspace.");
await request(path + "/sprints/" + next.id, { ...ownerAuth, method: "PATCH", status: 409, json: start });
await request(path + "/issues/" + story.id, { ...ownerAuth, method: "PATCH", json: { statusId: done.id } });
await request(path + "/issues/" + story.id + "/comments", { ...memberAuth, method: "POST", status: 201, json: { body: "Needs QA." } });
const preview = await json(path + "/sprints/" + active.id, ownerAuth);
assert.equal(preview.results.find(({ issueNumber }) => issueNumber === story.number).done, true);
assert.equal(preview.results.find(({ issueNumber }) => issueNumber === child.number).done, false);
assert.equal(preview.results.find(({ issueNumber }) => issueNumber === finished.number).done, true);
await request(path + "/sprints/" + active.id, {
  ...ownerAuth, method: "PATCH", status: 409, json: { action: "complete", nextSprintId: next.id, previewToken: "0".repeat(64) },
});
await request(path + "/sprints/" + active.id, {
  ...ownerAuth, method: "PATCH", json: { action: "complete", nextSprintId: next.id, previewToken: preview.previewToken },
});
const edited = await json(path + "/issues/" + story.id, {
  ...ownerAuth, method: "PATCH", json: { title: "Updated current work", sprintId: null, statusId: toDo.id },
});
assert.equal(edited.comments.length, 1);
assert.equal((await json(path + "/issues/" + child.id, ownerAuth)).sprintId, next.id);
await request(path + "/issues/" + child.id, { ...ownerAuth, method: "PATCH", json: { sprintId: null } });
const history = await json(path + "/sprints/" + active.id, ownerAuth);
assert.equal(history.results.find(({ issueNumber }) => issueNumber === story.number).title, "Story with open subtask");
assert.equal((await json(path + "/issues/" + child.id, ownerAuth)).sprintId, null);

const batchIssue = await createIssue("Bulk sprint bug", { type: "bug", points: 5, statusId: done.id });
const batchPath = path + "/issues/sprint";
const batch = [{ id: story.id, fromSprintId: null }, { id: batchIssue.id, fromSprintId: null }];
const moveBatch = { method: "PATCH", json: { issues: batch, sprintId: next.id } };
await request(batchPath, { ...outsideAuth, ...moveBatch, status: 404 });
assert.equal((await json(path + "/issues/" + story.id, ownerAuth)).sprintId, null);
assert.equal((await json(batchPath, { ...ownerAuth, ...moveBatch })).moved, 2);
assert.equal((await json(batchPath, { ...ownerAuth, ...moveBatch })).moved, 0);
const batchData = await json(path, ownerAuth);
assert.deepEqual(batchData.planningTotals.find(({ sprintId }) => sprintId === next.id), { sprintId: next.id, count: 2, points: 8, done: 1 });
const backlogRows = (await json(path + "/issues?view=backlog", ownerAuth)).issues;
assert.equal(backlogRows.find(({ id }) => id === child.id).sprintId, null);
assert.equal(backlogRows.find(({ id }) => id === batchIssue.id).statusId, done.id);
await request(batchPath, { ...ownerAuth, ...moveBatch, status: 409, json: { ...moveBatch.json, sprintId: null } });
assert.equal((await json(path + "/issues/" + story.id, ownerAuth)).sprintId, next.id);

const importData = "title,type,priority\nImported task,task,low\n";
assert.equal((await json(path + "/import", { ...ownerAuth, method: "POST", json: { csv: importData, preview: true } })).count, 1);
assert.equal((await json(path + "/import", { ...ownerAuth, method: "POST", json: { csv: importData, preview: false } })).count, 1);
assert.equal((await json(path + "/issues?query=SMK-" + story.number, ownerAuth)).issues[0].id, story.id);
assert.match(await (await request(path + "/export", ownerAuth)).text(), /Imported task/);
await request(settings + "/export", { ...memberAuth, status: 403 });
assert.ok((await json(settings + "/export", ownerAuth)).results.length);
await request("/api/billing/webhook", { method: "POST", status: 400 });
await request("/api/billing/reconcile", { status: 401 });

const screen = await request(projectPage + "?view=backlog", ownerAuth);
const body = await screen.text();
assert.match(body, /Scrum smoke test/);
assert.match(body, /New sprint/);
assert.ok((await json(path + "?summary=1", ownerAuth)).completedSprintCount > 0);
const legacy = await request("/workspaces/" + workspace.id + "/projects/" + project.id + "?view=issues", ownerAuth);
assert.ok(new URL(legacy.url).pathname === projectPage || (await legacy.text()).includes(projectPage + "?view=issues"));
const spaceSettings = await (await request("/settings?section=access&from=" + encodeURIComponent(projectPage), ownerAuth)).text();
assert.match(spaceSettings, /Space members/);
await request(path + "/people", { ...ownerAuth, method: "PATCH", json: { userId: other.id, role: null } });
await request(path, { ...memberAuth, status: 404 });
assert.deepEqual((await json(search, memberAuth)).issues, []);
assert.equal((await json(path + "/issues/" + story.id, ownerAuth)).assigneeId, null);

if (process.env.SPRINTLER_SMOKE_BILLING === "1") {
  const database = new URL(process.env.SPRINTLER_SMOKE_DB_URL);
  assert.ok(["localhost", "127.0.0.1", "[::1]"].includes(database.hostname), "Billing fixture requires local PostgreSQL.");
  const { Client } = await import("pg");
  const { default: Stripe } = await import("stripe");
  const stripe = new Stripe("sk_test_sprintler_fixture");
  const webhookPayload = JSON.stringify({ id: "evt_fixture", type: "fixture.ignored", data: { object: {} } });
  const signature = stripe.webhooks.generateTestHeaderString({ payload: webhookPayload, secret: "whsec_sprintler_fixture" });
  await request("/api/billing/webhook", { method: "POST", body: webhookPayload, headers: { "stripe-signature": "invalid" }, status: 400 });
  await request("/api/billing/webhook", { method: "POST", body: webhookPayload, headers: { "stripe-signature": signature } });
  await request("/api/billing/reconcile", { headers: { authorization: "Bearer sprintler_fixture_cron" } });
  const initial = await json(settings + "/billing", ownerAuth);
  assert.equal(initial.state, "trial");
  assert.equal(initial.seats, 2);
  assert.equal(initial.monthlyCents, 400);
  await request(settings + "/billing", { ...memberAuth, status: 403 });
  const db = new Client({ connectionString: database.toString() });
  await db.connect();
  try {
    const expire = (days) => db.query("update sprintler.workspace set trial_ends_at = now() - make_interval(days => $1) where id = $2", [days, workspace.id]);
    await expire(1);
    await request(path, ownerAuth);
    await request(path + "/issues", { ...ownerAuth, method: "POST", status: 402, json: { title: "Locked" } });
    await expire(31);
    await request(path, { ...ownerAuth, status: 402 });
    await request(settings + "/export", ownerAuth);
  } finally {
    await db.end();
  }
  console.log("Billing fixture passed: signatures, seat counts, billing permissions, trial expiry, and export window.");
}

await request("/api/auth/sign-out", { ...ownerAuth, method: "POST", json: {} });
await request("/api/workspaces", { ...ownerAuth, status: 401 });
await request("/api/auth/sign-in/email", { method: "POST", json: { email: owner.email, password } });
console.log("Smoke test passed: auth, workspace permissions, invitations, issues, Scrum, import/export, and protected billing endpoints.");
