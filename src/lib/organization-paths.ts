export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const slugMaxLength = 60;
export const spaceKeyPattern = /^[A-Z][A-Z0-9]{1,7}$/;
export const lastOrganizationCookie = "sprintler-last-organization";
export const newOrganizationPath = "/organizations/new";

const reservedOrganizations = new Set([
  "api", "forgot-password", "invite", "organizations", "pricing",
  "reset-password", "settings", "sign-in", "sign-up", "workspaces",
]);

export function validSlug(slug: string) {
  return slug.length <= slugMaxLength && slugPattern.test(slug);
}

export function reservedOrganizationSlug(slug: string) {
  return reservedOrganizations.has(slug);
}

export function suggestSlug(name: string) {
  return name.normalize("NFKD").replace(/\p{Mark}/gu, "").toLowerCase()
    .replace(/[^a-z0-9]+/g, "-").replace(/^-+/, "").slice(0, slugMaxLength).replace(/-+$/, "");
}

export function organizationPath(slug: string) {
  return "/" + slug;
}

export function spacePath(organization: string, space: string) {
  return organizationPath(organization) + "/" + space;
}

export function issuePath(organization: string, space: string, number: number, title: string) {
  return `/${organization}/issue/${space}-${number}/${suggestSlug(title) || "issue"}`;
}

export function parseIssueNumber(value: string) {
  if (!/^[1-9][0-9]{0,9}$/.test(value)) return undefined;
  const number = Number(value);
  return number <= 2_147_483_647 ? number : undefined;
}

export function parseIssuePath(pathname: string) {
  const [root, organization, segment, key, title, extra] = pathname.split("/");
  if (root !== "" || !organization || !validSlug(organization) || reservedOrganizationSlug(organization) ||
      segment !== "issue" || !key || extra !== undefined || (title !== undefined && !validSlug(title))) return undefined;
  const match = /^([a-z][a-z0-9]{1,7})-([0-9]+)$/i.exec(key);
  if (!match) return undefined;
  const number = parseIssueNumber(match[2]);
  if (number === undefined) return undefined;
  return { organization, space: match[1].toUpperCase(), number };
}

export function parseSpacePath(pathname: string) {
  const [root, organization, space, extra] = pathname.split("/");
  if (root !== "" || !organization || !validSlug(organization) || reservedOrganizationSlug(organization) ||
      extra !== undefined || (space !== undefined && !validSlug(space) && !spaceKeyPattern.test(space))) return undefined;
  return { organization, space };
}
