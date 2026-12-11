import "server-only";

import { eq, inArray } from "drizzle-orm";
import { getDatabase } from "./db";
import { issueFieldLayout, organizationIssueFieldLayout } from "./db/schema";
import type { Database, Transaction } from "./projects";

export function listLegacySpaceFieldLayouts(projectIds: string[], db: Database | Transaction = getDatabase()) {
  if (!projectIds.length) return Promise.resolve([]);
  return db.select().from(issueFieldLayout).where(inArray(issueFieldLayout.projectId, projectIds));
}

export function listIssueFieldLayouts(workspaceId: string, db: Database | Transaction = getDatabase()) {
  return db.select().from(organizationIssueFieldLayout).where(eq(organizationIssueFieldLayout.workspaceId, workspaceId));
}
