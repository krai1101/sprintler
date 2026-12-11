import { apiJson, apiResponse, apiUser } from "@/server/api";
import { readPreferences } from "@/server/preferences";

export function GET(request: Request) {
  return apiResponse(async () => {
    await apiUser(request);
    return apiJson(await readPreferences());
  });
}
