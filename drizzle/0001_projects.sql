CREATE TYPE "sprintler"."issue_priority" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "sprintler"."issue_type" AS ENUM('epic', 'story', 'task', 'bug', 'subtask');--> statement-breakpoint
CREATE TYPE "sprintler"."project_kind" AS ENUM('scrum', 'kanban');--> statement-breakpoint
CREATE TYPE "sprintler"."sprint_phase" AS ENUM('planned', 'active', 'completed');--> statement-breakpoint
CREATE TYPE "sprintler"."status_category" AS ENUM('todo', 'in_progress', 'done');--> statement-breakpoint
CREATE TABLE "sprintler"."comment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"author_id" text,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sprintler"."issue" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"number" integer NOT NULL,
	"title" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"type" "sprintler"."issue_type" NOT NULL,
	"status_id" uuid NOT NULL,
	"priority" "sprintler"."issue_priority" DEFAULT 'medium' NOT NULL,
	"assignee_id" text,
	"reporter_id" text,
	"parent_id" uuid,
	"sprint_id" uuid,
	"points" integer,
	"board_rank" integer NOT NULL,
	"backlog_rank" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "issue_points_range" CHECK ("sprintler"."issue"."points" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "sprintler"."issue_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"actor_id" text,
	"details" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sprintler"."project" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workspace_id" uuid NOT NULL,
	"name" text NOT NULL,
	"key" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"kind" "sprintler"."project_kind" NOT NULL,
	"next_issue_number" integer DEFAULT 1 NOT NULL,
	"archived_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sprintler"."sprint" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"goal" text DEFAULT '' NOT NULL,
	"phase" "sprintler"."sprint_phase" DEFAULT 'planned' NOT NULL,
	"starts_on" date,
	"ends_on" date,
	"started_at" timestamp with time zone,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sprint_date_order" CHECK ("sprintler"."sprint"."starts_on" <= "sprintler"."sprint"."ends_on")
);
--> statement-breakpoint
CREATE TABLE "sprintler"."sprint_result" (
	"sprint_id" uuid NOT NULL,
	"issue_number" integer NOT NULL,
	"title" text NOT NULL,
	"type" "sprintler"."issue_type" NOT NULL,
	"status_name" text NOT NULL,
	"points" integer,
	"done" boolean NOT NULL,
	CONSTRAINT "sprint_result_sprint_id_issue_number_pk" PRIMARY KEY("sprint_id","issue_number")
);
--> statement-breakpoint
CREATE TABLE "sprintler"."status" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"name" text NOT NULL,
	"category" "sprintler"."status_category" NOT NULL,
	"position" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sprintler"."comment" ADD CONSTRAINT "comment_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "sprintler"."issue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."comment" ADD CONSTRAINT "comment_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "sprintler"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "sprintler"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_status_id_status_id_fk" FOREIGN KEY ("status_id") REFERENCES "sprintler"."status"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_assignee_id_user_id_fk" FOREIGN KEY ("assignee_id") REFERENCES "sprintler"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_reporter_id_user_id_fk" FOREIGN KEY ("reporter_id") REFERENCES "sprintler"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ADD CONSTRAINT "issue_sprint_id_sprint_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "sprintler"."sprint"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue_event" ADD CONSTRAINT "issue_event_issue_id_issue_id_fk" FOREIGN KEY ("issue_id") REFERENCES "sprintler"."issue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."issue_event" ADD CONSTRAINT "issue_event_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "sprintler"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."project" ADD CONSTRAINT "project_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."sprint" ADD CONSTRAINT "sprint_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "sprintler"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."sprint_result" ADD CONSTRAINT "sprint_result_sprint_id_sprint_id_fk" FOREIGN KEY ("sprint_id") REFERENCES "sprintler"."sprint"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sprintler"."status" ADD CONSTRAINT "status_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "sprintler"."project"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comment_issue_idx" ON "sprintler"."comment" USING btree ("issue_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "issue_project_number_idx" ON "sprintler"."issue" USING btree ("project_id","number");--> statement-breakpoint
CREATE INDEX "issue_project_status_idx" ON "sprintler"."issue" USING btree ("project_id","status_id","board_rank");--> statement-breakpoint
CREATE INDEX "issue_project_sprint_idx" ON "sprintler"."issue" USING btree ("project_id","sprint_id","backlog_rank");--> statement-breakpoint
CREATE INDEX "issue_parent_idx" ON "sprintler"."issue" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "event_issue_idx" ON "sprintler"."issue_event" USING btree ("issue_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "project_workspace_key_idx" ON "sprintler"."project" USING btree ("workspace_id","key");--> statement-breakpoint
CREATE INDEX "sprint_project_idx" ON "sprintler"."sprint" USING btree ("project_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "sprint_single_active_idx" ON "sprintler"."sprint" USING btree ("project_id") WHERE "sprintler"."sprint"."phase" = 'active';--> statement-breakpoint
CREATE INDEX "status_project_position_idx" ON "sprintler"."status" USING btree ("project_id","position");