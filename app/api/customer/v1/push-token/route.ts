import { NextResponse } from "next/server";
import {
  jsonError,
  resolveCustomerAppRequest,
} from "@/lib/customer-apps/api";
import { bearerFromRequest, resolveSessionToken } from "@/lib/customer-apps/auth";
import { customerApiCorsHeaders } from "@/lib/customer-apps/cors";
import { deletePushToken, upsertPushToken } from "@/lib/customer-apps/push";

export async function OPTIONS(request: Request) {
  return new NextResponse(null, {
    status: 204,
    headers: customerApiCorsHeaders(request),
  });
}

/** POST — register / refresh Expo push token for OS alerts. */
export async function POST(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status, request);

  let body: {
    token?: string;
    platform?: string;
    deviceId?: string;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400, request);
  }

  const token = String(body.token || "").trim();
  if (!token) return jsonError("token is required", 400, request);

  let appCustomerId: string | null = null;
  const session = await resolveSessionToken(
    ctx.app.id,
    bearerFromRequest(request)
  );
  if (session.ok) appCustomerId = session.customer.id;

  try {
    await upsertPushToken({
      customerAppId: ctx.app.id,
      expoPushToken: token,
      platform: body.platform || null,
      deviceId: body.deviceId || null,
      appCustomerId,
    });
    return NextResponse.json(
      { ok: true },
      { headers: customerApiCorsHeaders(request) }
    );
  } catch (e) {
    return jsonError(
      e instanceof Error ? e.message : "Could not register push token",
      400,
      request
    );
  }
}

/** DELETE — unregister token (logout / disable alerts). */
export async function DELETE(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status, request);

  let body: { token?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400, request);
  }
  const token = String(body.token || "").trim();
  if (!token) return jsonError("token is required", 400, request);

  try {
    await deletePushToken({
      customerAppId: ctx.app.id,
      expoPushToken: token,
    });
    return NextResponse.json(
      { ok: true },
      { headers: customerApiCorsHeaders(request) }
    );
  } catch (e) {
    return jsonError(
      e instanceof Error ? e.message : "Could not unregister push token",
      400,
      request
    );
  }
}
