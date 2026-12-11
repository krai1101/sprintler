# Sprintler product and launch plan

Sprintler is a $2 USD per user per month issue tracker for software teams of 5–25 people. A team can bring in its existing backlog, invite colleagues, plan a sprint or run a continuous Kanban board, and review what shipped. The first paid release should let a team complete that loop without a walkthrough.

The product model is **Workspace → Space → Issues**. A workspace owns members and billing. A Space is one team's Scrum or Kanban work area. Board, Backlog, and Issues are views over the same records. An epic groups related work across sprints, and a sprint groups work for a specific period. Use **Space** in customer-facing copy. Existing `/projects/` routes and the internal `project` model support current links and data.

See the [feature specification](features.md) for workflow requirements, current implementation status, and acceptance checks. The [feature research](feature-research.md) records the Jira and open-source comparisons that informed the scope.

## UI system

Use shadcn/ui as the component foundation. Reuse shared layouts and issue controls across Board, Backlog, Issues, and Settings.

- **App shell.** Use a flat collapsible sidebar for Space navigation and a single global bar for search, Create, and the account menu. Put view-specific search, filters, and actions below the Space tabs. Use a navigation drawer on smaller screens.
- **Layout patterns.** Give the Board a full-width canvas and use a consistent row layout for Backlog and Issues. Use a narrower reading width for Settings forms. Open issue details as a full page with description, children, and activity on the left and metadata on the right. Stack them at narrow widths. Use an explicit Edit action for the full form.
- **Visual tokens.** Define semantic colors, typography, spacing, control sizes, borders, and focus styles once for light and dark themes. Use neutral surfaces, subtle borders, and a single accent for primary actions. Give issue type, status, priority, and assignee the same appearance across cards, rows, filters, and details. Pair color with text or an icon so meaning survives a theme change.
- **Shared components.** Build the issue card, issue row, status and assignee pickers, filter bar, issue details, and feedback states from shadcn/ui primitives. Reuse the same menu, button, form, and confirmation patterns. A status picker should look and behave the same wherever it appears.
- **Interaction and feedback.** Use inline edits for frequent changes such as status and assignee. Put secondary actions in a menu and ask for confirmation before destructive actions. Use short labels, visible keyboard focus, and a keyboard alternative to dragging. Give each view a useful empty state and show errors near the action with a way to retry.
- **Verification.** Keep a small development preview of shared components and their states. Before the paid pilot, check the same issue flow in Board, Backlog, and Issues with keyboard navigation, narrow screens, and both themes. Watch pilot users create, assign, and move an issue without guidance.

## Pricing and billing

- Charge **$2 USD per user per month**, on one subscription and invoice per workspace. The owner counts as a seat. Bill accepted members only. Pending invitations do not count toward the invoice.
- Start with a **14-day trial with no card required**. Keep trial dates and current seat count visible in workspace settings. Owners can subscribe at any time.
- Show the current billable seats, estimated next invoice, and how additions are prorated before the owner authorizes an invitation that will add a seat when accepted. Reduce the recurring seat count at renewal after a member is removed. Keep billing changes in the workspace and use hosted checkout and a customer portal for payment details, invoices, and cancellation.
- Keep access through the paid period after cancellation. After trial expiry or the payment retry window ends, switch to read-only access for 30 days so the owner can subscribe again or export. Publish the export and deletion timeline before launch.
- Confirm provider availability and costs for the selling entity before implementation. At this price, check net revenue for a 5-seat workspace ($10 gross per month) against payment fees, hosting, email, and expected support time. Use paid pilot data to validate the economics before opening public signup. A provider with per-seat subscriptions and a customer portal can cover the payment UI. [Stripe Checkout documentation](https://docs.stripe.com/payments/checkout/pricing-table)

## Build and release

| Milestone | Done when |
| --- | --- |
| 1. Foundation | The shared app shell, page layouts, and theme tokens are in place. Better Auth supports signup, verified email, sign-in, and password reset. An owner can invite a colleague and create a Space. Tests confirm users cannot read or change data outside their workspace. |
| 2. Issue tracking | A team can create an epic, break it into issues and subtasks, assign work, move it across the board, and find it again. Comments and activity are visible on the issue page. |
| 3. Scrum and migration | A team can preview and import a Jira CSV, plan and complete a sprint, carry work forward, and review the historical results. Run a private pilot with a few teams through two sprint cycles. |
| 4. Paid pilot | Owners can subscribe at the published price and manage payment and cancellation. Verify invites, seat changes, failed payments, renewals, private attachments, and export in staging. Ask pilot teams to pay the published price and observe where onboarding, daily use, or billing breaks down. |
| 5. Public launch | Publish pricing, support contact, terms, and privacy information. Set up error alerts and backup monitoring, and perform a restore into a separate environment. Review migration and rollback steps. Validate that teams can get from signup to a first completed sprint without handholding. [Supabase backup documentation](https://supabase.com/docs/guides/platform/backups) |

During the pilot, track invite acceptance, teams that create a Space and add real work, first completed sprint, return for a second sprint, paid conversion, and support time. Use those signals to decide whether to improve onboarding, migration, or the sprint workflow before adding features.

## Implementation

Deploy Sprintler as one Next.js application on Vercel. The frontend and backend API share a deployment and public origin.

- **Frontend (`src/app`)** uses Next.js, TypeScript, shadcn/ui, and Tailwind. Browser code calls Sprintler's same-origin `/api` endpoints for application data.
- **Backend API (`src/app/api`)** exposes HTTP endpoints and delegates to server-only modules in `src/server`. The server modules own Better Auth, sessions, validation, workspace permissions, business logic, and billing webhooks. Server-rendered pages may call the same server services without an HTTP round trip. UI code does not import database modules.
- **Supabase PostgreSQL** is the hosted database. The backend connects over PostgreSQL using Drizzle and uses versioned migrations. Database credentials stay in backend and migration environments. Supabase Auth, the Data API, and browser database clients are outside the architecture. Use separate staging and production databases.
- **Cloudflare R2** will store images and files in private buckets. The API checks workspace permissions before issuing short-lived URLs for direct file transfer. Store attachment metadata and issue associations in PostgreSQL. Verify the uploaded object and size before publishing its metadata. Include attachment references in workspace export and document how owners retrieve the files. [Cloudflare R2 documentation](https://developers.cloudflare.com/r2/api/s3/presigned-urls/)

Organize the backend as a modular monolith with modules for workspaces, projects, issues, sprints, and billing. Keep database queries, permissions, and domain logic inside the backend.

The existing schema covers auth, workspaces, memberships, invitations, projects, statuses, issues, comments, issue events, sprints, sprint results, subscriptions, and billing events. Scope queries to the workspace and require both ends of an issue relationship to belong to the same Space. Use transactions for issue numbering, bulk sprint assignment, and sprint completion. Reconcile billing from verified provider events and make repeated deliveries safe. Cover permission boundaries, issue hierarchy, sprint completion, and billing state changes with integration tests.
