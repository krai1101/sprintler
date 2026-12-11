# Workspaces

**Entry** `/workspaces`

Let a user choose an organization context or create their first workspace.

## What to show

- Workspace names, the user's role in each, and a clear way to open the workspace.
- A create form with just a workspace name. Explain that members and billing belong to the workspace and Spaces hold the work.
- When a regular Open app action has exactly one workspace, continue into it. Keep Manage workspaces reachable from the workspace switcher.

## Acceptance checks

- Zero memberships shows the onboarding form. Multiple memberships show a chooser.
- Creating a workspace opens its Spaces directory with the creator as owner. Failed creation preserves the name the user entered.

**Reference** Linear supports multiple workspaces under one account, with separate membership and billing per workspace. [Linear workspaces](https://linear.app/docs/workspaces)
