CREATE TYPE "sprintler"."space_role" AS ENUM('admin', 'member');--> statement-breakpoint
CREATE TABLE "sprintler"."space_member" (
	"workspace_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" "sprintler"."space_role" NOT NULL,
	CONSTRAINT "space_member_project_id_user_id_pk" PRIMARY KEY("project_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "sprintler"."project" ADD COLUMN "slug" text;--> statement-breakpoint
ALTER TABLE "sprintler"."workspace" ADD COLUMN "slug" text;--> statement-breakpoint
WITH candidates AS (
  SELECT id, created_at, rtrim(left(trim(both '-' from regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')), 60), '-') AS slug
  FROM sprintler.workspace
), ranked AS (
  SELECT *, row_number() OVER (PARTITION BY slug ORDER BY created_at, id) AS position
  FROM candidates
)
UPDATE sprintler.workspace AS w
SET slug = CASE
  WHEN position = 1 AND ranked.slug NOT LIKE 'org-migrated-%'
    AND ranked.slug NOT IN ('', 'api', 'forgot-password', 'invite', 'organizations', 'pricing', 'reset-password', 'settings', 'sign-in', 'sign-up', 'workspaces')
  THEN ranked.slug ELSE 'org-migrated-' || w.id::text END
FROM ranked WHERE w.id = ranked.id;--> statement-breakpoint
WITH candidates AS (
  SELECT id, workspace_id, created_at, rtrim(left(trim(both '-' from regexp_replace(lower(name), '[^a-z0-9]+', '-', 'g')), 60), '-') AS slug
  FROM sprintler.project
), ranked AS (
  SELECT *, row_number() OVER (PARTITION BY workspace_id, slug ORDER BY created_at, id) AS position
  FROM candidates
)
UPDATE sprintler.project AS p
SET slug = CASE WHEN position = 1 AND ranked.slug <> '' AND ranked.slug NOT LIKE 'space-migrated-%'
  THEN ranked.slug ELSE 'space-migrated-' || p.id::text END
FROM ranked WHERE p.id = ranked.id;--> statement-breakpoint
ALTER TABLE "sprintler"."project" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "sprintler"."workspace" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "project_workspace_id_idx" ON "sprintler"."project" USING btree ("workspace_id","id");--> statement-breakpoint
ALTER TABLE "sprintler"."space_member" ADD CONSTRAINT "space_member_project_fk" FOREIGN KEY ("workspace_id","project_id") REFERENCES "sprintler"."project"("workspace_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."space_member" ADD CONSTRAINT "space_member_organization_member_fk" FOREIGN KEY ("workspace_id","user_id") REFERENCES "sprintler"."membership"("workspace_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "space_member_workspace_user_idx" ON "sprintler"."space_member" USING btree ("workspace_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "project_workspace_slug_idx" ON "sprintler"."project" USING btree ("workspace_id","slug");--> statement-breakpoint
CREATE UNIQUE INDEX "workspace_slug_idx" ON "sprintler"."workspace" USING btree ("slug");--> statement-breakpoint
ALTER TABLE "sprintler"."project" ADD CONSTRAINT "project_slug_format" CHECK (length("sprintler"."project"."slug") <= 60 and "sprintler"."project"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');--> statement-breakpoint
ALTER TABLE "sprintler"."workspace" ADD CONSTRAINT "workspace_slug_format" CHECK (length("sprintler"."workspace"."slug") <= 60 and "sprintler"."workspace"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$');--> statement-breakpoint
INSERT INTO sprintler.space_member (workspace_id, project_id, user_id, role)
SELECT p.workspace_id, p.id, m.user_id,
  (CASE WHEN m.role IN ('owner', 'admin') THEN 'admin' ELSE 'member' END)::sprintler.space_role
FROM sprintler.project AS p JOIN sprintler.membership AS m ON m.workspace_id = p.workspace_id;
