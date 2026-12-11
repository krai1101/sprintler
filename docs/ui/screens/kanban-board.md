# Kanban Board

**Entry** `?view=board` in a Kanban Space

Help the team pick up the next issue and move work continuously.

## What to show

- Configured status columns, visible counts, and ranked cards with issue key, type, title, assignee, and priority. New issues start in To Do unless created in a specific column.
- Search, filters, and Assigned to me. Allow dragging between or within columns and provide keyboard-accessible status and ordering controls.
- Open a card in [Issue detail](issue-detail.md). Put workflow editing in [Space settings](space-settings.md).
- Keep WIP limits and flow reporting in the later scope defined by the [feature specification](../../features.md#feature-inventory-and-build-order).

## Acceptance checks

- A user can create, rank, assign, and complete work using the board without a sprint.
- Older open issues remain visible even after many newer issues finish. A subtask appears in the column that matches its status.
- Reordering and status changes persist after refresh and agree with the Issues list.

**References** Jira's Kanban board uses workflow status columns and has an optional separate backlog. Linear shows unstarted and started work in a team Active view. [Jira Kanban board](https://support.atlassian.com/jira-software-cloud/docs/monitor-work-in-a-kanban-project/) · [Linear team pages](https://linear.app/docs/default-team-pages)
