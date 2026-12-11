ALTER TABLE "sprintler"."issue" ALTER COLUMN "board_rank" SET DATA TYPE double precision;--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ALTER COLUMN "backlog_rank" SET DATA TYPE double precision;--> statement-breakpoint
CREATE INDEX "issue_board_column_rank_idx" ON "sprintler"."issue" USING btree ("project_id","sprint_id","status_id","board_rank","number");