# Sprintler design system

Sprintler serves software teams that need to decide what to work on, move that work through a shared workflow, and review what shipped. The product uses **Workspace**, **Space**, **Backlog**, **Board**, and **Issues** consistently from the landing page to the app.

## Color and type

| Role | Light theme | Use |
| --- | --- | --- |
| Surface | `#ffffff` | App bar, sidebar, reading surfaces, and controls |
| Canvas | `#f6f6f7` | Board lanes, grouped issue headers, and secondary surfaces |
| Ink | `#202126` | Headings, content, and active text |
| Border | `#e4e4e7` | Boundaries between surfaces and dividers between rows |
| Charcoal | `#27272a` | Primary actions, current view, active sprint |

Inter is the shared sans-serif for headings, body text, and controls. Use 14 px for controls and rows, 16 px for longer text on the public site, and 24–28 px for Space and issue titles. The landing headline is the largest type and scales with available width. Use tabular numbers for sprint counts and progress. Body copy should fit within 80 characters per line. Theme tokens live in [globals.css](src/app/globals.css). The app follows system appearance until the user selects a preference under Personal settings.

## Layout

- **Public pages.** Keep the offer and call to action left aligned. Give the sprint walkthrough the adjacent column on wide screens and place it below the introduction on small screens. The walkthrough shows one story moving through planning and workflow, with sprint and status displayed independently.
- **App shell.** Place the brand and collapse button at the top of the full-height desktop sidebar, the workspace switch above the Space list, and workspace settings at the foot of navigation. Inset the work area into a single bordered surface. Its header holds the current destination, search, Create, and the account menu. Scroll the work area beneath that header. The workspace drawer serves narrow screens.
- **Space.** Use a compact heading and tabs, then give the remaining width to work. Show active sprint progress in a shallow strip above the Board. The Backlog groups work by sprint or by unplanned placement. Use horizontal rules to separate issue rows and align estimates, status, priority, and assignee. Mark the active sprint with a neutral leading edge and an Active label.
- **Issue.** Lead with its title and Edit action. Keep description, related issues, and activity in the reading column. Give status, assignee, and priority direct controls in the properties rail. The composer opens with title, description, type, status, assignee, and priority visible.
- **Settings.** Use the shared settings frame and scroll the content below its header. Center forms and personal settings in a 39 rem column. Use the wide layout for the Spaces directory. Stack sections and group related controls in bordered cards. Rows put the label and description first and the action on the right on larger screens. Keep Back to app and search above the scrollable navigation list.
- **Loading.** Keep workspace navigation available while a view loads. Use placeholders shaped like the content and show save indicators on the relevant controls.

Use shadcn controls and Tabler Icons. Pair color with a text label or icon, keep focus visible, and tie motion to an action. The [Tabler Icons MIT license](public/licenses/tabler-icons.txt) ships with the app.
