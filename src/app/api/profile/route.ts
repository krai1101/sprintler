import { apiJson, apiResponse, apiUser, jsonInput } from "@/server/api";
import { profileInput, readProfile, updateProfile } from "@/server/profile";

export function GET(request: Request) {
  return apiResponse(async () => apiJson(await readProfile((await apiUser(request)).id)));
}

export function PATCH(request: Request) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    return apiJson(await updateProfile(user.id, await jsonInput(request, profileInput)));
  });
}
