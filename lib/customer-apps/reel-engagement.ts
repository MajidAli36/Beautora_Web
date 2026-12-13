import "server-only";

import { caAdmin } from "@/lib/customer-apps/admin";

export type ReelComment = {
  id: string;
  customer_app_id: string;
  organization_id: string;
  reel_id: string;
  app_customer_id: string | null;
  author_name: string;
  body: string;
  status: "published" | "hidden";
  created_at: string;
};

const COMMENT_SELECT =
  "id, customer_app_id, organization_id, reel_id, app_customer_id, author_name, body, status, created_at";

export async function getReelEngagementStats(
  customerAppId: string,
  reelIds: string[],
  appCustomerId?: string | null
): Promise<
  Map<
    string,
    { likeCount: number; commentCount: number; likedByMe: boolean }
  >
> {
  const map = new Map<
    string,
    { likeCount: number; commentCount: number; likedByMe: boolean }
  >();
  for (const id of reelIds) {
    map.set(id, { likeCount: 0, commentCount: 0, likedByMe: false });
  }
  if (reelIds.length === 0) return map;

  const admin = caAdmin();
  const [{ data: likes }, { data: comments }] = await Promise.all([
    admin
      .from("customer_app_reel_likes")
      .select("reel_id, app_customer_id")
      .eq("customer_app_id", customerAppId)
      .in("reel_id", reelIds),
    admin
      .from("customer_app_reel_comments")
      .select("reel_id")
      .eq("customer_app_id", customerAppId)
      .eq("status", "published")
      .in("reel_id", reelIds),
  ]);

  for (const row of likes ?? []) {
    const id = String((row as { reel_id: string }).reel_id);
    const entry = map.get(id) || {
      likeCount: 0,
      commentCount: 0,
      likedByMe: false,
    };
    entry.likeCount += 1;
    if (
      appCustomerId &&
      (row as { app_customer_id: string }).app_customer_id === appCustomerId
    ) {
      entry.likedByMe = true;
    }
    map.set(id, entry);
  }
  for (const row of comments ?? []) {
    const id = String((row as { reel_id: string }).reel_id);
    const entry = map.get(id) || {
      likeCount: 0,
      commentCount: 0,
      likedByMe: false,
    };
    entry.commentCount += 1;
    map.set(id, entry);
  }
  return map;
}

export async function toggleReelLike(input: {
  customerAppId: string;
  reelId: string;
  appCustomerId: string;
}): Promise<{ liked: boolean; likeCount: number }> {
  const admin = caAdmin();
  const { data: existing } = await admin
    .from("customer_app_reel_likes")
    .select("id")
    .eq("reel_id", input.reelId)
    .eq("app_customer_id", input.appCustomerId)
    .maybeSingle();

  if (existing?.id) {
    const { error } = await admin
      .from("customer_app_reel_likes")
      .delete()
      .eq("id", existing.id);
    if (error) throw new Error(error.message);
  } else {
    const { error } = await admin.from("customer_app_reel_likes").insert({
      customer_app_id: input.customerAppId,
      reel_id: input.reelId,
      app_customer_id: input.appCustomerId,
    });
    if (error) throw new Error(error.message);
  }

  const { count } = await admin
    .from("customer_app_reel_likes")
    .select("id", { count: "exact", head: true })
    .eq("reel_id", input.reelId);

  return { liked: !existing?.id, likeCount: count ?? 0 };
}

export async function listPublishedReelComments(
  reelId: string,
  limit = 40
): Promise<ReelComment[]> {
  const admin = caAdmin();
  const { data, error } = await admin
    .from("customer_app_reel_comments")
    .select(COMMENT_SELECT)
    .eq("reel_id", reelId)
    .eq("status", "published")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(error.message);
  return (data ?? []) as ReelComment[];
}

export async function listReelCommentsForApp(
  customerAppId: string,
  opts?: { reelId?: string; limit?: number }
): Promise<ReelComment[]> {
  const admin = caAdmin();
  let q = admin
    .from("customer_app_reel_comments")
    .select(COMMENT_SELECT)
    .eq("customer_app_id", customerAppId)
    .order("created_at", { ascending: false })
    .limit(opts?.limit ?? 200);
  if (opts?.reelId) q = q.eq("reel_id", opts.reelId);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as ReelComment[];
}

export async function createReelComment(input: {
  customerAppId: string;
  organizationId: string;
  reelId: string;
  appCustomerId: string;
  authorName: string;
  body: string;
}): Promise<ReelComment> {
  const body = input.body.trim().slice(0, 500);
  if (body.length < 1) throw new Error("Comment cannot be empty");
  const admin = caAdmin();
  const { data, error } = await admin
    .from("customer_app_reel_comments")
    .insert({
      customer_app_id: input.customerAppId,
      organization_id: input.organizationId,
      reel_id: input.reelId,
      app_customer_id: input.appCustomerId,
      author_name: input.authorName.trim() || "Customer",
      body,
      status: "published",
    })
    .select(COMMENT_SELECT)
    .single();
  if (error) throw new Error(error.message);
  return data as ReelComment;
}

export async function setReelCommentStatus(
  commentId: string,
  customerAppId: string,
  status: "published" | "hidden"
): Promise<void> {
  const admin = caAdmin();
  const { error } = await admin
    .from("customer_app_reel_comments")
    .update({ status })
    .eq("id", commentId)
    .eq("customer_app_id", customerAppId);
  if (error) throw new Error(error.message);
}

export async function deleteReelComment(
  commentId: string,
  customerAppId: string
): Promise<void> {
  const admin = caAdmin();
  const { error } = await admin
    .from("customer_app_reel_comments")
    .delete()
    .eq("id", commentId)
    .eq("customer_app_id", customerAppId);
  if (error) throw new Error(error.message);
}
