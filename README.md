# Sprintler

See the [product and launch plan](docs/product.md), [feature specification](docs/features.md), and [Jira and open-source feature research](docs/feature-research.md).

The [screen specifications](docs/ui/screens/README.md) document each app view and its acceptance checks.

Run these commands from the repository root:

```sh
npm ci
npm run db:migrate
npm run dev
```

Open http://localhost:3000. To verify a change locally:

```sh
npm run lint
npm run typecheck
npm run build
```

The UI and API share one Vercel deployment. Keep server secrets in the root `.env.local`, using [.env.example](.env.example) as a reference. Use a development PostgreSQL database for local work. Set `BETTER_AUTH_URL` to the origin you open in the browser. Generate `BETTER_AUTH_SECRET` with a cryptographically secure generator and use at least 32 characters.

`npm run db:migrate` applies the checked-in Drizzle migrations. It uses `DATABASE_MIGRATION_URL` when set and otherwise uses `DATABASE_URL`. Use a direct or session-pooled connection for migrations. Use the transaction pooler for the deployed app. Generate a migration with `npm run db:generate` after changing the schema.

Database records live in the `sprintler` schema. The migration journal has its own `sprintler_migrations` schema. For Supabase hosts, the app and migration CLI verify TLS against the bundled [Supabase root CA](https://supabase-downloads.s3-ap-southeast-1.amazonaws.com/prod/ssl/prod-ca-2021.crt).

## Verify an end-to-end flow

Use a disposable PostgreSQL database, apply the migrations, and start the dev app on port 3091 with `BETTER_AUTH_URL=http://localhost:3091`. Leave email and billing provider variables unset for this fixture test. Set `SPRINTLER_SMOKE_ALLOW_FIXTURES=1` and run `npm run test:smoke`. The smoke test creates test accounts and workspaces and verifies permissions, issue tracking, sprint carryover, and data portability.

## Configure a paid pilot

1. Set `RESEND_API_KEY` and `EMAIL_FROM` with a verified sender before enabling public signup. These enable email verification, password reset, and invitations. In development without these values, signup works locally and the workspace settings return an invitation link for testing.
2. Add a Stripe recurring price for **$2 USD per seat per month**. Put its ID in `STRIPE_PRICE_ID`. Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`, configure the billing portal, and register `/api/billing/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, and `customer.subscription.created`, `customer.subscription.updated`, and `customer.subscription.deleted`.
3. Set `CRON_SECRET` in Vercel. The scheduled task keeps accepted seat counts in sync if an earlier update could not reach Stripe. Complete checkout, renewal, cancellation, failed payment, and mailbox delivery checks in staging before accepting customer payments.
4. Publish the support contact, business terms, privacy notice, and data retention policy before opening public signup. Keep staging and production on separate databases. Verify a restore into a separate environment.

Private Cloudflare R2 storage is reserved for the attachment milestone.
