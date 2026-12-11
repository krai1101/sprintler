import { apiJson, apiResponse } from "@/server/api";
import { billingConfigured, reconcileAllSeats, verifyCron } from "@/server/billing";

export function GET(request: Request) {
  return apiResponse(async () => {
    verifyCron(request);
    if (!billingConfigured()) return apiJson({ skipped: true });
    const result = await reconcileAllSeats();
    return apiJson(result, result.failed ? 502 : 200);
  });
}
