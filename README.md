# Sprintler

Sprintler is an issue tracker and sprint planner. Run Scrum sprints or manage continuous work on a Kanban board.

## Try the shared demo

The hosted demo link will be added after deployment.

Email `demo@example.test`

Password `TrySprintlerDemo!`

Changes are visible to other demo visitors.

Northstar Studio has two sample spaces. **Field Guide** uses Scrum and **Support Desk** uses Kanban.

## What you can do

- Plan sprints, prioritize the backlog, and move issues across a board.
- Assign issues, organize them with labels and sub-issues, and discuss work in comment threads.
- Manage organization and space membership and export data as CSV.

## Run locally

Use Node.js 22, npm, and PostgreSQL. Copy [`.env.example`](.env.example) to `.env.local` and set the following values.

| Variable | Value |
| --- | --- |
| `DATABASE_URL` | Your PostgreSQL connection string |
| `BETTER_AUTH_URL` | `http://localhost:3000` |
| `BETTER_AUTH_SECRET` | A randomly generated secret of at least 32 characters |

```sh
npm ci
npm run db:migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000) and create a local account. If migrations need a separate connection, set `DATABASE_MIGRATION_URL`.

## Development checks

```sh
npm run lint
npm run typecheck
npm run build
```

Sprintler uses Next.js, PostgreSQL, Drizzle, and Better Auth.
