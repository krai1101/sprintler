import { ApiError, apiJson, apiResponse, apiUser, idParam, jsonInput } from "@/server/api";
import { createProject, listProjects, projectInput, projectLookup } from "@/server/projects";

export async function GET(request: Request, context: RouteContext<"/api/workspaces/[workspaceId]/projects">) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const workspaceId = idParam((await context.params).workspaceId);
    const input = projectLookup.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!input.success) throw new ApiError(400, "Invalid space search.");
    return apiJson({ projects: await listProjects(user.id, workspaceId, input.data) });
  });
}

export async function POST(request: Request, context: RouteContext<"/api/workspaces/[workspaceId]/projects">) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const workspaceId = idParam((await context.params).workspaceId);
    const input = await jsonInput(request, projectInput);
    return apiJson({ project: await createProject(user.id, workspaceId, input) }, 201);
  });
}
