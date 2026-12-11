import { issueTypeLabels, issueTypes } from "./project-types";

export type IssueType = typeof issueTypes[number];
export const issueTypeIconChoices = [
  { value: "circle-filled", label: "Solid circle" },
  { value: "bolt", label: "Epic" }, { value: "bug", label: "Bug" },
  { value: "bookmark", label: "Story" }, { value: "check", label: "Task" },
  { value: "squares", label: "Subtask" }, { value: "sparkles", label: "Feature" },
  { value: "arrow-up", label: "Improvement" },
  { value: "test", label: "Test" }, { value: "checklist", label: "QA checklist" },
  { value: "alert", label: "Incident" }, { value: "shield", label: "Security" },
  { value: "palette", label: "Design" }, { value: "book", label: "Documentation" },
  { value: "tool", label: "Tech debt" }, { value: "flask", label: "Research spike" },
  { value: "git-pull-request", label: "Code review" }, { value: "refresh", label: "Regression" },
  { value: "chart", label: "Performance" }, { value: "database", label: "Data work" },
  { value: "server", label: "Infrastructure" }, { value: "plug", label: "Integration" },
  { value: "rocket", label: "Release" }, { value: "message", label: "Customer request" },
] as const;

// Keep previously saved icons valid when an existing type is edited.
export const issueTypeIcons = [
  ...issueTypeIconChoices,
  { value: "square-filled", label: "Solid square" }, { value: "diamond-filled", label: "Solid diamond" },
  { value: "triangle-filled", label: "Solid triangle" },
  { value: "flag", label: "Flag" }, { value: "note", label: "Note" },
  { value: "code", label: "Code" }, { value: "branch", label: "Branch" },
  { value: "archive", label: "Archive" }, { value: "box", label: "Package" },
  { value: "calendar", label: "Calendar" }, { value: "clock", label: "Clock" },
  { value: "cloud", label: "Cloud" },
  { value: "device-mobile", label: "Mobile device" }, { value: "download", label: "Download" },
  { value: "file", label: "File" }, { value: "folder", label: "Folder" },
  { value: "globe", label: "Globe" },
  { value: "heart", label: "Heart" }, { value: "lock", label: "Lock" },
  { value: "photo", label: "Image" }, { value: "pin", label: "Pin" },
  { value: "question", label: "Question" }, { value: "search", label: "Search" },
  { value: "settings", label: "Settings" },
  { value: "star", label: "Star" }, { value: "terminal", label: "Terminal" },
  { value: "upload", label: "Upload" },
  { value: "users", label: "Users" }, { value: "wifi", label: "Wi-Fi" },
] as const;
export type IssueTypeIcon = typeof issueTypeIcons[number]["value"];
export type CustomIssueType = {
  id: string;
  name: string;
  baseType: IssueType;
  color: string;
  icon: IssueTypeIcon;
  description: string;
  archivedAt: Date | string | null;
};
export type IssueTypeDefinition = CustomIssueType & { deletedAt: Date | string | null; projectId: string | null };

const starterColors = {
  blue: { value: "#3478ed", label: "Bright blue" },
  violet: { value: "#b84ef2", label: "Violet" },
  green: { value: "#5b8d19", label: "Leaf green" },
  red: { value: "#e84b4b", label: "Coral red" },
} as const;

export const starterIssueTypeAppearance = {
  epic: { icon: "bolt", color: starterColors.violet.value },
  story: { icon: "bookmark", color: starterColors.green.value },
  task: { icon: "check", color: starterColors.blue.value },
  bug: { icon: "bug", color: starterColors.red.value },
  subtask: { icon: "squares", color: starterColors.blue.value },
} as const;

export const issueTypeColors = [
  { value: "#64748b", label: "Slate" },
  { value: "#2563eb", label: "Blue" },
  { value: "#7c3aed", label: "Purple" },
  { value: "#0f766e", label: "Teal" },
  { value: "#15803d", label: "Green" },
  { value: "#b45309", label: "Amber" },
  { value: "#b91c1c", label: "Red" },
  { value: "#0369a1", label: "Sky" },
  ...Object.values(starterColors),
] as const;

export const starterIssueTypes: IssueTypeDefinition[] = issueTypes.map((key) => ({
  id: key, baseType: key, name: issueTypeLabels[key], ...starterIssueTypeAppearance[key], description: "",
  archivedAt: null, deletedAt: null, projectId: null,
}));

export function isActiveIssueType(type: IssueTypeDefinition) {
  return !type.archivedAt && !type.deletedAt;
}
