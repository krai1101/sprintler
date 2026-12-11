import "server-only";

import { timingSafeEqual } from "node:crypto";
import { and, count, eq, inArray } from "drizzle-orm";
import Stripe from "stripe";
import { settingsHref } from "@/lib/settings-navigation";
import { organizationPath } from "@/lib/organization-paths";
import { ApiError } from "./api";
import { getDatabase } from "./db";
import { billingEvent, membership, subscription, workspace } from "./db/schema";
import { publicOrigin } from "./email";
import type { Database, Transaction } from "./projects";

type Queryable = Database | Transaction;
type Subscription = typeof subscription.$inferSelect;
const day = 86_400_000;
const recoveryDays = 7;
const exportWindowDays = 30;
const billableStatuses = ["active", "trialing", "past_due"];
const closedStatuses = ["canceled", "incomplete_expired", "unpaid", "paused", "unsubscribed"];

export function billingConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_PRICE_ID && process.env.STRIPE_WEBHOOK_SECRET);
}

function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || !billingConfigured()) throw new ApiError(503, "Billing is not configured.");
  return new Stripe(key, { timeout: 8000, maxNetworkRetries: 1 });
}

function stripePriceId() {
  return process.env.STRIPE_PRICE_ID!;
}

function readOnlyWindow(from: Date, now: number) {
  const readUntil = new Date(from.getTime() + exportWindowDays * day);
  return { canWrite: false, canReadProjects: now < readUntil.getTime(), readUntil };
}

function windowFor(trialEndsAt: Date, current?: Subscription, now = Date.now()) {
  const writable = { canWrite: true, canReadProjects: true, readUntil: null };
  if (current?.status === "active" || current?.status === "trialing") {
    return current.cancelAtPeriodEnd && current.periodEndsAt && current.periodEndsAt.getTime() <= now
      ? { state: "read_only" as const, ...readOnlyWindow(current.periodEndsAt, now) }
      : { state: "active" as const, ...writable };
  }
  if (current?.status === "past_due") {
    const retryEndsAt = new Date((current.pastDueAt ?? current.updatedAt).getTime() + recoveryDays * day);
    return { state: "past_due" as const, ...(retryEndsAt.getTime() > now ? writable : readOnlyWindow(retryEndsAt, now)), retryEndsAt };
  }
  if (trialEndsAt.getTime() > now && !current?.stripeSubscriptionId) return { state: "trial" as const, ...writable };
  return {
    state: "read_only" as const,
    ...readOnlyWindow(current?.stripeSubscriptionId ? current.periodEndsAt ?? current.updatedAt : trialEndsAt, now),
  };
}

export async function billingAccess(workspaceId: string, db: Queryable = getDatabase()) {
  const [row] = await db.select({ trialEndsAt: workspace.trialEndsAt, current: subscription }).from(workspace)
    .leftJoin(subscription, eq(workspace.id, subscription.workspaceId)).where(eq(workspace.id, workspaceId));
  if (!row) throw new ApiError(404, "Workspace not found.");
  if (!billingConfigured()) return {
    state: "unconfigured" as const, canWrite: true, canReadProjects: true, readUntil: null,
    trialEndsAt: row.trialEndsAt, current: row.current,
  };
  return { ...windowFor(row.trialEndsAt, row.current ?? undefined), trialEndsAt: row.trialEndsAt, current: row.current };
}

export async function requireWorkspaceRead(workspaceId: string, db: Queryable = getDatabase()) {
  if (!billingConfigured()) return;
  if (!(await billingAccess(workspaceId, db)).canReadProjects) {
    throw new ApiError(402, "Space access is paused. Ask the owner to reactivate the workspace.");
  }
}

export async function requireWorkspaceWrite(workspaceId: string, db: Queryable = getDatabase()) {
  if (!billingConfigured()) return;
  if (!(await billingAccess(workspaceId, db)).canWrite) {
    throw new ApiError(402, "This workspace is read-only. Ask the owner to manage billing.");
  }
}

async function authorizeOwner(tx: Queryable, workspaceId: string, userId: string) {
  const [actor] = await tx.select({ role: membership.role, slug: workspace.slug }).from(membership)
    .innerJoin(workspace, eq(workspace.id, membership.workspaceId))
    .where(and(eq(membership.workspaceId, workspaceId), eq(membership.userId, userId)));
  if (!actor) throw new ApiError(404, "Workspace not found.");
  if (actor.role !== "owner") throw new ApiError(403, "Only the workspace owner can manage billing.");
  return actor;
}

async function lockBillingRow(tx: Transaction, workspaceId: string) {
  const [record] = await tx.select({ id: workspace.id }).from(workspace).where(eq(workspace.id, workspaceId)).for("update");
  if (!record) throw new ApiError(404, "Workspace not found.");
}

async function seatCount(db: Queryable, workspaceId: string) {
  const [{ seats }] = await db.select({ seats: count() }).from(membership).where(eq(membership.workspaceId, workspaceId));
  return seats;
}

export async function billingOverview(userId: string, workspaceId: string) {
  const db = getDatabase();
  await authorizeOwner(db, workspaceId, userId);
  const [access, seats] = await Promise.all([billingAccess(workspaceId), seatCount(db, workspaceId)]);
  return {
    configured: billingConfigured(), state: access.state, canWrite: access.canWrite,
    trialEndsAt: access.trialEndsAt, readUntil: access.readUntil,
    seats, monthlyCents: seats * 200, paidSeats: access.current?.quantity ?? 0,
    hasCustomer: Boolean(access.current?.stripeCustomerId), periodEndsAt: access.current?.periodEndsAt ?? null,
    cancelAtPeriodEnd: access.current?.cancelAtPeriodEnd ?? false,
    retryEndsAt: "retryEndsAt" in access ? access.retryEndsAt ?? null : null,
  };
}

export async function beginCheckout(user: { id: string; email: string }, workspaceId: string) {
  await authorizeOwner(getDatabase(), workspaceId, user.id);
  const stripe = stripeClient();
  const price = await stripe.prices.retrieve(stripePriceId());
  if (!price.active || price.currency !== "usd" || price.unit_amount !== 200 || price.recurring?.interval !== "month" ||
      price.recurring.interval_count !== 1 || price.recurring.usage_type !== "licensed") {
    throw new ApiError(503, "The billing price does not match the $2 per seat monthly plan.");
  }
  return getDatabase().transaction(async (tx) => {
    await lockBillingRow(tx, workspaceId);
    const organization = await authorizeOwner(tx, workspaceId, user.id);
    const [current] = await tx.select().from(subscription).where(eq(subscription.workspaceId, workspaceId));
    if (current?.stripeSubscriptionId && !closedStatuses.includes(current.status)) {
      throw new ApiError(409, "This workspace already has a subscription. Use the billing portal.");
    }
    if (current?.checkoutSessionId) {
      const previous = await stripe.checkout.sessions.retrieve(current.checkoutSessionId);
      if (previous.status === "open" && previous.url) return { url: previous.url };
      if (previous.status === "complete") throw new ApiError(409, "Your payment is being confirmed. Refresh billing shortly.");
    }
    const seats = await seatCount(tx, workspaceId);
    const settings = publicOrigin() + settingsHref("billing", organizationPath(organization.slug));
    const session = await stripe.checkout.sessions.create({
      mode: "subscription", client_reference_id: workspaceId,
      ...(current?.stripeCustomerId ? { customer: current.stripeCustomerId } : { customer_email: user.email }),
      line_items: [{ price: price.id, quantity: Math.max(seats, 1) }],
      subscription_data: { metadata: { workspaceId } }, metadata: { workspaceId },
      success_url: settings + "&billing=success", cancel_url: settings,
    });
    if (!session.url) throw new ApiError(502, "Could not open checkout.");
    await tx.insert(subscription).values({ workspaceId, checkoutSessionId: session.id })
      .onConflictDoUpdate({ target: subscription.workspaceId, set: { checkoutSessionId: session.id, updatedAt: new Date() } });
    return { url: session.url };
  });
}

export async function openBillingPortal(userId: string, workspaceId: string) {
  const db = getDatabase();
  const organization = await authorizeOwner(db, workspaceId, userId);
  const [current] = await db.select().from(subscription).where(eq(subscription.workspaceId, workspaceId));
  if (!current?.stripeCustomerId) throw new ApiError(409, "Subscribe before opening the billing portal.");
  const session = await stripeClient().billingPortal.sessions.create({
    customer: current.stripeCustomerId, return_url: publicOrigin() + settingsHref("billing", organizationPath(organization.slug)),
  });
  return { url: session.url };
}

export async function prepareBillingForWorkspaceDeletion(tx: Transaction, workspaceId: string) {
  const [current] = await tx.select().from(subscription).where(eq(subscription.workspaceId, workspaceId));
  if (!current) return;
  const terminal = (status: string) => status === "canceled" || status === "incomplete_expired";
  const subscriptionMessage = "End the subscription in Billing before deleting the organization.";
  if (current.stripeSubscriptionId && !terminal(current.status)) throw new ApiError(409, subscriptionMessage);
  if (!current.checkoutSessionId) return;

  const stripe = stripeClient();
  const checkout = await stripe.checkout.sessions.retrieve(current.checkoutSessionId);
  if (checkout.status === "expired") return;
  if (checkout.status === "open") {
    // Expiring an open checkout prevents a payment from completing after deletion.
    await stripe.checkout.sessions.expire(checkout.id);
    return;
  }
  const checkoutSubscription = typeof checkout.subscription === "string" ? checkout.subscription : checkout.subscription?.id;
  if (checkout.status !== "complete" || !checkoutSubscription) {
    throw new ApiError(409, "Checkout is still being confirmed. Check Billing before retrying.");
  }
  const remote = await stripe.subscriptions.retrieve(checkoutSubscription);
  if (!terminal(remote.status)) throw new ApiError(409, subscriptionMessage);
}

async function syncProviderSubscription(tx: Transaction, remote: Stripe.Subscription, workspaceId: string) {
  const [current] = await tx.select().from(subscription).where(eq(subscription.workspaceId, workspaceId));
  const customer = typeof remote.customer === "string" ? remote.customer : remote.customer.id;
  if (current?.stripeCustomerId && current.stripeCustomerId !== customer) return;
  if (current?.stripeSubscriptionId && current.stripeSubscriptionId !== remote.id) {
    if (!closedStatuses.includes(current.status)) return;
    if (closedStatuses.includes(remote.status)) return;
  }
  const item = remote.items.data.find((item) => item.price.id === stripePriceId());
  if (!item) return;
  const date = new Date();
  const values = {
    stripeCustomerId: customer, stripeSubscriptionId: remote.id, checkoutSessionId: null,
    status: remote.status, quantity: item.quantity ?? 1, periodEndsAt: new Date(item.current_period_end * 1000),
    pastDueAt: remote.status === "past_due" ? current?.pastDueAt ?? date : null,
    cancelAtPeriodEnd: remote.cancel_at_period_end, updatedAt: date,
  };
  await tx.insert(subscription).values({ workspaceId, ...values })
    .onConflictDoUpdate({ target: subscription.workspaceId, set: values });
}

export async function handleBillingEvent(payload: string, signature: string) {
  const stripe = stripeClient();
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    throw new ApiError(400, "Invalid Stripe signature.");
  }
  let workspaceId: string | undefined;
  let remoteId: string | undefined;
  if (event.type === "checkout.session.completed" || event.type === "checkout.session.async_payment_succeeded") {
    const session = event.data.object;
    workspaceId = session.metadata?.workspaceId;
    remoteId = typeof session.subscription === "string" ? session.subscription : session.subscription?.id;
  } else if (event.type === "customer.subscription.created" || event.type === "customer.subscription.updated" || event.type === "customer.subscription.deleted") {
    workspaceId = event.data.object.metadata.workspaceId;
    remoteId = event.data.object.id;
  }
  if (!workspaceId || !remoteId || !/^[0-9a-f-]{36}$/i.test(workspaceId)) return;
  const id = remoteId;
  const workspace = workspaceId;
  await getDatabase().transaction(async (tx) => {
    try {
      await lockBillingRow(tx, workspace);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return;
      throw error;
    }
    const [inserted] = await tx.insert(billingEvent).values({ id: event.id }).onConflictDoNothing().returning({ id: billingEvent.id });
    if (!inserted) return;
    const remote = await stripe.subscriptions.retrieve(id);
    if (remote.metadata.workspaceId !== workspace) return;
    await syncProviderSubscription(tx, remote, workspace);
  });
}

export async function reconcileSeats(workspaceId: string) {
  if (!billingConfigured()) return;
  const stripe = stripeClient();
  await getDatabase().transaction(async (tx) => {
    await lockBillingRow(tx, workspaceId);
    const [current] = await tx.select().from(subscription).where(eq(subscription.workspaceId, workspaceId));
    if (!current?.stripeSubscriptionId || !billableStatuses.includes(current.status)) return;
    const seats = Math.max(await seatCount(tx, workspaceId), 1);
    if (seats === current.quantity) return;
    const remote = await stripe.subscriptions.retrieve(current.stripeSubscriptionId);
    const item = remote.items.data.find((item) => item.price.id === stripePriceId());
    if (!item) return;
    if ((item.quantity ?? 1) === seats || !billableStatuses.includes(remote.status)) {
      await syncProviderSubscription(tx, remote, workspaceId);
      return;
    }
    const updated = await stripe.subscriptions.update(remote.id, {
      items: [{ id: item.id, quantity: seats }],
      proration_behavior: seats > (item.quantity ?? 1) ? "create_prorations" : "none",
    });
    await syncProviderSubscription(tx, updated, workspaceId);
  });
}

export async function reconcileAllSeats() {
  const rows = await getDatabase().select({ id: subscription.workspaceId }).from(subscription)
    .where(inArray(subscription.status, billableStatuses));
  let failed = 0;
  for (const row of rows) {
    try { await reconcileSeats(row.id); }
    catch { failed++; }
  }
  return { scanned: rows.length, failed };
}

export function verifyCron(request: Request) {
  const expected = process.env.CRON_SECRET;
  const supplied = request.headers.get("authorization");
  if (!expected || !supplied) throw new ApiError(401, "Unauthorized.");
  const a = Buffer.from("Bearer " + expected);
  const b = Buffer.from(supplied);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new ApiError(401, "Unauthorized.");
}
