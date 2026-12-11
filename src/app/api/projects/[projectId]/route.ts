import { apiJson, apiResponse, apiUser, idParam, jsonInput } from "@/server/api";
import { loadProject, searchIssues } from "@/server/issues";
import { deleteProject, projectDeletion, projectUpdate, updateProject } from "@/server/projects";

export async function GET(request: Request, context: RouteContext<"/api/projects/[projectId]">) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const id = idParam((await context.params).projectId);
    if (new URL(request.url).searchParams.get("summary") === "1") return apiJson(await loadProject(user.id, id));
    const [data, page] = await Promise.all([loadProject(user.id, id), searchIssues(user.id, id, { page: 1 })]);
    return apiJson({ ...data, issues: page.issues, truncated: page.hasNext });
  });
}

export async function PATCH(request: Request, context: RouteContext<"/api/projects/[projectId]">) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const id = idParam((await context.params).projectId);
    return apiJson({ project: await updateProject(user.id, id, await jsonInput(request, projectUpdate)) });
  });
}

export async function DELETE(request: Request, context: RouteContext<"/api/projects/[projectId]">) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const id = idParam((await context.params).projectId);
    const { name } = await jsonInput(request, projectDeletion);
    await deleteProject(user.id, id, name);
    return apiJson({ deleted: true });
  });
}
