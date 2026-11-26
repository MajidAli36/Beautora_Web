import { NextResponse } from "next/server";
import { jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import {
  bearerFromRequest,
  changeCustomerPin,
  createSessionForCustomer,
  resolveSessionToken,
} from "@/lib/customer-apps/auth";

export const dynamic = "force-dynamic";

function clientKey(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    "unknown"
  );
}

function statusOf(e: unknown): number {
  if (e && typeof e === "object" && "status" in e && typeof (e as { status: unknown }).status === "number") {
    return (e as { status: number }).status;
  }
  return 500;
}

export async function POST(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const session = await resolveSessionToken(ctx.app.id, bearerFromRequest(request));
  if (!session.ok) return jsonError(session.error, session.status);

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  try {
    await changeCustomerPin({
      customerAppId: ctx.app.id,
      appCustomerId: session.customer.id,
      currentPin: String(body.currentPin ?? ""),
      newPin: String(body.newPin ?? ""),
      confirmPin: String(body.confirmPin ?? ""),
      clientKey: clientKey(request),
    });

    // Issue a fresh session after revoking old ones
    const fresh = await createSessionForCustomer(ctx.app.id, session.customer.id);
    return NextResponse.json({
      ok: true,
      message: "PIN updated successfully.",
      token: fresh.token,
      expiresAt: fresh.expiresAt,
      customer: session.customer,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Could not change PIN";
    return jsonError(msg, statusOf(e));
  }
}
