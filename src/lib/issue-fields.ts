type FieldMetadata = { id: string; label: string; required: boolean; helpText?: string };

export type IssueField =
  | { id: string; kind: "instructions"; text: string }
  | (FieldMetadata & { kind: "text" | "longText" | "date" })
  | (FieldMetadata & { kind: "dropdown" | "checkboxes"; options: string[] });

export type SavedIssueFields = Record<string, { label: string; value: string | string[] }>;
