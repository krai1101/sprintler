ALTER TABLE "sprintler"."user" ADD COLUMN "job_title" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "sprintler"."user" ADD COLUMN "username" text;--> statement-breakpoint
ALTER TABLE "sprintler"."user" ADD CONSTRAINT "user_username_unique" UNIQUE("username");