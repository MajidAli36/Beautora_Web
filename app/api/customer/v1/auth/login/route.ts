import { NextResponse } from "next/server";
import { jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { loginCustomer } from "@/lib/customer-apps/auth";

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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return jsonError("Invalid JSON body", 400);
  }

  try {
    const result = await loginCustomer({
      customerAppId: ctx.app.id,
      identifier: String(body.identifier ?? body.phone ?? body.email ?? ""),
      pin: String(body.pin ?? ""),
      clientKey: clientKey(request),
    });
    return NextResponse.json({
      token: result.token,
      expiresAt: result.expiresAt,
      customer: result.customer,
    });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Login failed";
    return jsonError(msg, statusOf(e));
  }
}
