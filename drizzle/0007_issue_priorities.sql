ALTER TYPE "sprintler"."issue_priority" ADD VALUE 'urgent';--> statement-breakpoint
ALTER TYPE "sprintler"."issue_priority" ADD VALUE 'none';--> statement-breakpoint
ALTER TABLE "sprintler"."issue" ALTER COLUMN "priority" DROP DEFAULT;