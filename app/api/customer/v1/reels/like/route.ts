import { NextResponse } from "next/server";
import { jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { bearerFromRequest, resolveSessionToken } from "@/lib/customer-apps/auth";
import { toggleReelLike } from "@/lib/customer-apps/reel-engagement";

export const dynamic = "force-dynamic";

/** POST — toggle like on a reel (auth required). */
export async function POST(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const session = await resolveSessionToken(
    ctx.app.id,
    bearerFromRequest(request)
  );
  if (!session.ok) return jsonError(session.error, session.status);

  let body: { reelId?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  if (!body.reelId) return jsonError("reelId is required", 400);

  try {
    const result = await toggleReelLike({
      customerAppId: ctx.app.id,
      reelId: body.reelId,
      appCustomerId: session.customer.id,
    });
    return NextResponse.json({ success: true, ...result });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : "Could not like reel", 400);
  }
}
