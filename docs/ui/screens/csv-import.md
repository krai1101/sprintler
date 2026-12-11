# CSV import

**Entry** Import in [Space settings](space-settings.md)

Bring in existing work with a preview of what Sprintler will create.

## What to show

- A CSV file or paste input, the destination Space, and supported fields.
- A preview with source column mappings, including Jira Summary, key, type, status, estimate, and supported Parent or Epic Link values.
- Counts for ready, skipped, and invalid rows. Identify errors by row and show what field or relationship needs correction.
- Expose the row limit and the final import count before confirmation. Keep export separate from the import action.

## Acceptance checks

- Preview does not create issues. Fixing a row updates the preview before confirmation.
- A supported Jira export produces equivalent issues and hierarchy with Sprintler keys and preserved source references. Repeating an import with recognized source keys does not duplicate issues.
- Unauthorized or read-only users cannot commit an import.

**References** Atlassian documents column and parent mapping for CSV migration. Linear documents separate workspace export. [Jira CSV mapping](https://support.atlassian.com/jira-cloud-administration/docs/import-data-from-a-csv-file/) · [Jira parent mapping](https://support.atlassian.com/jira/kb/keep-issue-parent-child-mapping-during-csv-import-to-jira-cloud/) · [Linear export](https://linear.app/docs/exporting-data)
