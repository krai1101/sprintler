# Workspace shell

**Entry** Shared layout for workspace and Space screens

Give every daily work view a consistent place for navigation, search, and creation.

## What to show

- [Search](workspace-search.md) and Create issue icons beside the organization switcher. When the sidebar is collapsed or on mobile, place the icons in the content header.
- A flat sidebar with the workspace switcher, named Spaces, All spaces, and Workspace settings. Highlight the current destination. Use a sheet for narrow-screen navigation.
- The Space name and its view navigation above the daily work toolbar. Scrum has Board, Backlog, Issues, and Settings. Kanban has Board, Issues, and Settings.
- Shared shadcn/ui controls, visible focus, neutral surfaces, and a single blue primary accent in light and dark mode.

## Acceptance checks

- Drag the sidebar edge to resize, or click it to collapse. Dragging below its minimum also collapses it. Reopen it from the content header, beside the breadcrumb on issue pages. The mobile sheet restores focus to its trigger when dismissed.
- Links, search, and issue opening work by keyboard. Loading and error states preserve or recover navigation.
- Theme overrides live in [Personal settings](personal-settings.md). The workspace header has one global Create action.

**References** Jira collects search and creation in top navigation. Linear uses context-based sidebar destinations. [Jira navigation](https://support.atlassian.com/jira-software-cloud/docs/navigate-to-your-work/) · [Linear team pages](https://linear.app/docs/default-team-pages) · [WAI modal pattern](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)
