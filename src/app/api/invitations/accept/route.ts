import { after } from "next/server";
import { apiJson, apiResponse, apiUser, jsonInput } from "@/server/api";
import { reconcileSeats } from "@/server/billing";
import { acceptInput, acceptInvite } from "@/server/team";

export async function POST(request: Request) {
  return apiResponse(async () => {
    const user = await apiUser(request);
    const { token } = await jsonInput(request, acceptInput);
    const result = await acceptInvite(user, token);
    after(() => reconcileSeats(result.workspaceId).catch(() => console.error("Seat reconciliation will be retried.")));
    return apiJson(result);
  });
}
