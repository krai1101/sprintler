# Create issue

**Entry** Global Create, Add issue in a section or column, or Add child in issue detail

Capture work quickly and make its destination clear before saving.

## What to show

- Space, title, and a clear destination. Require a title. Labels are optional.
- In Scrum, global Create defaults to an unplanned To Do issue. An explicit Add issue inside a sprint or board column uses that context. In Kanban, global Create defaults to To Do.
- The composer puts the title and description above controls for labels, status, assignee, and priority. Use **Add sub-issue** to attach a new issue to its parent, or set the parent in issue properties.
- The Create another switch keeps the selected properties and clears the title and description after a successful submission.
- Offer a searchable picker for active labels when creating issues and sub-issues. Preserve entered text after a failed submission.

## Acceptance checks

- A title-only creation appears in the intended place and receives a stable key.
- An issue created from a sprint section goes there. Creating from an active board column also selects its status.
- The parent must be in the same space, and parent links cannot form a cycle.
- The modal supports keyboard submission and focus restoration on close.

**References** Jira supports contextual creation in Backlog and sprints. Linear's issue composer supports context and staged issue details. [Jira create work items](https://support.atlassian.com/jira-software-cloud/docs/create-a-work-item-and-a-subtask/) · [Jira Scrum backlog](https://support.atlassian.com/jira-software-cloud/docs/use-your-scrum-backlog/) · [Linear create issues](https://linear.app/docs/creating-issues)
