CREATE TABLE "sprintler"."issue_label" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "issue_label_name_length" CHECK (length("sprintler"."issue_label"."name") between 1 and 60),
	CONSTRAINT "issue_label_color_format" CHECK ("sprintler"."issue_label"."color" ~ '^#[0-9a-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "sprintler"."issue_label_assignment" (
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"issue_id" uuid NOT NULL,
	"label_id" uuid NOT NULL,
	CONSTRAINT "issue_label_assignment_project_id_issue_id_label_id_pk" PRIMARY KEY("project_id","issue_id","label_id")
);
--> statement-breakpoint
ALTER TABLE "sprintler"."issue_label" ADD CONSTRAINT "issue_label_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "issue_label_workspace_id_idx" ON "sprintler"."issue_label" USING btree ("workspace_id","id");--> statement-breakpoint
ALTER TABLE "sprintler"."issue_label_assignment" ADD CONSTRAINT "issue_label_assignment_project_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "sprintler"."project"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue_label_assignment" ADD CONSTRAINT "issue_label_assignment_issue_fk" FOREIGN KEY ("project_id","issue_id") REFERENCES "sprintler"."issue"("project_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue_label_assignment" ADD CONSTRAINT "issue_label_assignment_label_fk" FOREIGN KEY ("workspace_id","label_id") REFERENCES "sprintler"."issue_label"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "issue_label_workspace_name_idx" ON "sprintler"."issue_label" USING btree ("workspace_id",lower("name"));--> statement-breakpoint
CREATE INDEX "issue_label_assignment_label_idx" ON "sprintler"."issue_label_assignment" USING btree ("workspace_id","label_id");
