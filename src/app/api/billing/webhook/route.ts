import { ApiError, apiJson, apiResponse } from "@/server/api";
import { handleBillingEvent } from "@/server/billing";

export function POST(request: Request) {
  return apiResponse(async () => {
    const signature = request.headers.get("stripe-signature");
    if (!signature) throw new ApiError(400, "Missing Stripe signature.");
    await handleBillingEvent(await request.text(), signature);
    return apiJson({ received: true });
  });
}
