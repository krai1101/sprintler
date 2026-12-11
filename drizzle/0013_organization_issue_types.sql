CREATE TABLE "sprintler"."organization_issue_field_layout" (
	"workspace_id" uuid NOT NULL,
	"type_key" text NOT NULL,
	"fields" jsonb NOT NULL,
	"revision" integer NOT NULL,
	CONSTRAINT "organization_issue_field_layout_workspace_id_type_key_pk" PRIMARY KEY("workspace_id","type_key")
);
--> statement-breakpoint
CREATE TABLE "sprintler"."starter_issue_type_setting" (
	"workspace_id" uuid NOT NULL,
	"type_key" "sprintler"."issue_type" NOT NULL,
	"name" text NOT NULL,
	"description" text NOT NULL,
	"icon" text NOT NULL,
	"color" text NOT NULL,
	"archived_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "starter_issue_type_setting_workspace_id_type_key_pk" PRIMARY KEY("workspace_id","type_key")
);
--> statement-breakpoint
DROP INDEX "sprintler"."custom_issue_type_workspace_name_idx";--> statement-breakpoint
ALTER TABLE "sprintler"."custom_issue_type" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "sprintler"."organization_issue_field_layout" ADD CONSTRAINT "organization_issue_field_layout_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."starter_issue_type_setting" ADD CONSTRAINT "starter_issue_type_setting_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "custom_issue_type_workspace_name_idx" ON "sprintler"."custom_issue_type" USING btree ("workspace_id",lower("name")) WHERE "sprintler"."custom_issue_type"."deleted_at" is null;
--> statement-breakpoint
-- Promote identical space layouts without picking a winner between different sets of fields.
WITH candidates AS (
	SELECT DISTINCT p.workspace_id, l.type_key, l.fields
	FROM sprintler.issue_field_layout l
	JOIN sprintler.project p ON p.id = l.project_id
	WHERE p.archived_at IS NULL AND l.fields <> '[]'::jsonb
		AND (
			l.type_key IN ('epic', 'story', 'task', 'bug', 'subtask')
			OR EXISTS (
				SELECT 1 FROM sprintler.custom_issue_type t
				WHERE t.id::text = l.type_key AND t.workspace_id = p.workspace_id
			)
		)
), unambiguous AS (
	SELECT workspace_id, type_key
	FROM candidates
	GROUP BY workspace_id, type_key
	HAVING count(*) = 1
)
INSERT INTO sprintler.organization_issue_field_layout (workspace_id, type_key, fields, revision)
SELECT c.workspace_id, c.type_key, c.fields, 1
FROM candidates c
JOIN unambiguous u USING (workspace_id, type_key);
