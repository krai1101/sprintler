import { and, asc, desc, eq, ilike, isNull, or, sql } from "drizzle-orm";
import { ApiError, apiJson, apiResponse, apiUser, idParam } from "@/server/api";
import { requireWorkspaceRead } from "@/server/billing";
import { getDatabase } from "@/server/db";
import { issue, project } from "@/server/db/schema";
import { labelsById } from "@/server/issue-catalog";
import { spaceVisibility, workspaceAccess } from "@/server/projects";

export async function GET(request: Request, context: RouteContext<"/api/workspaces/[workspaceId]/search">) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const workspaceId = idParam((await context.params).workspaceId);
    await workspaceAccess(user.id, workspaceId);
    await requireWorkspaceRead(workspaceId);
    const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
    if (query.length > 120) throw new ApiError(400, "Keep your search under 120 characters.");
    if (query.length < 2) return apiJson({ spaces: [], issues: [] });

    const db = getDatabase();
    const pattern = "%" + query.replace(/[\\%_]/g, "\\$&") + "%";
    const scope = and(eq(project.workspaceId, workspaceId), spaceVisibility(user.id, db), isNull(project.archivedAt));
    const key = sql<string>`concat(${project.key}, '-', ${issue.number})`;
    const [spaces, issues] = await Promise.all([
      db.select({ id: project.id, name: project.name, key: project.key }).from(project)
        .where(and(scope, or(ilike(project.name, pattern), ilike(project.key, pattern))))
        .orderBy(asc(project.name)).limit(6),
      db.select({ id: issue.id, title: issue.title, number: issue.number, projectId: project.id, spaceKey: project.key, labelIds: issue.labelIds })
        .from(issue).innerJoin(project, eq(project.id, issue.projectId))
        .where(and(scope, or(ilike(issue.title, pattern), ilike(key, pattern))))
        .orderBy(desc(eq(key, query.toUpperCase())), desc(issue.updatedAt), asc(issue.id)).limit(10),
    ]);
    const labels = await labelsById(workspaceId, [...new Set(issues.map(({ projectId }) => projectId))], issues.flatMap(({ labelIds }) => labelIds), db);
    const byId = new Map(labels.map((label) => [label.id, label]));
    return apiJson({ spaces, issues: issues.map(({ labelIds, projectId, ...row }) => ({
      ...row, labels: labelIds.flatMap((id) => {
        const label = byId.get(id);
        if (!label || (label.projectId && label.projectId !== projectId)) return [];
        const { name, icon, color } = label;
        return [{ id, name, icon, color }];
      }),
    })) });
  });
}
