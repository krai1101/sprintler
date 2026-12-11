import { ApiError, apiJson, apiResponse } from "@/server/api";
import { getSession, listAccountSessions } from "@/server/session";

export function GET() {
  return apiResponse(async () => {
    const session = await getSession();
    if (!session) throw new ApiError(401, "Sign in to continue.");
    return apiJson(await listAccountSessions(session.user.id, session.session.id));
  });
}
