# Sprintler screen specifications

These documents describe the target experience for the paid pilot. Each spec names the current route or entry point, the content and actions it should expose, and checks that define when it is ready. The [feature specification](../../features.md) tracks implementation status. The [feature research](../../feature-research.md) explains the product comparisons.

## Jira visual reference check

Reviewed the supplied Jira Cloud screenshots for the sidebar, Scrum Backlog, Board, and issue details, plus Atlassian's published navigation and creation screenshots. Compared them with the screen specs and Sprintler's saved Backlog preview.

| Screen | What the reference confirms | Sprintler gap or design decision |
| --- | --- | --- |
| [Workspace shell](workspace-shell.md) | A persistent collapse button in the header, Spaces in the sidebar, and local tabs under the Space name. | Keep these navigation levels and limit the visible tabs to supported views. |
| [Scrum Backlog](scrum-backlog.md) | Sprint and unplanned sections have separate headers, counts, selection, and add actions. | Sprintler shows full and visible totals and supports multi-issue moves through Move to. Cross-section drag and drop is still planned. |
| [Scrum Board](scrum-board.md) | Workflow columns have counts and cards lead with the issue title. Type, key, priority, and assignee are secondary. | Sprintler should use that information hierarchy and count work in the columns that represent its status. |
| [Issue detail](issue-detail.md) | The title and content lead, with discussions below and status and details at the side. | Use the existing full-page, read-first design and preserve a clear return path. |
| [Create issue](create-issue.md) | Space, type, and title establish what is being created. Context matters when launching Create from a view. | Global Create defaults to Backlog in Scrum. Add issue inside a sprint or board column uses that context. |

[Atlassian navigation screenshots](https://support.atlassian.com/jira-software-cloud/docs/what-is-the-new-navigation-in-jira/) · [Atlassian creation screenshots](https://support.atlassian.com/jira-software-cloud/docs/create-a-work-item-and-a-subtask/) · [Jira backlog behavior](https://support.atlassian.com/jira-software-cloud/docs/use-your-scrum-backlog/)

## Public and account

| Screen | Entry |
| --- | --- |
| [Landing](landing.md) | `/` |
| [Pricing](pricing.md) | `/pricing` |
| [Sign in](sign-in.md) | `/sign-in` |
| [Sign up](sign-up.md) | `/sign-up` |
| [Forgot password](forgot-password.md) | `/forgot-password` |
| [Reset password](reset-password.md) | `/reset-password` |
| [Accept invitation](accept-invitation.md) | `/invite/[token]` |
| [Personal settings](personal-settings.md) | `/settings` |

## Workspaces and navigation

| Screen | Entry |
| --- | --- |
| [Workspaces](workspaces.md) | `/workspaces` |
| [Workspace shell](workspace-shell.md) | Shared by all workspace views |
| [Workspace search](workspace-search.md) | Search in the shared header |
| [Spaces directory](spaces-directory.md) | `/workspaces/[id]` |
| [Create Space](create-space.md) | New space in the directory or sidebar |
| [Workspace settings](workspace-settings.md) | `/workspaces/[id]/settings` |
| [Workspace error](workspace-error.md) | Workspace recovery screen |

## Space views and issues

The route for Space views is `/workspaces/[id]/projects/[projectId]`. The existing route uses `projects` internally and the UI says **Spaces**.

| Screen | Entry |
| --- | --- |
| [Scrum Board](scrum-board.md) | `?view=board` in a Scrum Space |
| [Kanban Board](kanban-board.md) | `?view=board` in a Kanban Space |
| [Scrum Backlog](scrum-backlog.md) | `?view=backlog` |
| [Issues](issues.md) | `?view=issues` |
| [Issue detail](issue-detail.md) | `/[organization]/issue/[key]/[title-slug]` |
| [Create issue](create-issue.md) | Header Create or a view's Add issue action |
| [Labels](issue-types.md) | Settings → Issues → Labels |
| [Saved answers](issue-fields.md) | Older issues with saved answers |
| [Space settings](space-settings.md) | `?view=settings` |
| [CSV import](csv-import.md) | Import in Space settings |

## Sprint actions

| Screen | Entry |
| --- | --- |
| [Plan or edit a sprint](plan-sprint.md) | New sprint or Edit sprint in Backlog |
| [Start a sprint](start-sprint.md) | Start sprint on a planned sprint |
| [Complete a sprint](complete-sprint.md) | Complete sprint on Board or Backlog |
| [Sprint results](sprint-results.md) | Completed sprints in Backlog |
