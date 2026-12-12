export const issueTypes = ["epic", "story", "task", "bug", "subtask"] as const;
export const priorities = ["none", "urgent", "high", "medium", "low"] as const;
export const statusCategories = ["todo", "in_progress", "done"] as const;
export const projectKinds = ["scrum", "kanban"] as const;
export const plannedSprintLimit = 15;
export const sprintMoveLimit = 100;
export const issuePageSize = 50;
export const issueSectionPageSize = 25;
export const issueListScopes = ["active", "backlog"] as const;
export type IssueListScope = "all" | typeof issueListScopes[number];

export function isIssueListScope(value: unknown): value is typeof issueListScopes[number] {
  return value === "active" || value === "backlog";
}
export const maxCsvImportIssues = 250;

export type SprintMoveIssue = { id: string; fromSprintId: string | null };

export const issueTypeLabels = {
  epic: "Epic", story: "Story", task: "Task", bug: "Bug", subtask: "Subtask",
} as const;

export const priorityLabels = { none: "No priority", urgent: "Urgent", high: "High", medium: "Medium", low: "Low" } as const;
export const categoryLabels = { todo: "To Do", in_progress: "In Progress", done: "Done" } as const;

export function issueKey(projectKey: string, number: number) {
  return projectKey + "-" + number;
}
export function suggestProjectKey(name: string) {
  const words = name.toUpperCase().normalize("NFKD").match(/[A-Z][A-Z0-9]*/g) ?? [];
  const key = words.length > 1 ? words.map((word) => word[0]).join("").slice(0, 5) : (words[0] ?? "").slice(0, 4);
  if (!name.trim() || key.length >= 2) return key;
  return key ? key + "P" : "PR";
}
