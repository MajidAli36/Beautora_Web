import { jsonCached, jsonError } from "@/lib/customer-apps/api";
import { listPublishedCustomerStores } from "@/lib/customer-apps/service";

export const revalidate = 60;

/**
 * GET /api/customer/v1/stores
 * Public directory of published customer apps (no slug required).
 * Mobile uses this to pick a store, then scopes all other calls with that slug.
 */
export async function GET(request: Request) {
  try {
    const stores = await listPublishedCustomerStores();
    return jsonCached({ stores }, 60, request);
  } catch (e) {
    return jsonError(
      e instanceof Error ? e.message : "Failed to list stores",
      500,
      request
    );
  }
}
