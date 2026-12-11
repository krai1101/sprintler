CREATE TABLE "sprintler"."custom_issue_type" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"base_type" "sprintler"."issue_type" NOT NULL,
	"color" text NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sprintler"."issue_template" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"type" "sprintler"."issue_type" NOT NULL,
	"custom_type_id" uuid,
	"priority" "sprintler"."issue_priority" NOT NULL,
	"archived_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD COLUMN "custom_type_id" uuid;--> statement-breakpoint
ALTER TABLE "sprintler"."custom_issue_type" ADD CONSTRAINT "custom_issue_type_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue_template" ADD CONSTRAINT "issue_template_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue_template" ADD CONSTRAINT "issue_template_custom_type_id_custom_issue_type_id_fk" FOREIGN KEY ("custom_type_id") REFERENCES "sprintler"."custom_issue_type"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_issue_type_workspace_name_idx" ON "sprintler"."custom_issue_type" USING btree ("workspace_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "issue_template_workspace_name_idx" ON "sprintler"."issue_template" USING btree ("workspace_id",lower("name"));--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_custom_type_id_custom_issue_type_id_fk" FOREIGN KEY ("custom_type_id") REFERENCES "sprintler"."custom_issue_type"("id") ON DELETE no action ON UPDATE no action;