import { NextResponse } from "next/server";
import {
  jsonCached,
  jsonError,
  resolveCustomerAppRequest,
} from "@/lib/customer-apps/api";
import { bearerFromRequest, resolveSessionToken } from "@/lib/customer-apps/auth";
import {
  createReelComment,
  listPublishedReelComments,
} from "@/lib/customer-apps/reel-engagement";

export const dynamic = "force-dynamic";

/** GET — published comments for a reel. */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const reelId = new URL(request.url).searchParams.get("reelId");
  if (!reelId) return jsonError("reelId is required", 400);

  const comments = await listPublishedReelComments(reelId);
  return jsonCached({
    comments: comments.map((c) => ({
      id: c.id,
      body: c.body,
      authorName: c.author_name || "Customer",
      createdAt: c.created_at,
    })),
  });
}

/** POST — leave a comment (auth required). */
export async function POST(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const session = await resolveSessionToken(
    ctx.app.id,
    bearerFromRequest(request)
  );
  if (!session.ok) return jsonError(session.error, session.status);

  let body: { reelId?: string; body?: string };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }
  if (!body.reelId) return jsonError("reelId is required", 400);

  const c = session.customer;
  try {
    const comment = await createReelComment({
      customerAppId: ctx.app.id,
      organizationId: ctx.app.organization_id,
      reelId: body.reelId,
      appCustomerId: c.id,
      authorName: c.fullName || c.firstName || "Customer",
      body: body.body || "",
    });
    return NextResponse.json({
      success: true,
      comment: {
        id: comment.id,
        body: comment.body,
        authorName: comment.author_name,
        createdAt: comment.created_at,
      },
    });
  } catch (e) {
    return jsonError(
      e instanceof Error ? e.message : "Could not post comment",
      400
    );
  }
}
