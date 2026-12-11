# Space settings

**Entry** Space settings button beside the Space views, or the space name under Your spaces. The overview links to General, Access, Workflow, and Import & export. The back link at the top of each page returns to the space overview, and the overview’s Spaces link opens the spaces list.

Configure one Space and its workflow.

## What to show

- Space name, description, key, and Scrum or Kanban type. Make immutable values visually distinct from editable fields.
- Columns in board order. Owners and admins can add, rename, reorder, and safely remove columns. Explain To Do, In Progress, and Done categories and how Done affects Sprintler completion.
- [CSV import](csv-import.md), Space CSV export, and a secondary Archive or Restore section with confirmation and impact.
- Read-only or archived state with permission-appropriate actions.

## Acceptance checks

- An admin can add In Review to the In Progress category and see it appear on the board.
- Removing an occupied column prompts the user to move its issues first.
- Archiving removes the Space from active navigation while preserving access to entitled historical records.

**References** Jira allows admins to configure columns and map workflow statuses. Sprintler uses one status per column and a Done category. [Jira column configuration](https://support.atlassian.com/jira-software-cloud/docs/configure-columns/)
