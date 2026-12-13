"use server";

import { revalidatePath } from "next/cache";
import { requireOrganization } from "@/lib/auth/organization";
import { getSession } from "@/lib/auth/session";
import { hasMinimumRole } from "@/lib/permissions/roles";
import { readinessChecklist } from "@/lib/customer-apps/defaults";
import {
  createReel,
  deleteReel,
  getLeaderboardRules,
  getLoyaltyRules,
  getReelById,
  listOrgRetailProducts,
  listProductVisibility,
  listReelsForApp,
  setProductCatalogFeature,
  setProductVisibility,
  setReelPublished,
  updateReel,
  upsertLeaderboardRules,
  upsertLoyaltyRules,
  type LeaderboardRules,
  type LoyaltyRules,
} from "@/lib/customer-apps/engagement";
import {
  getAppConfigBundle,
  getCustomerAppByOrg,
  publishCustomerApp,
  saveDraftSettings,
} from "@/lib/customer-apps/service";
import type { CustomerAppSettings } from "@/lib/customer-apps/types";
import type { CustomerAppNotification } from "@/lib/customer-apps/notifications";
import type { ActionResult } from "@/types/commerce";
import { caAdmin } from "@/lib/customer-apps/admin";
import { createClient } from "@/lib/supabase/server";

/** Salon OWNER/ADMIN = client admin for their org's customer app. */
async function requireSalonAppAdmin() {
  const org = await requireOrganization();
  if (!hasMinimumRole(org.role, "ADMIN")) {
    throw new Error("Only salon owners/admins can manage the customer app");
  }
  const user = await getSession();
  if (!user) throw new Error("Unauthorized");
  return { org, user };
}

async function requireEnabledApp() {
  const ctx = await requireSalonAppAdmin();
  const app = await getCustomerAppByOrg(ctx.org.organizationId);
  if (!app) throw new Error("Customer app is not enabled. Ask Super Admin to enable it.");
  if (app.status === "deactivated" || app.status === "suspended") {
    throw new Error(`App is ${app.status}. Contact Super Admin.`);
  }
  return { ...ctx, app };
}

export async function getSalonCustomerAppDashboard() {
  const { org } = await requireSalonAppAdmin();
  const app = await getCustomerAppByOrg(org.organizationId);
  if (!app) {
    return {
      app: null,
      config: null,
      checklist: [] as ReturnType<typeof readinessChecklist>,
      loyalty: null,
      leaderboard: null,
      reels: [],
      products: [],
      productVisibility: {} as Record<string, boolean>,
      appCustomers: [],
      appBookings: [],
      appProducts: [],
      appDeals: [],
      pointTypes: [],
      leaderboardTiers: [],
      pointsHistory: [],
      notifications: [],
      reviews: [],
      reelComments: [],
      services: [] as {
        id: string;
        name: string;
        loyalty_points: number | null;
      }[],
    };
  }

  const {
    ensureDefaultPointType,
    ensureDefaultLeaderboardTiers,
    listAppCustomers,
    listAppBookings,
    listAppProducts,
    listAppDeals,
    listPointTypes,
    listLeaderboardTiers,
    getPointsHistory,
  } = await import("@/lib/customer-apps/domain");

  await Promise.all([
    ensureDefaultPointType(app.id).catch(() => null),
    ensureDefaultLeaderboardTiers(app.id).catch(() => null),
  ]);

  const settled = await Promise.allSettled([
    getAppConfigBundle(app.id),
    getLoyaltyRules(app.id),
    getLeaderboardRules(app.id),
    listReelsForApp(app.id),
    listOrgRetailProducts(org.organizationId),
    listProductVisibility(app.id),
    listAppCustomers(app.id),
    listAppBookings(app.id),
    listAppProducts(app.id),
    listAppDeals(app.id),
    listPointTypes(app.id),
    listLeaderboardTiers(app.id),
    caAdmin()
      .from("services")
      .select("id, name, loyalty_points")
      .eq("organization_id", org.organizationId)
      .eq("is_active", true)
      .is("deleted_at", null)
      .order("name")
      .limit(200),
    getPointsHistory({ customerAppId: app.id, limit: 200 }),
    import("@/lib/customer-apps/notifications").then((m) =>
      m.listNotificationsForApp(app.id).catch(() => [])
    ),
    import("@/lib/customer-apps/reviews").then((m) =>
      m.listAppReviews(app.id, { limit: 200 }).catch(() => [])
    ),
    import("@/lib/customer-apps/reel-engagement").then((m) =>
      m.listReelCommentsForApp(app.id, { limit: 200 }).catch(() => [])
    ),
  ]);

  const value = <T,>(i: number, fallback: T): T => {
    const r = settled[i];
    return r?.status === "fulfilled" ? (r.value as T) : fallback;
  };

  const config = value(0, null as Awaited<ReturnType<typeof getAppConfigBundle>> | null);
  const loyalty = value(1, null as Awaited<ReturnType<typeof getLoyaltyRules>> | null);
  const leaderboard = value(
    2,
    null as Awaited<ReturnType<typeof getLeaderboardRules>> | null
  );
  const reels = value(3, [] as Awaited<ReturnType<typeof listReelsForApp>>);
  const products = value(4, [] as Awaited<ReturnType<typeof listOrgRetailProducts>>);
  const visMap = value(5, new Map<string, boolean>());
  const appCustomers = value(6, [] as Awaited<ReturnType<typeof listAppCustomers>>);
  const appBookings = value(7, [] as Awaited<ReturnType<typeof listAppBookings>>);
  const appProducts = value(8, [] as Awaited<ReturnType<typeof listAppProducts>>);
  const appDeals = value(9, [] as Awaited<ReturnType<typeof listAppDeals>>);
  const pointTypes = value(10, [] as Awaited<ReturnType<typeof listPointTypes>>);
  const leaderboardTiers = value(
    11,
    [] as Awaited<ReturnType<typeof listLeaderboardTiers>>
  );
  const servicesRes = value(12, { data: [] as { id: string; name: string; loyalty_points: number | null }[] | null });
  const pointsHistory = value(13, [] as Awaited<ReturnType<typeof getPointsHistory>>);
  const notifications = value(14, [] as CustomerAppNotification[]);
  const reviews = value(15, [] as Awaited<
    ReturnType<typeof import("@/lib/customer-apps/reviews").listAppReviews>
  >);
  const reelComments = value(16, [] as Awaited<
    ReturnType<
      typeof import("@/lib/customer-apps/reel-engagement").listReelCommentsForApp
    >
  >);

  const productVisibility: Record<string, boolean> = {};
  for (const [id, v] of visMap) productVisibility[id] = v;

  const { resolveCustomerAppMediaUrl } = await import(
    "@/lib/storage/customer-app-media"
  );
  const safeMedia = async (path: string | null | undefined) => {
    if (!path) return path ?? "";
    try {
      // Don't let slow R2 signing block the whole Customer app page.
      const result = await Promise.race([
        resolveCustomerAppMediaUrl(path),
        new Promise<string | null>((resolve) =>
          setTimeout(() => resolve(path), 2500)
        ),
      ]);
      return result ?? path;
    } catch {
      return path;
    }
  };
  const { aggregatesForTargets } = await import("@/lib/customer-apps/reviews");
  const [productAggs, dealAggs] = await Promise.all([
    aggregatesForTargets(
      app.id,
      "app_product",
      appProducts.map((p) => p.id)
    ).catch(() => new Map()),
    aggregatesForTargets(
      app.id,
      "deal",
      appDeals.map((d) => d.id)
    ).catch(() => new Map()),
  ]);

  const [appProductsView, appDealsView, reelsView, leaderboardTiersView] =
    await Promise.all([
      Promise.all(
        appProducts.map(async (p) => {
          const agg = productAggs.get(p.id);
          return {
            ...p,
            /** Keep `image_url` as the stored R2 path for edits. */
            image_preview: (await safeMedia(p.image_url)) || "",
            avg_rating: agg?.avg_rating ?? 0,
            rating_count: agg?.rating_count ?? 0,
          };
        })
      ),
      Promise.all(
        appDeals.map(async (d) => {
          const agg = dealAggs.get(d.id);
          return {
            ...d,
            /** Keep `image_url` as the stored R2 path for edits. */
            image_preview: (await safeMedia(d.image_url)) || "",
            avg_rating: agg?.avg_rating ?? 0,
            rating_count: agg?.rating_count ?? 0,
          };
        })
      ),
      Promise.all(
        reels.map(async (r) => ({
          ...r,
          video_url: (await safeMedia(r.video_url)) || r.video_url,
          poster_url: (await safeMedia(r.poster_url)) || r.poster_url,
        }))
      ),
      Promise.all(
        leaderboardTiers.map(async (t) => ({
          ...t,
          /** Browser preview; `reward_image_url` stays the stored R2 path. */
          reward_image_preview: (await safeMedia(t.reward_image_url)) || "",
        }))
      ),
    ]);

  const emptyChecklist = readinessChecklist(
    (
      await import("@/lib/customer-apps/defaults")
    ).defaultCustomerAppSettings({ orgName: org.organizationName || "Salon" })
  );

  return {
    app,
    config,
    checklist: config ? readinessChecklist(config.draft) : emptyChecklist,
    loyalty,
    leaderboard,
    reels: reelsView,
    products,
    productVisibility,
    appCustomers,
    appBookings,
    appProducts: appProductsView,
    appDeals: appDealsView,
    pointTypes,
    leaderboardTiers: leaderboardTiersView,
    pointsHistory,
    notifications,
    reviews,
    reelComments,
    services: (servicesRes.data ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      loyalty_points:
        s.loyalty_points == null ? null : Number(s.loyalty_points),
    })),
  };
}

/** Batch-update per-service loyalty points from Customer App → Points & rules. */
export async function salonSaveServiceLoyaltyPoints(
  rows: { id: string; loyalty_points: number | null }[]
): Promise<ActionResult> {
  try {
    const { org } = await requireEnabledApp();
    const supabase = await createClient();
    for (const row of rows) {
      const pts =
        row.loyalty_points == null || !Number.isFinite(row.loyalty_points)
          ? null
          : Math.max(0, Math.trunc(row.loyalty_points));
      const { error } = await supabase
        .from("services")
        .update({ loyalty_points: pts })
        .eq("id", row.id)
        .eq("organization_id", org.organizationId)
        .is("deleted_at", null);
      if (error) return { error: error.message };
    }
    revalidatePath("/customer-app");
    revalidatePath("/services");
    revalidatePath("/pos");
    return { success: true };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "Could not save service points",
    };
  }
}

export async function salonSaveCustomerAppDraft(
  settings: CustomerAppSettings
): Promise<ActionResult> {
  try {
    const { app, user } = await requireEnabledApp();
    await saveDraftSettings({
      customerAppId: app.id,
      actorUserId: user.id,
      settings,
      displayName: settings.branding.appName,
    });
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Save failed" };
  }
}

export async function salonPublishCustomerApp(): Promise<ActionResult> {
  try {
    const { app, user } = await requireEnabledApp();
    const config = await getAppConfigBundle(app.id);
    const failed = readinessChecklist(config.draft).filter((c) => !c.ok);
    if (failed.length) {
      return { error: `Not ready: ${failed.map((f) => f.label).join(", ")}` };
    }
    await publishCustomerApp({ customerAppId: app.id, actorUserId: user.id });
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Publish failed" };
  }
}

async function syncFeatureOnDraftAndLive(
  customerAppId: string,
  actorUserId: string,
  feature:
    | "loyalty"
    | "leaderboard"
    | "product_catalog"
    | "deals"
    | "notifications"
    | "reviews",
  enabled: boolean,
  appStatus: string
) {
  const config = await getAppConfigBundle(customerAppId);
  const nextDraft = {
    ...config.draft,
    features: { ...config.draft.features, [feature]: enabled },
  };
  await saveDraftSettings({
    customerAppId,
    actorUserId,
    settings: nextDraft,
  });
  // If already live, patch published features too so mobile sees toggles without a full republish
  if (appStatus === "published" && config.published) {
    const admin = caAdmin();
    await admin
      .from("customer_app_configs")
      .update({
        published: {
          ...config.published,
          features: { ...config.published.features, [feature]: enabled },
        },
      })
      .eq("customer_app_id", customerAppId);
  }
}

/** After catalog/rules change: enable features, notify mobile inbox, bust caches. */
async function pushLiveCatalogUpdate(input: {
  appId: string;
  appSlug: string;
  appStatus: string;
  organizationId: string;
  actorUserId: string;
  features?: Array<
    | "loyalty"
    | "leaderboard"
    | "product_catalog"
    | "deals"
    | "notifications"
    | "reviews"
  >;
  notification?: {
    title: string;
    body: string;
    kind?: "announcement" | "promo" | "rules" | "reminder";
  };
}) {
  const features = [
    ...(input.features ?? []),
    "notifications" as const,
  ];
  for (const feature of [...new Set(features)]) {
    await syncFeatureOnDraftAndLive(
      input.appId,
      input.actorUserId,
      feature,
      true,
      input.appStatus
    );
  }
  if (input.notification) {
    const { notifyCustomerAppAudience } = await import(
      "@/lib/customer-apps/notifications"
    );
    await notifyCustomerAppAudience({
      customerAppId: input.appId,
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      title: input.notification.title,
      body: input.notification.body,
      kind: input.notification.kind,
    });
  }
  const { invalidateCustomerAppPublishedCache } = await import(
    "@/lib/customer-apps/service"
  );
  invalidateCustomerAppPublishedCache(input.appSlug);
}

export async function salonSaveLoyaltyRules(rules: LoyaltyRules): Promise<ActionResult> {
  try {
    const { app, user, org } = await requireEnabledApp();
    await upsertLoyaltyRules(app.id, user.id, rules);
    // Keep mobile published config.features.loyalty in sync with rules.enabled
    await syncFeatureOnDraftAndLive(
      app.id,
      user.id,
      "loyalty",
      rules.enabled,
      app.status
    );
    if (rules.enabled) {
      await pushLiveCatalogUpdate({
        appId: app.id,
        appSlug: app.slug,
        appStatus: app.status,
        organizationId: org.organizationId,
        actorUserId: user.id,
        features: ["loyalty"],
        notification: {
          title: "Points rules updated",
          body: "Your salon updated how you earn and redeem points. Open Rewards to see the latest rules.",
          kind: "rules",
        },
      });
    } else {
      const {
        getCustomerAppOrganizationIds,
        invalidateCustomerAppByOrgCache,
        invalidateCustomerAppPublishedCache,
      } = await import("@/lib/customer-apps/service");
      invalidateCustomerAppPublishedCache(app.slug);
      const orgIds = await getCustomerAppOrganizationIds(app.id);
      for (const id of orgIds) invalidateCustomerAppByOrgCache(id);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save points rules" };
  }
}

export async function salonCreateNotification(input: {
  title: string;
  body: string;
  kind?: "announcement" | "promo" | "rules" | "reminder";
  publish?: boolean;
}): Promise<ActionResult> {
  try {
    const { app, user, org } = await requireEnabledApp();
    const { createNotification } = await import("@/lib/customer-apps/notifications");
    await createNotification({
      customerAppId: app.id,
      organizationId: org.organizationId,
      actorUserId: user.id,
      title: input.title,
      body: input.body,
      kind: input.kind,
      publish: input.publish ?? true,
    });
    await syncFeatureOnDraftAndLive(
      app.id,
      user.id,
      "notifications",
      true,
      app.status
    );
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not create notification" };
  }
}

export async function salonToggleNotification(
  notificationId: string,
  published: boolean
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { setNotificationPublished } = await import(
      "@/lib/customer-apps/notifications"
    );
    await setNotificationPublished(app.id, notificationId, published);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not update notification" };
  }
}

export async function salonDeleteNotification(
  notificationId: string
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { deleteNotification } = await import("@/lib/customer-apps/notifications");
    await deleteNotification(app.id, notificationId);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not delete notification" };
  }
}

export async function salonSaveLeaderboardRules(
  rules: LeaderboardRules
): Promise<ActionResult> {
  try {
    const { app, user, org } = await requireEnabledApp();
    await upsertLeaderboardRules(app.id, user.id, rules);
    await syncFeatureOnDraftAndLive(
      app.id,
      user.id,
      "leaderboard",
      rules.enabled,
      app.status
    );
    if (rules.enabled) {
      await pushLiveCatalogUpdate({
        appId: app.id,
        appSlug: app.slug,
        appStatus: app.status,
        organizationId: org.organizationId,
        actorUserId: user.id,
        features: ["leaderboard"],
        notification: {
          title: "Leaderboard updated",
          body: "Leaderboard rules changed. Open Rewards to see rankings and prizes.",
          kind: "rules",
        },
      });
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save leaderboard rules" };
  }
}

export async function salonSetProductCatalogEnabled(
  enabled: boolean
): Promise<ActionResult> {
  try {
    const { app, user } = await requireEnabledApp();
    await setProductCatalogFeature(app.id, enabled);
    await syncFeatureOnDraftAndLive(
      app.id,
      user.id,
      "product_catalog",
      enabled,
      app.status
    );
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

export async function salonSetProductAppVisible(
  productId: string,
  visible: boolean
): Promise<ActionResult> {
  try {
    const { app, org } = await requireEnabledApp();
    await setProductVisibility(app.id, org.organizationId, productId, visible);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Visibility update failed" };
  }
}

export async function salonAddReel(input: {
  title: string;
  caption: string;
  videoUrl: string;
  posterUrl?: string;
  productId?: string;
}): Promise<ActionResult> {
  try {
    const { app, org, user } = await requireEnabledApp();
    if (!input.videoUrl.trim()) return { error: "Video URL is required" };
    const title = input.title || "Reel";
    await createReel({
      customerAppId: app.id,
      organizationId: org.organizationId,
      actorUserId: user.id,
      title,
      caption: input.caption || "",
      videoUrl: input.videoUrl,
      posterUrl: input.posterUrl,
      productId: input.productId || null,
      isPublished: true,
    });
    await pushLiveCatalogUpdate({
      appId: app.id,
      appSlug: app.slug,
      appStatus: app.status,
      organizationId: org.organizationId,
      actorUserId: user.id,
      notification: {
        title: "New reel dropped",
        body: `${title} is ready to watch in Reels.`,
        kind: "promo",
      },
    });
    // Enable reels-style discovery via homepage sections if needed
    const config = await getAppConfigBundle(app.id);
    const sections = new Set(config.draft.experience.homepageSections);
    sections.add("reels");
    await saveDraftSettings({
      customerAppId: app.id,
      actorUserId: user.id,
      settings: {
        ...config.draft,
        experience: {
          ...config.draft.experience,
          homepageSections: [...sections],
          navItems: Array.from(new Set([...config.draft.experience.navItems, "reels"])),
        },
      },
    });
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not add reel" };
  }
}

export async function salonToggleReel(
  reelId: string,
  isPublished: boolean
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    await setReelPublished(reelId, app.id, isPublished);
    if (app.slug) {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

/** Load one reel with playable signed URLs + raw storage paths for edit. */
export async function salonGetReel(reelId: string): Promise<
  ActionResult & {
    reel?: {
      id: string;
      title: string;
      caption: string;
      isPublished: boolean;
      videoPath: string;
      posterPath: string;
      videoUrl: string | null;
      posterUrl: string | null;
    };
  }
> {
  try {
    const { app } = await requireEnabledApp();
    const reel = await getReelById(reelId, app.id);
    if (!reel) return { error: "Reel not found" };
    const { resolveCustomerAppMediaUrl } = await import(
      "@/lib/storage/customer-app-media"
    );
    const [videoUrl, posterUrl] = await Promise.all([
      resolveCustomerAppMediaUrl(reel.video_url),
      resolveCustomerAppMediaUrl(reel.poster_url),
    ]);
    return {
      success: true,
      reel: {
        id: reel.id,
        title: reel.title || "",
        caption: reel.caption || "",
        isPublished: reel.is_published,
        videoPath: reel.video_url || "",
        posterPath: reel.poster_url || "",
        videoUrl,
        posterUrl,
      },
    };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not load reel" };
  }
}

export async function salonUpdateReel(input: {
  reelId: string;
  title: string;
  caption: string;
  videoUrl?: string;
  posterUrl?: string | null;
  isPublished?: boolean;
}): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    if (!input.reelId) return { error: "Reel id required" };
    const existing = await getReelById(input.reelId, app.id);
    if (!existing) return { error: "Reel not found" };

    const nextVideo = input.videoUrl?.trim() || existing.video_url;
    if (!nextVideo) return { error: "Video is required" };
    const nextPoster =
      input.posterUrl === undefined
        ? existing.poster_url
        : input.posterUrl?.trim() || null;

    const { deleteCustomerAppMedia } = await import(
      "@/lib/storage/customer-app-media"
    );
    if (nextVideo !== existing.video_url) {
      await deleteCustomerAppMedia(existing.video_url);
    }
    if ((nextPoster || "") !== (existing.poster_url || "")) {
      await deleteCustomerAppMedia(existing.poster_url);
    }

    await updateReel({
      reelId: input.reelId,
      customerAppId: app.id,
      title: input.title,
      caption: input.caption,
      videoUrl: nextVideo,
      posterUrl: nextPoster,
      isPublished: input.isPublished,
    });

    if (app.slug) {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not update reel" };
  }
}

export async function salonDeleteReel(reelId: string): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const reel = await getReelById(reelId, app.id);
    if (reel) {
      const { deleteCustomerAppMediaMany } = await import(
        "@/lib/storage/customer-app-media"
      );
      await deleteCustomerAppMediaMany([reel.video_url, reel.poster_url]);
    }
    await deleteReel(reelId, app.id);
    if (app.slug) {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Delete failed" };
  }
}

export async function salonSetReelCommentStatus(
  commentId: string,
  status: "published" | "hidden"
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { setReelCommentStatus } = await import(
      "@/lib/customer-apps/reel-engagement"
    );
    await setReelCommentStatus(commentId, app.id, status);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

export async function salonDeleteReelComment(
  commentId: string
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { deleteReelComment } = await import(
      "@/lib/customer-apps/reel-engagement"
    );
    await deleteReelComment(commentId, app.id);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Delete failed" };
  }
}

/** Grant points of a specific type to an app customer phone. */
export async function salonGrantTestPoints(
  phone: string,
  points: number,
  pointTypeId?: string
): Promise<ActionResult> {
  try {
    const { app, org } = await requireEnabledApp();
    const { ensureDefaultPointType, awardTypedPoints, upsertAppCustomer } =
      await import("@/lib/customer-apps/domain");
    const type =
      pointTypeId ||
      (await ensureDefaultPointType(app.id)).id;
    const appCustomer = await upsertAppCustomer({
      customerAppId: app.id,
      organizationId: org.organizationId,
      firstName: "Guest",
      phone,
    });
    const delta = Math.trunc(points);
    await awardTypedPoints({
      customerAppId: app.id,
      organizationId: org.organizationId,
      phone,
      pointTypeId: type,
      delta,
      reason: "Salon adjustment",
      idempotencyKey: `manual:${app.id}:${phone}:${type}:${Date.now()}`,
      appCustomerId: appCustomer.id,
    });
    const { notifyCustomerPointsPush } = await import("@/lib/customer-apps/push");
    notifyCustomerPointsPush({
      customerAppId: app.id,
      appCustomerId: appCustomer.id,
      title: delta > 0 ? "Points added" : "Points updated",
      body:
        delta > 0
          ? `You received +${delta} points from your salon.`
          : `Your points were updated by ${delta}.`,
    });
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Grant failed" };
  }
}

export async function salonUpsertAppCustomer(input: {
  firstName: string;
  lastName?: string;
  phone: string;
  email?: string;
  salonCustomerId?: string | null;
}): Promise<ActionResult> {
  try {
    const { app, org } = await requireEnabledApp();
    const { upsertAppCustomer } = await import("@/lib/customer-apps/domain");
    await upsertAppCustomer({
      customerAppId: app.id,
      organizationId: org.organizationId,
      ...input,
    });
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Save failed" };
  }
}

export async function salonLinkAppCustomer(
  appCustomerId: string,
  salonCustomerId: string | null
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { linkAppCustomerToSalon } = await import("@/lib/customer-apps/domain");
    await linkAppCustomerToSalon(appCustomerId, app.id, salonCustomerId);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Link failed" };
  }
}

/** Upload product/deal/reel media to R2; returns path to store + preview URL.
 * Accepts FormData (`kind` + `file`) so the browser File transfers reliably. */
export async function salonUploadCustomerAppMedia(
  formData: FormData
): Promise<ActionResult & { path?: string; url?: string }> {
  try {
    const { app, org } = await requireEnabledApp();
    const kindRaw = String(formData.get("kind") || "");
    const file = formData.get("file");
    const kinds = [
      "product",
      "deal",
      "reel-poster",
      "reel-video",
      "leaderboard-reward",
    ] as const;
    if (!kinds.includes(kindRaw as (typeof kinds)[number])) {
      return { error: "Invalid media kind." };
    }
    if (!(file instanceof Blob) || file.size <= 0) {
      return { error: "Choose an image or video file to upload." };
    }
    // Always normalize to File so Windows empty MIME + missing name still infer from filename.
    const namedFile = new File(
      [file],
      file instanceof File && file.name.trim() ? file.name : "upload.bin",
      { type: file.type || "application/octet-stream" }
    );
    const { uploadCustomerAppMediaFile } = await import(
      "@/lib/storage/customer-app-media"
    );
    const res = await uploadCustomerAppMediaFile({
      organizationId: org.organizationId,
      customerAppId: app.id,
      kind: kindRaw as (typeof kinds)[number],
      file: namedFile,
    });
    if (res.error || !res.data) return { error: res.error || "Upload failed" };
    return { success: true, path: res.data.path, url: res.data.url };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Upload failed" };
  }
}

export async function salonCreateAppProduct(input: {
  title: string;
  description?: string;
  price: number;
  imageUrl?: string;
  posProductId?: string | null;
}): Promise<ActionResult> {
  try {
    const { app, org, user } = await requireEnabledApp();
    const { createAppProduct } = await import("@/lib/customer-apps/domain");
    const { normalizeStoredCustomerAppMedia } = await import(
      "@/lib/storage/customer-app-media"
    );
    const imageUrl = normalizeStoredCustomerAppMedia(input.imageUrl) || undefined;
    const product = await createAppProduct({
      customerAppId: app.id,
      organizationId: org.organizationId,
      title: input.title,
      description: input.description,
      price: input.price,
      posProductId: input.posProductId,
      imageUrl,
    });
    // Notify/catalog sync must never roll back a successful product insert
    // (was surfacing as a "crash" after image + save on products only).
    try {
      await pushLiveCatalogUpdate({
        appId: app.id,
        appSlug: app.slug,
        appStatus: app.status,
        organizationId: org.organizationId,
        actorUserId: user.id,
        features: ["product_catalog"],
        notification: {
          title: "New product in the app",
          body: `${product.title} is now in the shop${
            product.price > 0 ? ` · ${product.price}` : ""
          }. Open Shop to browse.`,
          kind: "promo",
        },
      });
    } catch (notifyErr) {
      console.error("[salonCreateAppProduct] pushLiveCatalogUpdate", notifyErr);
      try {
        const { invalidateCustomerAppPublishedCache } = await import(
          "@/lib/customer-apps/service"
        );
        invalidateCustomerAppPublishedCache(app.slug);
      } catch {
        /* ignore */
      }
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Create failed" };
  }
}

export async function salonToggleAppProduct(
  productId: string,
  isActive: boolean
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { updateAppProduct } = await import("@/lib/customer-apps/domain");
    await updateAppProduct(productId, app.id, { is_active: isActive });
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

/** Full edit for an app catalog product (title, price, image, etc.). */
export async function salonUpdateAppProduct(
  productId: string,
  input: {
    title: string;
    description?: string;
    price: number;
    imageUrl?: string | null;
  }
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { updateAppProduct, listAppProducts } = await import(
      "@/lib/customer-apps/domain"
    );
    const products = await listAppProducts(app.id);
    const existing = products.find((p) => p.id === productId);
    if (!existing) return { error: "Product not found" };

    const { normalizeStoredCustomerAppMedia, deleteCustomerAppMedia } =
      await import("@/lib/storage/customer-app-media");
    const nextImage =
      input.imageUrl === undefined
        ? existing.image_url
        : normalizeStoredCustomerAppMedia(input.imageUrl);
    await updateAppProduct(productId, app.id, {
      title: input.title.trim(),
      description: input.description?.trim() || "",
      price: Number.isFinite(input.price) ? input.price : 0,
      image_url: nextImage,
    });

    if (
      existing.image_url &&
      nextImage !== existing.image_url &&
      input.imageUrl !== undefined
    ) {
      await deleteCustomerAppMedia(existing.image_url);
    }

    if (app.slug) {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

export async function salonDeleteAppProduct(productId: string): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { deleteAppProduct, listAppProducts } = await import(
      "@/lib/customer-apps/domain"
    );
    const products = await listAppProducts(app.id);
    const product = products.find((p) => p.id === productId);
    if (product?.image_url) {
      const { deleteCustomerAppMedia } = await import(
        "@/lib/storage/customer-app-media"
      );
      await deleteCustomerAppMedia(product.image_url);
    }
    await deleteAppProduct(productId, app.id);
    if (app.slug) {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Delete failed" };
  }
}

export async function salonCreateAppDeal(input: {
  title: string;
  description?: string;
  discountPercent?: number | null;
  discountAmount?: number | null;
  imageUrl?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  appProductId?: string | null;
  serviceId?: string | null;
  isPublished?: boolean;
}): Promise<ActionResult> {
  try {
    const { app, org, user } = await requireEnabledApp();
    const { createAppDeal } = await import("@/lib/customer-apps/domain");
    const { normalizeStoredCustomerAppMedia } = await import(
      "@/lib/storage/customer-app-media"
    );
    const deal = await createAppDeal({
      customerAppId: app.id,
      organizationId: org.organizationId,
      ...input,
      imageUrl: normalizeStoredCustomerAppMedia(input.imageUrl) || undefined,
    });
    if (deal.is_published) {
      const discount =
        deal.discount_percent != null
          ? ` · ${deal.discount_percent}% off`
          : deal.discount_amount != null
            ? ` · save ${deal.discount_amount}`
            : "";
      try {
        await pushLiveCatalogUpdate({
          appId: app.id,
          appSlug: app.slug,
          appStatus: app.status,
          organizationId: org.organizationId,
          actorUserId: user.id,
          features: ["deals"],
          notification: {
            title: "New deal available",
            body: `${deal.title}${discount}. Open Shop to claim it.`,
            kind: "promo",
          },
        });
      } catch (notifyErr) {
        console.error("[salonCreateAppDeal] pushLiveCatalogUpdate", notifyErr);
        try {
          const { invalidateCustomerAppPublishedCache } = await import(
            "@/lib/customer-apps/service"
          );
          invalidateCustomerAppPublishedCache(app.slug);
        } catch {
          /* ignore */
        }
      }
    } else {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Create failed" };
  }
}

export async function salonToggleAppDeal(
  dealId: string,
  isPublished: boolean
): Promise<ActionResult> {
  try {
    const { app, org, user } = await requireEnabledApp();
    const { updateAppDeal, listAppDeals } = await import(
      "@/lib/customer-apps/domain"
    );
    await updateAppDeal(dealId, app.id, { is_published: isPublished });
    if (isPublished) {
      const deals = await listAppDeals(app.id);
      const deal = deals.find((d) => d.id === dealId);
      await pushLiveCatalogUpdate({
        appId: app.id,
        appSlug: app.slug,
        appStatus: app.status,
        organizationId: org.organizationId,
        actorUserId: user.id,
        features: ["deals"],
        notification: {
          title: "Deal is live",
          body: `${deal?.title || "A deal"} is now available in the app shop.`,
          kind: "promo",
        },
      });
    } else {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

/** Full edit for an app deal (title, discount, image, etc.). */
export async function salonUpdateAppDeal(
  dealId: string,
  input: {
    title: string;
    description?: string;
    discountPercent?: number | null;
    imageUrl?: string | null;
  }
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { updateAppDeal, listAppDeals } = await import(
      "@/lib/customer-apps/domain"
    );
    const deals = await listAppDeals(app.id);
    const existing = deals.find((d) => d.id === dealId);
    if (!existing) return { error: "Deal not found" };

    const { normalizeStoredCustomerAppMedia, deleteCustomerAppMedia } =
      await import("@/lib/storage/customer-app-media");
    const nextImage =
      input.imageUrl === undefined
        ? existing.image_url
        : normalizeStoredCustomerAppMedia(input.imageUrl);

    await updateAppDeal(dealId, app.id, {
      title: input.title.trim(),
      description: input.description?.trim() || "",
      discount_percent:
        input.discountPercent == null || !Number.isFinite(input.discountPercent)
          ? null
          : input.discountPercent,
      image_url: nextImage,
    });

    if (
      existing.image_url &&
      nextImage !== existing.image_url &&
      input.imageUrl !== undefined
    ) {
      await deleteCustomerAppMedia(existing.image_url);
    }

    if (app.slug) {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

export async function salonDeleteAppDeal(dealId: string): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { deleteAppDeal, listAppDeals } = await import(
      "@/lib/customer-apps/domain"
    );
    const deals = await listAppDeals(app.id);
    const deal = deals.find((d) => d.id === dealId);
    if (deal?.image_url) {
      const { deleteCustomerAppMedia } = await import(
        "@/lib/storage/customer-app-media"
      );
      await deleteCustomerAppMedia(deal.image_url);
    }
    await deleteAppDeal(dealId, app.id);
    if (app.slug) {
      const { invalidateCustomerAppPublishedCache } = await import(
        "@/lib/customer-apps/service"
      );
      invalidateCustomerAppPublishedCache(app.slug);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Delete failed" };
  }
}

export async function salonCreatePointType(input: {
  code: string;
  name: string;
  description?: string;
  icon?: string;
  color?: string;
  earnHint?: string;
  defaultPoints?: number;
}): Promise<ActionResult> {
  try {
    const { app, org, user } = await requireEnabledApp();
    const { createPointType } = await import("@/lib/customer-apps/domain");
    await createPointType({ customerAppId: app.id, ...input });
    await pushLiveCatalogUpdate({
      appId: app.id,
      appSlug: app.slug,
      appStatus: app.status,
      organizationId: org.organizationId,
      actorUserId: user.id,
      features: ["loyalty"],
      notification: {
        title: "New points type",
        body: `${input.name || "A new point type"} was added. Check Rewards for how to earn it.`,
        kind: "rules",
      },
    });
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Create failed" };
  }
}

export async function salonUpdatePointType(
  id: string,
  patch: {
    name?: string;
    description?: string;
    icon?: string;
    color?: string;
    earn_hint?: string;
    default_points?: number;
    is_active?: boolean;
  }
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { updatePointType } = await import("@/lib/customer-apps/domain");
    await updatePointType(id, app.id, patch);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

export async function salonDeletePointType(id: string): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { deletePointType } = await import("@/lib/customer-apps/domain");
    await deletePointType(id, app.id);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Delete failed" };
  }
}

export async function salonSaveLeaderboardTier(input: {
  rank: number;
  title: string;
  description?: string;
  rewardKind: "service" | "product" | "custom";
  rewardImageUrl?: string | null;
  serviceId?: string | null;
  appProductId?: string | null;
  customRewardLabel?: string;
}): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { listLeaderboardTiers, upsertLeaderboardTier } = await import(
      "@/lib/customer-apps/domain"
    );
    const { deleteCustomerAppMedia } = await import(
      "@/lib/storage/customer-app-media"
    );
    const existing = (await listLeaderboardTiers(app.id)).find(
      (t) => t.rank === input.rank
    );
    const nextImage = input.rewardImageUrl?.trim() || null;
    const prevImage = existing?.reward_image_url || null;
    await upsertLeaderboardTier({ customerAppId: app.id, ...input });
    if ((nextImage || "") !== (prevImage || "")) {
      await deleteCustomerAppMedia(prevImage);
    }
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Save failed" };
  }
}

export async function salonEnsureEngagementDefaults(): Promise<void> {
  const { app, user } = await requireEnabledApp();
  const admin = caAdmin();
  await admin.from("customer_app_loyalty_rules").upsert(
    { customer_app_id: app.id, updated_by: user.id },
    { onConflict: "customer_app_id", ignoreDuplicates: true }
  );
  await admin.from("customer_app_leaderboard_rules").upsert(
    { customer_app_id: app.id, updated_by: user.id },
    { onConflict: "customer_app_id", ignoreDuplicates: true }
  );
  const { ensureDefaultPointType, ensureDefaultLeaderboardTiers } =
    await import("@/lib/customer-apps/domain");
  await ensureDefaultPointType(app.id);
  await ensureDefaultLeaderboardTiers(app.id);
}

export async function salonSetReviewStatus(
  reviewId: string,
  status: "published" | "hidden" | "pending"
): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { setReviewStatus } = await import("@/lib/customer-apps/reviews");
    await setReviewStatus(reviewId, app.id, status);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Update failed" };
  }
}

export async function salonDeleteReview(reviewId: string): Promise<ActionResult> {
  try {
    const { app } = await requireEnabledApp();
    const { deleteAppReview } = await import("@/lib/customer-apps/reviews");
    await deleteAppReview(reviewId, app.id);
    revalidatePath("/customer-app");
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Delete failed" };
  }
}

/** POS / invoice screen — save a star review bound to a completed sale line. */
export async function salonSubmitSaleReview(input: {
  saleId: string;
  targetType: "service" | "app_product" | "deal" | "pos_product";
  targetId: string;
  targetName: string;
  rating: number;
  comment?: string;
}): Promise<ActionResult> {
  try {
    const { app, org, user } = await requireEnabledApp();
    const { upsertSaleReview } = await import("@/lib/customer-apps/reviews");
    const { createClient } = await import("@/lib/supabase/server");
    const supabase = await createClient();
    const { data: sale } = await supabase
      .from("sales")
      .select("id, customer_id, organization_id")
      .eq("id", input.saleId)
      .eq("organization_id", org.organizationId)
      .maybeSingle();
    if (!sale) return { error: "Sale not found" };

    let reviewerName = "";
    if (sale.customer_id) {
      const { data: cust } = await supabase
        .from("customers")
        .select("first_name, last_name")
        .eq("id", sale.customer_id)
        .maybeSingle();
      if (cust) {
        reviewerName = [cust.first_name, cust.last_name].filter(Boolean).join(" ");
      }
    }

    await upsertSaleReview({
      customerAppId: app.id,
      organizationId: org.organizationId,
      saleId: input.saleId,
      targetType: input.targetType,
      targetId: input.targetId,
      targetName: input.targetName,
      rating: input.rating,
      comment: input.comment,
      crmCustomerId: sale.customer_id,
      createdBy: user.id,
      reviewerName,
    });

    // Keep reviews feature on for the live app catalog.
    try {
      await pushLiveCatalogUpdate({
        appId: app.id,
        appSlug: app.slug,
        appStatus: app.status,
        organizationId: org.organizationId,
        actorUserId: user.id,
        features: ["reviews"],
      });
    } catch {
      /* soft-fail */
    }

    revalidatePath("/customer-app");
    revalidatePath(`/sales/${input.saleId}`);
    return { success: true };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Could not save review" };
  }
}

export async function salonListSaleReviews(saleId: string) {
  try {
    const { app } = await requireEnabledApp();
    const { listReviewsForSale } = await import("@/lib/customer-apps/reviews");
    return { reviews: await listReviewsForSale(app.id, saleId) };
  } catch (e) {
    return {
      reviews: [] as Awaited<
        ReturnType<typeof import("@/lib/customer-apps/reviews").listReviewsForSale>
      >,
      error: e instanceof Error ? e.message : "Load failed",
    };
  }
}
