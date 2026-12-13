import { NextResponse } from "next/server";
import { jsonError, resolveCustomerAppRequest } from "@/lib/customer-apps/api";
import { bearerFromRequest, resolveSessionToken } from "@/lib/customer-apps/auth";
import {
  createAppCustomerReview,
} from "@/lib/customer-apps/reviews";
import type { ReviewTargetType } from "@/lib/customer-apps/review-types";
import {
  getPendingReviewPromptForCustomer,
  resolveReviewPrompt,
} from "@/lib/customer-apps/review-prompts";

export const dynamic = "force-dynamic";

/** GET — pending post-visit review prompt for the logged-in customer. */
export async function GET(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const session = await resolveSessionToken(
    ctx.app.id,
    bearerFromRequest(request)
  );
  if (!session.ok) return jsonError(session.error, session.status);

  try {
    const prompt = await getPendingReviewPromptForCustomer(
      ctx.app.id,
      session.customer.id
    );
    if (!prompt) return NextResponse.json({ prompt: null });
    return NextResponse.json({
      prompt: {
        id: prompt.id,
        saleId: prompt.sale_id,
        createdAt: prompt.created_at,
        items: prompt.items,
      },
    });
  } catch (e) {
    // Table may not exist yet before migration — soft fail.
    return NextResponse.json({ prompt: null });
  }
}

/** POST — dismiss or submit ratings for a prompt. */
export async function POST(request: Request) {
  const ctx = await resolveCustomerAppRequest(request);
  if ("error" in ctx) return jsonError(ctx.error, ctx.status);

  const session = await resolveSessionToken(
    ctx.app.id,
    bearerFromRequest(request)
  );
  if (!session.ok) return jsonError(session.error, session.status);

  let body: {
    promptId?: string;
    action?: "dismiss" | "submit";
    ratings?: Array<{
      targetType: ReviewTargetType;
      targetId: string;
      targetName?: string;
      rating: number;
      comment?: string;
    }>;
  };
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON", 400);
  }

  if (!body.promptId || !body.action) {
    return jsonError("promptId and action are required", 400);
  }

  const c = session.customer;
  const name = c.fullName || c.firstName || "Customer";

  try {
    if (body.action === "dismiss") {
      await resolveReviewPrompt(
        body.promptId,
        ctx.app.id,
        c.id,
        "dismissed"
      );
      return NextResponse.json({ success: true });
    }

    const pending = await getPendingReviewPromptForCustomer(ctx.app.id, c.id);
    if (!pending || pending.id !== body.promptId) {
      return jsonError("Review prompt not found", 404);
    }

    const ratings = body.ratings || [];
    for (const r of ratings) {
      if (!r.targetType || !r.targetId) continue;
      const rating = Number(r.rating);
      if (!Number.isFinite(rating) || rating < 1 || rating > 5) continue;
      try {
        await createAppCustomerReview({
          customerAppId: ctx.app.id,
          organizationId: ctx.app.organization_id,
          appCustomerId: c.id,
          targetType: r.targetType,
          targetId: r.targetId,
          targetName: r.targetName || "Item",
          rating,
          comment: r.comment,
          reviewerName: name,
          saleId: pending.sale_id,
        });
      } catch {
        // Sale-line unique may already be used by staff invoice review — save without sale link.
        await createAppCustomerReview({
          customerAppId: ctx.app.id,
          organizationId: ctx.app.organization_id,
          appCustomerId: c.id,
          targetType: r.targetType,
          targetId: r.targetId,
          targetName: r.targetName || "Item",
          rating,
          comment: r.comment,
          reviewerName: name,
          saleId: null,
        });
      }
    }

    await resolveReviewPrompt(body.promptId, ctx.app.id, c.id, "completed");
    return NextResponse.json({ success: true });
  } catch (e) {
    return jsonError(
      e instanceof Error ? e.message : "Could not update review prompt",
      400
    );
  }
}
