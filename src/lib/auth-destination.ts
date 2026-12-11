import { newOrganizationPath, parseIssuePath, parseSpacePath } from "./organization-paths";

export const defaultAuthDestination = "/organizations?open=1";

export function authDestination(value: string | string[] | undefined) {
  if (typeof value !== "string" || value.length > 350 || /[\r\n#]/.test(value)) return defaultAuthDestination;
  const pathname = value.split("?", 1)[0];
  if (/^\/invite\/[0-9a-f]{64}$/.test(value) || pathname === newOrganizationPath || parseSpacePath(pathname) || parseIssuePath(pathname)) return value;
  return defaultAuthDestination;
}
