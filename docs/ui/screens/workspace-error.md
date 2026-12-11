# Workspace error

**Entry** A workspace route fails to load or its destination cannot be opened

Give the user a way to resume work after a loading or access problem.

## What to show

- For a temporary failure, a brief message and Try again that retries the current destination.
- For an unavailable workspace, Space, or issue, a neutral message with a path to [Workspaces](workspaces.md) or the originating Space when known.
- A distinct signed-out or billing-paused path when that state is known and the user is permitted to see it.

## Acceptance checks

- A retryable failure can recover on the same route. An invalid issue does not strand the user on a blank screen.
- A user without access receives no protected item names, workspace details, or internal error data.

**Reference** Recovery destinations follow Sprintler's access model and workspace navigation. [Feature specification](../../features.md) · [Jira navigation](https://support.atlassian.com/jira-software-cloud/docs/navigate-to-your-work/)
