# Workspace search

**Entry** Search in the [workspace shell](workspace-shell.md)

Find a Space or issue without leaving the current view until a result is chosen.

## What to show

- Focus the query on open. Search by Space name or key and issue title or key.
- Group results under Spaces and Issues. Issue results show type, title, key, and enough Space context to distinguish similar names.
- Show a short-query prompt, loading, no matches, and a retryable search error. Keep results associated with the current query and workspace.
- Allow keyboard selection and Escape to dismiss the search. Open issue results in [Issue detail](issue-detail.md).

## Acceptance checks

- A key such as `WEB-101` opens the correct issue. An older issue remains searchable.
- Rapid edits never replace a newer result with an older query response. Switching workspace clears old results.
- Results respect workspace access and active Space visibility.

**References** Linear supports direct lookup by issue title or identifier. Jira makes search available from the main app bar. [Linear search](https://linear.app/docs/search) · [Jira navigation](https://support.atlassian.com/jira-software-cloud/docs/navigate-to-your-work/)
