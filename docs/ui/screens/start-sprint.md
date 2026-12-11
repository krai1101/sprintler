# Start a sprint

**Entry** Start sprint in a planned sprint's header

Confirm the batch the team is starting and open its active board.

## What to show

- Sprint name, goal if set, issue and point totals, and the planned start and end dates.
- Require valid dates and at least one eligible issue. If the sprint is empty, explain how to add work from Backlog. If another sprint is active, direct the user there.
- Start sprint and Cancel, with a pending state and any changes that must be resolved before retrying.

## Acceptance checks

- Start is available when the sprint has eligible work and there is no other active sprint.
- Starting opens [Scrum Board](scrum-board.md) with the selected batch in its current statuses.
- Starting can be attempted safely by two users at once. The Space has at most one active sprint.

**Reference** Jira's team-managed start flow requires work in the sprint, lets the team confirm its dates, and opens the sprint's work on the board. Sprintler's single-active-sprint rule is defined in the feature spec. [Jira start a sprint](https://support.atlassian.com/jira-software-cloud/docs/enable-sprints/)
