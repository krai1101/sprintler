# Sprintler feature specification

This document defines the behavior of Sprintler's features, what is available today, and the acceptance criteria for the paid pilot. See the [product and launch plan](product.md) for positioning and release goals and the [feature research](feature-research.md) for the Jira and open-source comparisons.

See the [screen specifications](ui/screens/README.md) for what each view should show, its interactions, and screen-level acceptance checks.

## Everyday experience

- **Get started.** Create a workspace, then choose Scrum or Kanban when creating a Space. Start Scrum in Backlog until a sprint is active, then open its Board. Open Kanban on the continuous Board. Use To Do, In Progress, and Done as the default workflow.
- **Capture work.** Use **Create** in the shared header or **Add issue** in the relevant section. Require a title and default to Task. In Scrum, global Create defaults to Backlog and To Do. Use Add issue inside a sprint or board column to create directly in that context. In Kanban, global Create defaults to To Do. Put optional fields behind More details.
- **Find and update work.** Use the collapsible sidebar to switch workspaces and Spaces. Search visible Spaces and issues by name or key. Open a shareable, read-first issue page from any view. Keep status and assignee accessible from issue actions. Return to the originating view with filters, scroll, and keyboard focus restored where the issue was opened in the same view.
- **See what's relevant.** Scrum has Board, Backlog, Issues, and Settings. Kanban has Board, Issues, and Settings. Keep configuration in Settings. Follow the system theme by default and offer overrides in personal settings.

## Space and issue behavior

| Area | First paid release |
| --- | --- |
| Workspaces | One owner, optional admins, and members. Add existing Sprintler accounts by email. The owner manages billing, ownership, and admins. Admins manage Spaces and regular members. |
| Spaces | Name, description, and a workspace-unique key. Scrum plans in sprints. Kanban shows work continuously. Owners and admins can archive and restore a Space while retaining its history. |
| Issues | Each issue has a stable key such as `WEB-101`, a title, and a status. Issues can use organization labels, labels from their own space, or start without labels. |
| Hierarchy | Any issue can have a parent in the same space, regardless of type. Parent links cannot form cycles. Each issue has its own sprint, estimate, assignee, and status. |
| Board | Drag cards across or within columns and persist the order. Filter by assignee, type, or priority. Workspace owners and admins can add, rename, and reorder columns in Settings. Each column maps to To Do, In Progress, or Done so sprint completion works with custom columns. Moving issues out of a column is required before deleting it. |
| Issues view | Search by key or title. Filter by status, assignee, label, or priority. Include a quick **Assigned to me** filter. |
| Collaboration | Comments and activity on the issue page. Record changes to status, assignee, estimate, and sprint. Support private issue attachments for screenshots and logs before the paid pilot. |
| Data portability | Import issue CSVs with a preview, column and value mappings for Jira exports, and row errors. Export Space issues to CSV. Provide a workspace export with issues, comments, and sprint history so owners can take their work with them. |

## Scrum workflow

Sprint assignment controls which planning section an issue belongs to. Status controls its progress and board column. An unfinished issue without a sprint can appear in the unplanned Backlog as In Progress. Moving it into the next sprint or back to Backlog preserves its status.

The normal flow starts with new issues in Backlog. The team picks a batch for a planned sprint, starts it, and works through To Do, In Progress, optional In Review, and Done. After closing that sprint, the team picks the next batch from Backlog and reviews any unfinished work it wants to carry forward.

1. Open **Backlog** to see the active sprint first, then planned sprints, then unplanned work. Each section collapses independently and keeps its issue count, estimated points, and sprint actions visible in the header. Show filtered counts alongside full totals. Create issues in context, drag to rank or plan work, and offer a visible keyboard-compatible **Move to** action. Select several eligible issues and assign them to a sprint in one action. Show dates and goal in the sprint section. A planned sprint needs only a name.
2. Start a sprint with a start and end date. Each space can have one active sprint. Its board shows the issues assigned to that sprint and counts each issue toward completion.
3. Complete the sprint from Board or Backlog. Preview which issues are done and which will carry over based on their own status. Default unfinished work to the backlog and offer a planned sprint as the destination. If the underlying work changes after preview, ask the user to review again.
4. Keep completed sprints accessible from Backlog. Report completed and carried-over issues and points from the closing snapshot, including the original title, type, status, and estimate for each issue. Store the destination when the sprint closes so the review can distinguish carryover from later issue changes. The historical result stays stable if the live issue is moved, renamed, or deleted.

## Feature inventory and build order

This is a code audit and proposed release scope as of December 1, 2026. **Available** means a user-facing path exists in the repository. **Partial** means the basic flow exists and the listed work is still required. Staging tests and pilot feedback determine release readiness.

| Area | In Sprintler now | Build or verify next |
| --- | --- | --- |
| Workspace and Space navigation | **Available.** Workspace switcher, sidebar collapse, mobile drawer, Spaces directory, account menu, and personal theme settings. | Verify a new user can find their current Space, get back to All spaces, and resume work with several Spaces. |
| Issue tracking and hierarchy | **Available.** Epic, Story, Task, Bug, and Subtask. Issue keys, parent and child links, assignee, reporter, priority, status, description, points, comments, and activity. | Add a visible epic filter and a compact way to see an epic's child progress. Give common issue fields consistent editing on Board, Backlog, and the read-first issue page. |
| Board and workflow | **Available.** Scrum board for the active sprint, continuous Kanban board, custom status columns, drag and drop, status and assignee menus, and filters. | Verify ranking with active filters, keyboard movement, narrow-screen behavior, and agreement between Board, Backlog, and issue detail after a move. |
| Backlog planning | **Partial.** Collapsible sprint sections, full and visible issue and point totals, in-context creation, per-issue planning actions, and keyboard-accessible bulk Move to. | Add cross-section drag and drop and verify ranking under active filters. |
| Sprint start and completion | **Available.** Planned sprints, goal and dates, one active sprint, completion preview, carryover, and a preserved results snapshot. The API can delete an empty planned sprint. | Require at least one eligible issue at start. Expose deletion for empty planned sprints. Make it clear how to refresh the completion preview when scope changes. Prove the complete workflow with two real sprint cycles. |
| Sprint review | **Partial.** Completed sprint history displays outcome counts and a closing issue snapshot. | Show completed and carried-over issues and points, destination, and key links where live issues still exist. Derive historical totals from the snapshot. |
| Search and filters | **Available.** Workspace search by Space name/key or issue title/key. Issues, Board, and Backlog have Space-scoped filters and Assigned to me. | Keep filters understandable across views. Add the epic filter before exploring saved views, recents, and favorites. |
| Files | **Planned.** No issue attachment UI or metadata in the current schema. | Add private Cloudflare R2 attachments with controlled upload, download, removal, and workspace isolation. Set size and storage limits before pilot. |
| Import and export | **Partial.** CSV preview with row errors, Space CSV export, and owner workspace JSON export. The importer handles up to 250 issues per batch using Sprintler headers. | Test real Jira exports. Map Summary to Title, preserve source issue keys, map types and statuses, and resolve Parent or legacy Epic Link values in a preview. Report skipped fields and invalid parents, and make repeated imports with external keys safe. |
| Team access and billing | **Available in code.** Team roles and invitations, trial, Stripe Checkout and portal, webhooks, and seat reconciliation. | Verify real email delivery and staged payment, seat changes, renewal, cancellation, failed payment, read-only access, and export before taking payment. |

### Release sequence

1. **Close the Scrum planning gap.** Ship multi-issue planning and one consistent issue editing flow. Verify a team can create an epic, rank issues, move them into a sprint, and start it without handholding.
2. **Close the sprint and review it.** Finish a sprint with completed, unfinished, and parent-with-open-subtask work. Verify carryover and confirm the historical summary stays stable as live issues change. Run two cycles with private pilot teams.
3. **Make switching and paying practical.** Exercise Jira CSV migration and private files, test billing and email in staging, and take the first paid customers through the full sign-up, import, invitation, planning, and export flows.

Use the same acceptance scenario in staging and the pilot. Import a real Jira CSV into a new Scrum Space and invite a teammate. Plan two sprints, assign and estimate stories, tasks, and bugs, then start the first sprint. Finish a story and leave a Done issue with an open subtask. Close the sprint and move its unfinished work into the second sprint. Confirm the closed sprint's results survive changes to the live issues. Separately, check that a Kanban team can create, assign, rank, and complete work without sprint setup.

Roadmaps, releases, due dates, dependency links, saved views, inbox and notifications, integrations, rich editing, burndown and velocity charts, Kanban WIP limits, parallel sprints, workflow schemes, and portfolio views belong in the post-pilot backlog. Prioritize the items that repeatedly block teams from adopting Sprintler.
