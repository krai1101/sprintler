ALTER TABLE "sprintler"."issue" ADD COLUMN "label_ids" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
UPDATE "sprintler"."issue" SET "label_ids" = ARRAY[coalesce("custom_type_id"::text, "type"::text)];--> statement-breakpoint
CREATE INDEX "issue_label_ids_idx" ON "sprintler"."issue" USING gin ("label_ids");
