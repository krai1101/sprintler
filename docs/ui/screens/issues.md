# Issues

**Entry** `?view=issues`

Find and update issues across the Space, including older work and issues outside the active sprint.

## What to show

- Search by issue key or title. Provide status, assignee, type, priority, and epic filters, Assigned to me, and a clear way to reset filters.
- Rows with key, type, title, status, priority, and assignee. Where relevant, show sprint and estimate without overcrowding the mobile row.
- Consistent status and assignee actions. Open the full [issue detail](issue-detail.md) from the row.
- Paging or incremental results covering the Space's history, with clear matching, empty, and failure states.

## Acceptance checks

- Search finds an older issue by key even when its sprint is complete.
- Returning from an issue opened in this list restores the user's filters and position.
- A read-only member can find and open allowed work with mutation actions unavailable.

**References** Jira supports filtered work-item lists. Linear combines issue lists with filters and a personal assigned-work view. [Jira work item filters](https://support.atlassian.com/jira-software-cloud/docs/filter-work-items/) · [Linear filters](https://linear.app/docs/filters) · [Linear My Issues](https://linear.app/docs/my-issues)
