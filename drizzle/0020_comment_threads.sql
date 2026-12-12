ALTER TABLE "sprintler"."comment" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "sprintler"."comment" ADD COLUMN "deleted_at" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "comment_issue_id_idx" ON "sprintler"."comment" USING btree ("issue_id","id");--> statement-breakpoint
ALTER TABLE "sprintler"."comment" ADD CONSTRAINT "comment_issue_parent_fk" FOREIGN KEY ("issue_id","parent_id") REFERENCES "sprintler"."comment"("issue_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comment_thread_page_idx" ON "sprintler"."comment" USING btree ("issue_id","parent_id","created_at","id");
