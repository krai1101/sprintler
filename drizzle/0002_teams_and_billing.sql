CREATE TABLE "sprintler"."billing_event" (
	"id" text PRIMARY KEY NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sprintler"."invitation" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "sprintler"."workspace_role" NOT NULL,
	"token_hash" text NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "invitation_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "sprintler"."subscription" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"stripe_customer_id" text,
	"stripe_subscription_id" text,
	"checkout_session_id" text,
	"status" text DEFAULT 'unsubscribed' NOT NULL,
	"quantity" integer DEFAULT 0 NOT NULL,
	"period_ends_at" timestamp with time zone,
	"past_due_at" timestamp with time zone,
	"cancel_at_period_end" boolean DEFAULT false NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "subscription_stripe_customer_id_unique" UNIQUE("stripe_customer_id"),
	CONSTRAINT "subscription_stripe_subscription_id_unique" UNIQUE("stripe_subscription_id")
);
--> statement-breakpoint
ALTER TABLE "sprintler"."issue" DROP CONSTRAINT "issue_status_id_status_id_fk";
--> statement-breakpoint
ALTER TABLE "sprintler"."issue" DROP CONSTRAINT "issue_sprint_id_sprint_id_fk";
--> statement-breakpoint
ALTER TABLE "sprintler"."workspace" ADD COLUMN "trial_ends_at" timestamp with time zone DEFAULT now() + interval '14 days' NOT NULL;--> statement-breakpoint
ALTER TABLE "sprintler"."invitation" ADD CONSTRAINT "invitation_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."invitation" ADD CONSTRAINT "invitation_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "sprintler"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."subscription" ADD CONSTRAINT "subscription_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "invitation_workspace_idx" ON "sprintler"."invitation" USING btree ("workspace_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "invitation_pending_email_idx" ON "sprintler"."invitation" USING btree ("workspace_id","email") WHERE "sprintler"."invitation"."accepted_at" is null and "sprintler"."invitation"."revoked_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "issue_project_id_idx" ON "sprintler"."issue" USING btree ("project_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "sprint_project_id_idx" ON "sprintler"."sprint" USING btree ("project_id","id");--> statement-breakpoint
CREATE UNIQUE INDEX "status_project_id_idx" ON "sprintler"."status" USING btree ("project_id","id");--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_project_status_fk" FOREIGN KEY ("project_id","status_id") REFERENCES "sprintler"."status"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_project_sprint_fk" FOREIGN KEY ("project_id","sprint_id") REFERENCES "sprintler"."sprint"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_project_parent_fk" FOREIGN KEY ("project_id","parent_id") REFERENCES "sprintler"."issue"("project_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "membership_single_owner_idx" ON "sprintler"."membership" USING btree ("workspace_id") WHERE "sprintler"."membership"."role" = 'owner';
