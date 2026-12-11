import { defaultAuthDestination } from "./auth-destination";
import { parseIssuePath, parseSpacePath } from "./organization-paths";
import { isIssueListScope } from "./project-types";

export const settingsSections = {
  preferences: "Preferences",
  profile: "Profile",
  security: "Security & access",
  workspace: "Organization",
  spaces: "Spaces",
  people: "Members",
  permissions: "Permissions",
  billing: "Billing",
  usage: "Usage & limits",
  organizationTransfer: "Import & export",
  labels: "Labels",
  spaceOverview: "Space settings",
  space: "General",
  spaceLabels: "Labels",
  workflow: "Workflow",
  access: "Access",
  transfer: "Import & export",
} as const;

export type SettingsSectionId = keyof typeof settingsSections;
export type SettingsGroup = {
  name: string;
  items: { label: string; href: string; section?: SettingsSectionId; current?: boolean }[];
};
const workspacePath = /^\/workspaces(?:\/([\da-f-]{36})(?:\/projects\/([\da-f-]{36}))?)?$/i;

export function settingsOrigin(value?: string | string[], canonicalOrganization?: string) {
  const path = typeof value === "string" && value.length <= 350 ? value : defaultAuthDestination;
  const [pathname, query] = path.split("?", 2);
  const match = workspacePath.exec(pathname);
  const issuePath = parseIssuePath(pathname);
  const slugs = issuePath ?? parseSpacePath(pathname);
  if (!match && !slugs && pathname !== "/organizations") return { href: defaultAuthDestination };
  const hasSpace = !!(match?.[2] || slugs?.space);
  const params = new URLSearchParams(query);
  const safe = new URLSearchParams();
  const view = params.get("view");
  const issueOrigin = params.get("from");
  const issue = params.get("issue");
  const scope = params.get("scope");
  if (hasSpace && view && ["board", "backlog", "issues"].includes(view)) safe.set("view", view);
  if (hasSpace && (issuePath || view === "issues") && isIssueListScope(scope)) safe.set("scope", scope);
  if (issuePath && (issueOrigin === "board" || issueOrigin === "backlog")) safe.set("from", issueOrigin);
  if (!issuePath && hasSpace && issue && /^[\da-f-]{36}$/i.test(issue)) safe.set("issue", issue);
  if (!hasSpace && params.get("open") === "1") safe.set("open", "1");
  const canonicalPath = canonicalOrganization && slugs
    ? "/" + canonicalOrganization + pathname.slice(slugs.organization.length + 1)
    : pathname;
  return {
    href: safe.size ? canonicalPath + "?" + safe.toString() : canonicalPath,
    workspaceId: match?.[1], projectId: match?.[2], organizationSlug: slugs?.organization, spaceSegment: slugs?.space,
  };
}

export function settingsHref(section: SettingsSectionId, from?: string) {
  return "/settings?" + new URLSearchParams({ section, from: settingsOrigin(from).href });
}
