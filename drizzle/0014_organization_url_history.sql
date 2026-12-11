CREATE TABLE "sprintler"."workspace_url" (
	"slug" text PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "sprintler"."workspace_url" ADD CONSTRAINT "workspace_url_workspace_id_workspace_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "sprintler"."workspace"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "workspace_url_workspace_idx" ON "sprintler"."workspace_url" USING btree ("workspace_id");
--> statement-breakpoint
CREATE FUNCTION "sprintler"."claim_workspace_url"() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  INSERT INTO sprintler.workspace_url (slug, workspace_id) VALUES (NEW.slug, NEW.id)
  ON CONFLICT (slug) DO UPDATE SET workspace_id = EXCLUDED.workspace_id
  WHERE workspace_url.workspace_id = EXCLUDED.workspace_id;

  IF NOT FOUND THEN
    RAISE unique_violation USING MESSAGE = 'Organization URL is already in use', CONSTRAINT = 'workspace_url_pkey';
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER "workspace_claim_url"
AFTER INSERT OR UPDATE OF "slug" ON "sprintler"."workspace"
FOR EACH ROW EXECUTE FUNCTION "sprintler"."claim_workspace_url"();
--> statement-breakpoint
INSERT INTO "sprintler"."workspace_url" ("slug", "workspace_id")
SELECT "slug", "id" FROM "sprintler"."workspace";
