# Issue detail

**Entry** An issue link from the Board, Backlog, Issues, or search

Open a shareable, read-first view of a single issue.

The URL uses the organization, issue key, and title slug. Older links redirect to the current URL after access is checked.

## What to show

- Breadcrumb with the space, Issues, and the current issue key. For child issues, show a clickable parent key before the current key. Show the title in the issue body and provide Copy link.
- Description, parent and children, activity, and an inline comment composer for users with write access. Show private attachments when the planned attachment feature ships.
- A details area with status, assignee, reporter, priority, estimate and sprint where applicable. Place it to the side on desktop and below the main content on narrow screens.
- Click the title or description to edit it inline. Leaving the field saves changes and Escape cancels.
- Status, priority, and assignee are compact actions in Properties. Issue actions contains Edit properties and Delete issue. Confirm deletion and show errors in context.
- Priority options are No priority, Urgent, High, Medium, and Low. New issues start with No priority.

## Acceptance checks

- Opening the issue shows its content in read mode. Back restores the originating filters, scroll, and focus when available.
- Saving a title edit preserves a teammate's newer status change. A conflicting change to the same field needs a visible recovery path.
- Reopening a completed issue or creating follow-up work keeps it discoverable in the live workflow. The historical sprint result still shows the issue as it was at close.
- Parent and child links include older issues. Authorization governs deep links, mutations, and attachment access.

**References** Jira opens work details from multiple views. Linear groups sub-issues, issue properties, and collaboration around an issue. [Jira view a work item](https://support.atlassian.com/jira-software-cloud/docs/view-a-work-item/) · [Linear issue creation and actions](https://linear.app/docs/creating-issues) · [Linear parent and sub-issues](https://linear.app/docs/parent-and-sub-issues)
