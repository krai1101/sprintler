CREATE TABLE "sprintler"."issue_field_layout" (
	"project_id" uuid NOT NULL,
	"type_key" text NOT NULL,
	"fields" jsonb NOT NULL,
	"revision" integer NOT NULL,
	CONSTRAINT "issue_field_layout_project_id_type_key_pk" PRIMARY KEY("project_id","type_key")
);
--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD COLUMN "custom_fields" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "sprintler"."issue_field_layout" ADD CONSTRAINT "issue_field_layout_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "sprintler"."project"("id") ON DELETE cascade ON UPDATE no action;