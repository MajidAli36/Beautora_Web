/** Shared Customer API response shapes — mirrors `/api/customer/v1/*`. */

export type AppConfigResponse = {
  slug: string;
  status: string;
  displayName: string;
  settings: {
    branding: {
      appName: string;
      brandName: string;
      salonDisplayName: string;
      shortDescription: string;
      primaryColor: string;
      accentColor: string;
      whatsappNumber: string;
      supportPhone: string;
      logoUrl?: string | null;
    };
    experience: {
      welcomeMessage: string;
      homepageHeadline: string;
      homepageDescription: string;
      bookingInstructions?: string;
      cancellationPolicy?: string;
      promoBannerUrl?: string | null;
    };
    features: Partial<
      Record<
        | "online_appointments"
        | "product_catalog"
        | "deals"
        | "loyalty"
        | "leaderboard"
        | "referrals"
        | "whatsapp"
        | "notifications"
        | "reviews"
        | "memberships",
        boolean | undefined
      >
    >;
  };
  organizationIds: string[];
};

export type SalonPaymentAccount = {
  id: string;
  account_type: string;
  label: string;
  account_title: string | null;
  account_number: string;
  bank_name: string | null;
  extra_note: string | null;
  sort_order?: number;
};

export type SalonBusinessHoursDay = {
  day: string;
  label: string;
  closed: boolean;
  open: string;
  close: string;
};

export type SalonRow = {
  id: string;
  name: string;
  slug: string;
  city: string | null;
  phone: string | null;
  email?: string | null;
  whatsapp_phone?: string | null;
  tagline: string | null;
  address?: string | null;
  arrival_notes?: string | null;
  business_hours?: SalonBusinessHoursDay[] | null;
  payment_accounts?: SalonPaymentAccount[];
  booking_advance_amount?: number | null;
  booking_advance_percent?: number | null;
  booking_payment_instructions?: string | null;
};

export type ServiceRow = {
  id: string;
  organization_id: string;
  name: string;
  description: string | null;
  duration_minutes: number;
  price: number;
  loyalty_points?: number | null;
};

export type StaffRow = {
  id: string;
  organizationId: string;
  fullName: string;
  jobTitle: string | null;
};

export type ProductRow = {
  id: string;
  organizationId?: string;
  name: string;
  title?: string;
  description: string | null;
  retail_price: number;
  price?: number;
  imageUrl?: string | null;
  stock_quantity: number | null;
  product_kind: string;
  avgRating?: number;
  ratingCount?: number;
};

export type DealRow = {
  id: string;
  title: string;
  description: string;
  discountPercent: number | null;
  discountAmount: number | null;
  imageUrl: string | null;
  startsAt: string | null;
  endsAt: string | null;
  avgRating?: number;
  ratingCount?: number;
};

export type ReelRow = {
  id: string;
  title: string;
  caption: string;
  videoUrl: string;
  posterUrl: string | null;
  productId: string | null;
  serviceId: string | null;
  sortOrder: number;
  likeCount?: number;
  commentCount?: number;
  likedByMe?: boolean;
};

export type ReelCommentRow = {
  id: string;
  body: string;
  authorName: string;
  createdAt: string;
};

export type ReviewPromptItem = {
  targetType: "service" | "app_product" | "deal" | "pos_product";
  targetId: string;
  targetName: string;
};

export type ReviewPromptRow = {
  id: string;
  saleId: string | null;
  createdAt: string;
  items: ReviewPromptItem[];
};

export type PublishedReviewRow = {
  id: string;
  rating: number;
  comment: string;
  reviewerName: string;
  createdAt: string;
  targetType: string;
  targetId: string;
  targetName: string;
};

export type PointTypeRow = {
  id: string;
  code: string;
  name: string;
  description?: string;
  color: string;
  earnHint: string;
  /** Suggested points for this category (from salon admin). */
  defaultPoints?: number;
};

export type PointsHistoryRow = {
  id: string;
  deltaPoints: number;
  balanceAfter: number;
  reason: string;
  pointTypeId: string | null;
  pointTypeName: string | null;
  createdAt: string;
};

export type LeaderboardTierRow = {
  rank: number;
  title: string;
  description: string;
  rewardKind: "service" | "product" | "custom";
  rewardImageUrl: string | null;
  serviceId: string | null;
  appProductId: string | null;
  customRewardLabel: string;
};

export type BookingRow = {
  id: string;
  organization_id: string;
  scheduled_at: string;
  duration_minutes: number;
  status: string;
  source: string;
  booking_number?: string | null;
  notes?: string | null;
};
