import { NextResponse } from "next/server";
import { jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { bearerFromRequest, resolveSessionToken } from "@/lib/customer-apps/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const session = await resolveSessionToken(ctx.app.id, bearerFromRequest(request));
  if (!session.ok) return jsonError(session.error, session.status);

  return NextResponse.json({ customer: session.customer });
}
