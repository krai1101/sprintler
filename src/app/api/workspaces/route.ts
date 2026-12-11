import { apiJson, apiResponse, apiUser, jsonInput } from "@/server/api";
import { createWorkspace, listWorkspaces, organizationInput } from "@/server/workspaces";

export async function GET(request: Request) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    return apiJson({ workspaces: await listWorkspaces(user.id) });
  });
}

export async function POST(request: Request) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const input = await jsonInput(request, organizationInput, 4000);
    return apiJson(await createWorkspace(user.id, input), 201);
  });
}
