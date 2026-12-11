# Spaces directory

**Entry** `/workspaces/[id]` through All spaces

Find where a team manages a body of work in the current workspace.

## What to show

- A compact list of active Spaces with name, key, Scrum or Kanban type, and optional description. Make the row a link to the Space.
- New space for owners and admins when writes are available. Explain the first Space when the list is empty.
- Archived Spaces in a secondary section with a link to their settings or history.
- A clear workspace read-only or paused notice when applicable.

## Acceptance checks

- All spaces opens the directory even if there is only one Space. A normal app-entry shortcut may open the only active Space directly.
- A Scrum Space opens Backlog before its first active sprint. A Kanban Space opens the Board.
- Archiving removes the Space from active navigation and restoration returns it.

**References** Jira uses Spaces to organize work around a unique key. Linear separates workspace context from the teams users browse. [Jira Spaces](https://support.atlassian.com/jira-software-cloud/docs/what-is-a-jira-software-project/) · [Linear teams](https://linear.app/docs/teams)
