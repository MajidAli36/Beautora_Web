/**
 * Beautora Customer API client — live / dynamic only.
 * Single-store: Hair & Care Salon (slug from env or brand default).
 */

import { HAIR_AND_CARE_APP_SLUG } from "../brand/defaults";
import type {
  AppConfigResponse,
  BookingRow,
  DealRow,
  LeaderboardTierRow,
  PointTypeRow,
  PointsHistoryRow,
  ProductRow,
  ReelRow,
  SalonRow,
  ServiceRow,
  StaffRow,
} from "./types";

const API_URL = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");
/** Locked salon slug — Hair & Care unless overridden in .env */
const ENV_APP_SLUG = (
  process.env.EXPO_PUBLIC_APP_SLUG || HAIR_AND_CARE_APP_SLUG
)
  .trim()
  .toLowerCase();

let activeAppSlug = ENV_APP_SLUG;

/** Always-on store slug for this binary. */
export function getFixedAppSlug() {
  return ENV_APP_SLUG || HAIR_AND_CARE_APP_SLUG;
}

export class CustomerApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = "CustomerApiError";
  }
}

export function setActiveAppSlug(slug: string | null | undefined) {
  activeAppSlug = (slug || "").trim().toLowerCase();
}

export function getActiveAppSlug() {
  return activeAppSlug;
}

function assertApiUrl() {
  if (!API_URL) {
    throw new CustomerApiError(
      "Set EXPO_PUBLIC_API_URL to your Beautora server (e.g. http://192.168.x.x:3000).",
      0
    );
  }
}

function assertStoreSelected() {
  assertApiUrl();
  if (!activeAppSlug) {
    throw new CustomerApiError(
      "Choose a salon first — open the store picker.",
      0
    );
  }
}

async function publicFetch<T>(path: string, init?: RequestInit): Promise<T> {
  assertApiUrl();
  const url = `${API_URL}${path}`;
  const method = (init?.method || "GET").toUpperCase();
  const res = await fetch(url, {
    ...init,
    headers: {
      Accept: "application/json",
      // Avoid unnecessary CORS preflight on simple GETs (Expo web → Next API).
      ...(method !== "GET" && method !== "HEAD"
        ? { "Content-Type": "application/json" }
        : {}),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new CustomerApiError(
      typeof data?.error === "string" ? data.error : `HTTP ${res.status}`,
      res.status
    );
  }
  return data as T;
}

async function customerFetch<T>(
  path: string,
  init?: RequestInit & { authToken?: string | null }
): Promise<T> {
  assertStoreSelected();

  const { authToken, ...fetchInit } = init || {};
  const url = new URL(`${API_URL}${path}`);
  if (!url.searchParams.has("app")) url.searchParams.set("app", activeAppSlug);

  const res = await fetch(url.toString(), {
    ...fetchInit,
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "x-beautora-app-slug": activeAppSlug,
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(fetchInit.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new CustomerApiError(
      typeof data?.error === "string" ? data.error : `HTTP ${res.status}`,
      res.status
    );
  }
  return data as T;
}

export type AuthCustomer = {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  accountStatus: string;
  userCode?: string | null;
  username?: string | null;
  cardNumber?: string | null;
};

export type AuthResult = {
  token: string;
  expiresAt: string;
  customer: AuthCustomer;
  welcomePoints?: number;
  referralApplied?: boolean;
};

export type AvailabilitySlot = {
  iso: string;
  label: string;
  staffId: string;
  staffName: string;
  available: boolean;
  booked: boolean;
};

export type PublishedStore = {
  slug: string;
  displayName: string;
  organizationName: string;
  city: string | null;
  shortDescription: string;
  logoUrl: string | null;
  primaryColor: string | null;
  accentColor: string | null;
};

/** Public — no store slug required. */
export function fetchPublishedStores() {
  return publicFetch<{ stores: PublishedStore[] }>("/api/customer/v1/stores");
}

export function registerCustomerAccount(body: {
  fullName: string;
  phone: string;
  email: string;
  pin: string;
  confirmPin: string;
  referralCode?: string;
}) {
  return customerFetch<AuthResult>("/api/customer/v1/auth/register", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchStaffAvailability(input: {
  organizationId: string;
  date: string;
  staffId: string;
  serviceIds: string[];
}) {
  const q = new URLSearchParams({
    organizationId: input.organizationId,
    date: input.date,
    staffId: input.staffId,
    serviceIds: input.serviceIds.join(","),
  });
  return customerFetch<{
    date: string;
    staffId: string;
    slots: AvailabilitySlot[];
  }>(`/api/customer/v1/availability?${q.toString()}`);
}

export function loginCustomerAccount(body: { identifier: string; pin: string }) {
  return customerFetch<AuthResult>("/api/customer/v1/auth/login", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function changeCustomerPinApi(
  authToken: string,
  body: { currentPin: string; newPin: string; confirmPin: string }
) {
  return customerFetch<{
    ok: boolean;
    message: string;
    token: string;
    expiresAt: string;
    customer: AuthCustomer;
  }>("/api/customer/v1/auth/change-pin", {
    method: "POST",
    authToken,
    body: JSON.stringify(body),
  });
}

export function fetchAuthMe(authToken: string) {
  return customerFetch<{ customer: AuthCustomer }>("/api/customer/v1/auth/me", {
    authToken,
  });
}

export function getConfiguredAppSlug() {
  return activeAppSlug;
}

export function getApiBaseUrl() {
  return API_URL || "(not configured)";
}

export function fetchAppConfig() {
  return customerFetch<AppConfigResponse>("/api/customer/v1/app-config");
}

export function fetchSalons() {
  return customerFetch<{ salons: SalonRow[] }>("/api/customer/v1/salons");
}

export function fetchServices() {
  return customerFetch<{ services: ServiceRow[] }>("/api/customer/v1/services");
}

export function fetchStaff(organizationId?: string) {
  const q = organizationId
    ? `?organizationId=${encodeURIComponent(organizationId)}`
    : "";
  return customerFetch<{ staff: StaffRow[] }>(`/api/customer/v1/staff${q}`);
}

export function fetchProducts() {
  return customerFetch<{ products: ProductRow[] }>("/api/customer/v1/products");
}

export function fetchDeals() {
  return customerFetch<{ deals: DealRow[] }>("/api/customer/v1/deals");
}

/** Register Expo push token so OS alerts work when the app is closed. */
export function registerPushTokenWithServer(input: {
  token: string;
  platform?: string | null;
  deviceId?: string | null;
  authToken?: string | null;
}) {
  return customerFetch<{ ok: boolean }>("/api/customer/v1/push-token", {
    method: "POST",
    authToken: input.authToken,
    body: JSON.stringify({
      token: input.token,
      platform: input.platform || undefined,
      deviceId: input.deviceId || undefined,
    }),
  });
}

export function unregisterPushTokenWithServer(input: {
  token: string;
  authToken?: string | null;
}) {
  return customerFetch<{ ok: boolean }>("/api/customer/v1/push-token", {
    method: "DELETE",
    authToken: input.authToken,
    body: JSON.stringify({ token: input.token }),
  });
}

export function fetchReels(authToken?: string | null) {
  return customerFetch<{ reels: ReelRow[] }>("/api/customer/v1/reels", {
    authToken,
  });
}

export function toggleReelLikeApi(reelId: string, authToken: string) {
  return customerFetch<{ success: boolean; liked: boolean; likeCount: number }>(
    "/api/customer/v1/reels/like",
    {
      method: "POST",
      body: JSON.stringify({ reelId }),
      authToken,
    }
  );
}

export function fetchReelComments(reelId: string) {
  return customerFetch<{ comments: import("./types").ReelCommentRow[] }>(
    `/api/customer/v1/reels/comments?reelId=${encodeURIComponent(reelId)}`
  );
}

export function postReelComment(
  reelId: string,
  body: string,
  authToken: string
) {
  return customerFetch<{
    success: boolean;
    comment: import("./types").ReelCommentRow;
  }>("/api/customer/v1/reels/comments", {
    method: "POST",
    body: JSON.stringify({ reelId, body }),
    authToken,
  });
}

export function fetchPendingReviewPrompt(authToken: string) {
  return customerFetch<{ prompt: import("./types").ReviewPromptRow | null }>(
    "/api/customer/v1/review-prompts",
    { authToken }
  );
}

export function respondReviewPrompt(
  authToken: string,
  body: {
    promptId: string;
    action: "dismiss" | "submit";
    ratings?: Array<{
      targetType: string;
      targetId: string;
      targetName?: string;
      rating: number;
      comment?: string;
    }>;
  }
) {
  return customerFetch<{ success: boolean }>("/api/customer/v1/review-prompts", {
    method: "POST",
    body: JSON.stringify(body),
    authToken,
  });
}

export function fetchTargetReviews(targetType: string, targetId: string) {
  return customerFetch<{
    avgRating: number;
    ratingCount: number;
    reviews: import("./types").PublishedReviewRow[];
  }>(
    `/api/customer/v1/reviews?targetType=${encodeURIComponent(targetType)}&targetId=${encodeURIComponent(targetId)}`
  );
}

export function fetchRecentPublishedReviews() {
  return customerFetch<{
    reviews: import("./types").PublishedReviewRow[];
  }>("/api/customer/v1/reviews/feed");
}

export type PublicNotification = {
  id: string;
  title: string;
  body: string;
  kind: string;
  createdAt: string;
  source: "salon" | "system";
};

export function fetchNotifications() {
  return customerFetch<{ notifications: PublicNotification[] }>(
    "/api/customer/v1/notifications"
  );
}

export function fetchLoyalty(phone?: string) {
  const q = phone ? `?phone=${encodeURIComponent(phone)}` : "";
  return customerFetch<{
    rules: {
      pointsPerCompletedBooking: number;
      pointsPerProductPurchase: number;
      pointsPerCurrency: number;
      welcomeBonus: number;
      minRedeemPoints: number;
      redeemPointsPerCurrency: number;
      note: string;
    };
    pointTypes: PointTypeRow[];
    balance: number;
    recent: { delta_points: number; reason: string; created_at: string }[];
    history: PointsHistoryRow[];
  }>(`/api/customer/v1/loyalty${q}`);
}

/** Short-lived QR payload for salon desk to redeem / reduce points. */
export function fetchLoyaltyQrToken(phone: string) {
  const q = new URLSearchParams({ phone });
  return customerFetch<{
    code: string;
    qrPayload: string;
    balance: number;
    expiresAt: string;
    minRedeemPoints: number;
  }>(`/api/customer/v1/loyalty/qr?${q.toString()}`);
}

/** Salon / kiosk redeem — deducts points using a scanned QR token. */
export function redeemLoyaltyPoints(body: {
  token: string;
  points: number;
  reason?: string;
}) {
  return customerFetch<{
    ok: boolean;
    balance: number;
    redeemed: number;
    discountAmount?: number;
    remainderPoints?: number;
    phone?: string;
  }>("/api/customer/v1/loyalty/redeem", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function fetchPointsHistory(phone: string) {
  const q = new URLSearchParams({ phone });
  return customerFetch<{
    phone: string;
    pointTypes: PointTypeRow[];
    history: PointsHistoryRow[];
  }>(`/api/customer/v1/points-history?${q.toString()}`);
}

export function fetchLeaderboard() {
  return customerFetch<{
    title: string;
    metric: string;
    windowDays: number;
    note: string;
    rows: { rank: number; displayName: string; score: number }[];
    tiers: LeaderboardTierRow[];
  }>("/api/customer/v1/leaderboard");
}

export function fetchBookingsByPhone(phone: string) {
  const q = new URLSearchParams({ phone });
  return customerFetch<{ bookings: BookingRow[] }>(
    `/api/customer/v1/bookings?${q.toString()}`
  );
}

export function createBooking(body: {
  organizationId: string;
  firstName: string;
  lastName?: string;
  phone: string;
  email?: string;
  scheduledAt: string;
  staffId: string;
  serviceIds: string[];
  notes?: string;
  advanceAmount?: number;
  advanceMethod?: "CASH" | "CARD" | "OTHER";
  /** data:image/...;base64,... payment screenshot */
  paymentProofBase64?: string;
  paymentProofName?: string;
}) {
  return customerFetch<{
    ok: boolean;
    appointmentId?: string;
    bookingNumber?: string;
    appCustomerId?: string;
    pendingApproval?: boolean;
  }>("/api/customer/v1/bookings", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/**
 * Parallel bootstrap used on app launch / pull-to-refresh.
 * Always hits live Customer App APIs — products, reels, deals, etc.
 */
export async function syncCustomerAppBundle() {
  const config = await fetchAppConfig();
  const features = config.settings.features;

  const [salons, services, products, deals, reels, leaderboard, notifications] =
    await Promise.all([
      fetchSalons().catch(() => ({ salons: [] as SalonRow[] })),
      features.online_appointments !== false
        ? fetchServices().catch(() => ({ services: [] as ServiceRow[] }))
        : Promise.resolve({ services: [] as ServiceRow[] }),
      features.product_catalog
        ? fetchProducts().catch(() => ({ products: [] as ProductRow[] }))
        : Promise.resolve({ products: [] as ProductRow[] }),
      features.deals
        ? fetchDeals().catch(() => ({ deals: [] as DealRow[] }))
        : Promise.resolve({ deals: [] as DealRow[] }),
      fetchReels().catch(() => ({ reels: [] as ReelRow[] })),
      features.leaderboard
        ? fetchLeaderboard().catch(() => null)
        : Promise.resolve(null),
      features.notifications
        ? fetchNotifications().catch(() => ({
            notifications: [] as PublicNotification[],
          }))
        : Promise.resolve({ notifications: [] as PublicNotification[] }),
    ]);

  return {
    config,
    salons: salons.salons,
    services: services.services,
    products: products.products,
    deals: deals.deals,
    reels: reels.reels,
    leaderboard,
    notifications: notifications.notifications,
    syncedAt: new Date().toISOString(),
  };
}

export type CustomerAppBundle = Awaited<ReturnType<typeof syncCustomerAppBundle>>;
