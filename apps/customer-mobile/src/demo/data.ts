/**
 * Static demo dataset for client walkthroughs.
 * Shapes match `src/api/types.ts` + client response contracts.
 * When going live: set EXPO_PUBLIC_DEMO_MODE=false — no UI rewrite needed.
 */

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
} from "../api/types";

export type DemoNotification = {
  id: string;
  title: string;
  body: string;
  kind: string;
  createdAt: string;
  source: "salon" | "system";
};

const ORG_MAIN = "demo-org-glow-main";
const ORG_BRANCH = "demo-org-glow-dha";

const daysAgo = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
};

const daysFromNow = (n: number, hour = 11) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
};

export const DEMO_APP_CONFIG: AppConfigResponse = {
  slug: "hair-and-care-demo",
  status: "published",
  displayName: "Hair and Care Salon",
  settings: {
    branding: {
      appName: "Hair and Care",
      brandName: "Hair and Care Salon",
      salonDisplayName: "Hair and Care Salon",
      shortDescription: "Hair · Beauty · Care — book, earn rewards, look your best.",
      primaryColor: "#4A0A12",
      accentColor: "#D4AF37",
      whatsappNumber: "+923001234567",
      supportPhone: "+924235551234",
      logoUrl: null,
    },
    experience: {
      welcomeMessage: "Welcome to Hair and Care Salon — your beauty, rewarded.",
      homepageHeadline: "Hair · Beauty · Care.",
      homepageDescription:
        "Book appointments, unlock loyalty points, and shop exclusive salon deals — all in one app.",
      bookingInstructions:
        "Pick a salon, service, and stylist. Arrive 5 minutes early. Cancel at least 4 hours before.",
      cancellationPolicy:
        "Free cancellation up to 4 hours before your appointment. Late cancels may forfeit points.",
      promoBannerUrl: null,
    },
    features: {
      online_appointments: true,
      product_catalog: true,
      deals: true,
      loyalty: true,
      leaderboard: true,
      referrals: true,
      whatsapp: true,
      notifications: true,
      reviews: true,
      memberships: true,
    },
  },
  organizationIds: [ORG_MAIN, ORG_BRANCH],
};

/** Unsplash demo imagery (HTTPS) for polished client walkthroughs. */
const IMG = {
  salon: "https://images.unsplash.com/photo-1560066984-138dadb4c035?w=900&q=80",
  hair: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=900&q=80",
  facial: "https://images.unsplash.com/photo-1570172619644-dfd03ed5d881?w=900&q=80",
  nails: "https://images.unsplash.com/photo-1604654894610-df63bc536371?w=900&q=80",
  bridal: "https://images.unsplash.com/photo-1519741497674-611481863552?w=900&q=80",
  productBottle:
    "https://images.unsplash.com/photo-1556228578-0d85b1a4d571?w=600&q=80",
  productMask:
    "https://images.unsplash.com/photo-1571781926291-c77df809f0f1?w=600&q=80",
  productSpf:
    "https://images.unsplash.com/photo-1556228720-195a672e8a03?w=600&q=80",
  productOil:
    "https://images.unsplash.com/photo-1608248543804-c03f7271d1c0?w=600&q=80",
  productLip:
    "https://images.unsplash.com/photo-1586495777744-4413f21062fa?w=600&q=80",
  dealWeekday:
    "https://images.unsplash.com/photo-1516975080664-ed2fc6a32937?w=900&q=80",
  dealRefer:
    "https://images.unsplash.com/photo-1522337660859-02fbefca4702?w=900&q=80",
  dealRetail:
    "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=900&q=80",
  dealBridal:
    "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?w=900&q=80",
  reel1: "https://images.unsplash.com/photo-1562322140-8baeececf3df?w=900&q=80",
  reel2: "https://images.unsplash.com/photo-1487412947147-5cebf100ffc2?w=900&q=80",
  reel3: "https://images.unsplash.com/photo-1512290923902-333c52e6d047?w=900&q=80",
  reel4: "https://images.unsplash.com/photo-1632345031435-8727f6897d53?w=900&q=80",
} as const;

export const DEMO_SALONS: SalonRow[] = [
  {
    id: ORG_MAIN,
    name: "Hair and Care — Flagship",
    slug: "hair-care-flagship",
    city: "Lahore",
    phone: "+924235551234",
    email: "hello@hairandcare.pk",
    whatsapp_phone: "+923001234567",
    tagline: "Flagship lounge · Hair & beauty",
    address: "12-C MM Alam Road, Gulberg III, Lahore",
    arrival_notes: "Please arrive 10 minutes early for consultation.",
    business_hours: [
      { day: "mon", label: "Monday", closed: false, open: "10:00", close: "20:00" },
      { day: "tue", label: "Tuesday", closed: false, open: "10:00", close: "20:00" },
      { day: "wed", label: "Wednesday", closed: false, open: "10:00", close: "20:00" },
      { day: "thu", label: "Thursday", closed: false, open: "10:00", close: "20:00" },
      { day: "fri", label: "Friday", closed: false, open: "10:00", close: "20:00" },
      { day: "sat", label: "Saturday", closed: false, open: "10:00", close: "20:00" },
      { day: "sun", label: "Sunday", closed: false, open: "11:00", close: "18:00" },
    ],
    payment_accounts: [
      {
        id: "pay-jazz",
        account_type: "JAZZCASH",
        label: "JazzCash",
        account_title: "Hair and Care Salon",
        account_number: "03001234567",
        bank_name: null,
        extra_note: "Use booking name as reference",
      },
      {
        id: "pay-bank",
        account_type: "BANK",
        label: "HBL",
        account_title: "Hair and Care Salon",
        account_number: "1234567890123",
        bank_name: "HBL",
        extra_note: null,
      },
    ],
  },
  {
    id: ORG_BRANCH,
    name: "Hair and Care — DHA",
    slug: "hair-care-dha",
    city: "Lahore",
    phone: "+924235559876",
    whatsapp_phone: "+923009876543",
    tagline: "Express cuts · Nails · Bridal",
    address: "Y-Block Commercial, DHA Phase 5, Lahore",
  },
];

export const DEMO_SERVICES: ServiceRow[] = [
  {
    id: "svc-cut-style",
    organization_id: ORG_MAIN,
    name: "Cut & Blow Dry",
    description: "Consultation, precision cut, and salon finish.",
    duration_minutes: 45,
    price: 3500,
    loyalty_points: 50,
  },
  {
    id: "svc-color",
    organization_id: ORG_MAIN,
    name: "Global Color",
    description: "Single-process color with treatment rinse.",
    duration_minutes: 90,
    price: 12000,
    loyalty_points: 150,
  },
  {
    id: "svc-facial",
    organization_id: ORG_MAIN,
    name: "Glow Facial",
    description: "Deep cleanse, extract, mask, and LED calm.",
    duration_minutes: 60,
    price: 5500,
  },
  {
    id: "svc-manicure",
    organization_id: ORG_BRANCH,
    name: "Gel Manicure",
    description: "Shape, cuticle care, gel polish (2 weeks).",
    duration_minutes: 50,
    price: 4200,
  },
  {
    id: "svc-bridal",
    organization_id: ORG_BRANCH,
    name: "Bridal Trial Makeup",
    description: "Full face trial with HD finish.",
    duration_minutes: 120,
    price: 18000,
  },
  {
    id: "svc-dha-cut",
    organization_id: ORG_BRANCH,
    name: "Express Haircut",
    description: "Quick cut for busy schedules.",
    duration_minutes: 30,
    price: 2800,
  },
];

export const DEMO_STAFF: StaffRow[] = [
  {
    id: "staff-aisha",
    organizationId: ORG_MAIN,
    fullName: "Aisha Khan",
    jobTitle: "Senior Stylist",
  },
  {
    id: "staff-bilal",
    organizationId: ORG_MAIN,
    fullName: "Bilal Ahmed",
    jobTitle: "Color Specialist",
  },
  {
    id: "staff-sara",
    organizationId: ORG_MAIN,
    fullName: "Sara Malik",
    jobTitle: "Skin Therapist",
  },
  {
    id: "staff-nimra",
    organizationId: ORG_BRANCH,
    fullName: "Nimra Ali",
    jobTitle: "Nail Artist",
  },
  {
    id: "staff-hira",
    organizationId: ORG_BRANCH,
    fullName: "Hira Raza",
    jobTitle: "Makeup Artist",
  },
];

export const DEMO_PRODUCTS: ProductRow[] = [
  {
    id: "prod-serum",
    organizationId: ORG_MAIN,
    name: "Glow Vitamin C Serum",
    title: "Glow Vitamin C Serum",
    description: "Brightening serum for dull skin. 30ml.",
    retail_price: 4500,
    price: 4500,
    imageUrl: IMG.productBottle,
    stock_quantity: 24,
    product_kind: "retail",
  },
  {
    id: "prod-shampoo",
    organizationId: ORG_MAIN,
    name: "Keratin Repair Shampoo",
    title: "Keratin Repair Shampoo",
    description: "Salon-strength repair for colored hair. 250ml.",
    retail_price: 3200,
    price: 3200,
    imageUrl: IMG.productOil,
    stock_quantity: 40,
    product_kind: "retail",
  },
  {
    id: "prod-mask",
    organizationId: ORG_BRANCH,
    name: "Silk Hair Mask",
    title: "Silk Hair Mask",
    description: "Weekly deep conditioning treatment. 200ml.",
    retail_price: 3800,
    price: 3800,
    imageUrl: IMG.productMask,
    stock_quantity: 18,
    product_kind: "retail",
  },
  {
    id: "prod-spf",
    organizationId: ORG_MAIN,
    name: "Daily SPF 50",
    title: "Daily SPF 50",
    description: "Lightweight face sunscreen. 50ml.",
    retail_price: 2900,
    price: 2900,
    imageUrl: IMG.productSpf,
    stock_quantity: 55,
    product_kind: "retail",
  },
  {
    id: "prod-oil",
    organizationId: ORG_MAIN,
    name: "Argan Shine Oil",
    title: "Argan Shine Oil",
    description: "Frizz control finishing oil. 50ml.",
    retail_price: 2600,
    price: 2600,
    imageUrl: IMG.productOil,
    stock_quantity: 32,
    product_kind: "retail",
  },
  {
    id: "prod-lip",
    organizationId: ORG_BRANCH,
    name: "Rose Tint Balm",
    title: "Rose Tint Balm",
    description: "Hydrating tinted lip balm.",
    retail_price: 1800,
    price: 1800,
    imageUrl: IMG.productLip,
    stock_quantity: 60,
    product_kind: "retail",
  },
];

export const DEMO_DEALS: DealRow[] = [
  {
    id: "deal-weekday",
    title: "Weekday Glow — 20% off facials",
    description: "Monday–Thursday only. Book via the app.",
    discountPercent: 20,
    discountAmount: null,
    imageUrl: IMG.dealWeekday,
    startsAt: daysAgo(7),
    endsAt: daysFromNow(30),
  },
  {
    id: "deal-refer",
    title: "Bring a friend — 500 bonus points",
    description: "Both of you earn 500 loyalty points after their first visit.",
    discountPercent: null,
    discountAmount: null,
    imageUrl: IMG.dealRefer,
    startsAt: daysAgo(14),
    endsAt: daysFromNow(60),
  },
  {
    id: "deal-retail",
    title: "Retail duo: shampoo + mask",
    description: "Save Rs 800 when you buy both in-store or from Shop.",
    discountPercent: null,
    discountAmount: 800,
    imageUrl: IMG.dealRetail,
    startsAt: daysAgo(3),
    endsAt: daysFromNow(21),
  },
  {
    id: "deal-bridal",
    title: "Bridal package preview",
    description: "Trial makeup + gel manicure combo — ask front desk for quote.",
    discountPercent: 15,
    discountAmount: null,
    imageUrl: IMG.dealBridal,
    startsAt: daysAgo(1),
    endsAt: daysFromNow(45),
  },
];

export const DEMO_REELS: ReelRow[] = [
  {
    id: "reel-1",
    title: "Balayage reveal",
    caption: "Soft lived-in color by Bilal — book Global Color.",
    videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    posterUrl: IMG.reel1,
    productId: null,
    serviceId: "svc-color",
    sortOrder: 1,
  },
  {
    id: "reel-2",
    title: "Bridal soft glam",
    caption: "Trial look by Hira — DHA Phase 5.",
    videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    posterUrl: IMG.reel2,
    productId: null,
    serviceId: "svc-bridal",
    sortOrder: 2,
  },
  {
    id: "reel-3",
    title: "Glass skin facial",
    caption: "Sara’s Glow Facial routine.",
    videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    posterUrl: IMG.reel3,
    productId: "prod-serum",
    serviceId: "svc-facial",
    sortOrder: 3,
  },
  {
    id: "reel-4",
    title: "Gel manicure ASMR",
    caption: "Nimra’s gel set at DHA — book Gel Manicure.",
    videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    posterUrl: IMG.reel4,
    productId: null,
    serviceId: "svc-manicure",
    sortOrder: 4,
  },
];

export const DEMO_POINT_TYPES: PointTypeRow[] = [
  {
    id: "pt-visit",
    code: "VISIT",
    name: "Visit points",
    description: "Earned on completed appointments",
    color: "#0F766E",
    earnHint: "Complete a booking to earn visit points",
    defaultPoints: 10,
  },
  {
    id: "pt-shop",
    code: "SHOP",
    name: "Retail points",
    description: "Earned on product purchases",
    color: "#F59E0B",
    earnHint: "Buy retail products to earn shop points",
  },
  {
    id: "pt-bonus",
    code: "BONUS",
    name: "Bonus",
    description: "Welcome & campaign bonuses",
    color: "#8B5CF6",
    earnHint: "Special campaigns and welcome gifts",
  },
];

export const DEMO_LOYALTY_RULES = {
  pointsPerCompletedBooking: 100,
  pointsPerProductPurchase: 50,
  pointsPerCurrency: 1,
  welcomeBonus: 200,
  minRedeemPoints: 500,
  redeemPointsPerCurrency: 10,
  note: "Demo loyalty program — points update when you go live with the real API.",
};

export const DEMO_POINTS_HISTORY: PointsHistoryRow[] = [
  {
    id: "ph-1",
    deltaPoints: 200,
    balanceAfter: 200,
    reason: "Welcome bonus",
    pointTypeId: "pt-bonus",
    pointTypeName: "Bonus",
    createdAt: daysAgo(45),
  },
  {
    id: "ph-2",
    deltaPoints: 100,
    balanceAfter: 300,
    reason: "Completed: Cut & Blow Dry",
    pointTypeId: "pt-visit",
    pointTypeName: "Visit points",
    createdAt: daysAgo(28),
  },
  {
    id: "ph-3",
    deltaPoints: 50,
    balanceAfter: 350,
    reason: "Retail: Keratin Repair Shampoo",
    pointTypeId: "pt-shop",
    pointTypeName: "Retail points",
    createdAt: daysAgo(20),
  },
  {
    id: "ph-4",
    deltaPoints: 100,
    balanceAfter: 450,
    reason: "Completed: Glow Facial",
    pointTypeId: "pt-visit",
    pointTypeName: "Visit points",
    createdAt: daysAgo(12),
  },
  {
    id: "ph-5",
    deltaPoints: 500,
    balanceAfter: 950,
    reason: "Referral bonus — friend joined",
    pointTypeId: "pt-bonus",
    pointTypeName: "Bonus",
    createdAt: daysAgo(5),
  },
  {
    id: "ph-6",
    deltaPoints: -200,
    balanceAfter: 750,
    reason: "Redeemed at desk — manicure discount",
    pointTypeId: "pt-visit",
    pointTypeName: "Visit points",
    createdAt: daysAgo(2),
  },
];

export const DEMO_LOYALTY_BALANCE = 750;

export const DEMO_LEADERBOARD = {
  title: "This month’s Glow Leaders",
  metric: "points",
  windowDays: 30,
  note: "Demo ranks — live scores sync from salon visits after go-live.",
  rows: [
    { rank: 1, displayName: "Fatima R.", score: 2400 },
    { rank: 2, displayName: "You (demo)", score: 750 },
    { rank: 3, displayName: "Zainab K.", score: 680 },
    { rank: 4, displayName: "Omar S.", score: 520 },
    { rank: 5, displayName: "Ayesha M.", score: 410 },
  ],
  tiers: [
    {
      rank: 1,
      title: "Gold Crown",
      description: "Top earner — free facial",
      rewardKind: "service" as const,
      rewardImageUrl: IMG.dealWeekday,
      serviceId: "svc-facial",
      appProductId: null,
      customRewardLabel: "",
    },
    {
      rank: 2,
      title: "Silver Glow",
      description: "2nd place — retail gift",
      rewardKind: "product" as const,
      rewardImageUrl: IMG.productBottle,
      serviceId: null,
      appProductId: "prod-serum",
      customRewardLabel: "",
    },
    {
      rank: 3,
      title: "Bronze Spark",
      description: "3rd place — 300 bonus points",
      rewardKind: "custom" as const,
      rewardImageUrl: IMG.dealRefer,
      serviceId: null,
      appProductId: null,
      customRewardLabel: "300 bonus points",
    },
  ] satisfies LeaderboardTierRow[],
};

export const DEMO_NOTIFICATIONS: DemoNotification[] = [
  {
    id: "n-welcome",
    title: "Welcome to Hair and Care Salon",
    body: "You earned 200 welcome points. Book your first visit to keep earning.",
    kind: "welcome",
    createdAt: daysAgo(45),
    source: "system",
  },
  {
    id: "n-deal",
    title: "Weekday facial sale",
    body: "20% off Glow Facials Mon–Thu this month. Tap Shop / Deals to explore.",
    kind: "promo",
    createdAt: daysAgo(4),
    source: "salon",
  },
  {
    id: "n-booking",
    title: "Reminder: facial tomorrow",
    body: "Your Glow Facial with Sara is tomorrow at 11:00 AM (MM Alam).",
    kind: "booking",
    createdAt: daysAgo(1),
    source: "system",
  },
  {
    id: "n-howto",
    title: "How to redeem points",
    body: "Open Rewards → show your loyalty QR at the front desk. Min 500 points.",
    kind: "howto",
    createdAt: daysAgo(10),
    source: "system",
  },
  {
    id: "n-membership",
    title: "Glow Club membership",
    body: "Demo: Glow Club members get 1.5× points and priority booking. Ask the desk to enroll.",
    kind: "membership",
    createdAt: daysAgo(8),
    source: "salon",
  },
  {
    id: "n-review",
    title: "How was your facial?",
    body: "Demo review prompt — after go-live, happy clients leave ratings from the app.",
    kind: "review",
    createdAt: daysAgo(11),
    source: "system",
  },
];

/** Mutable demo bookings so “Book” in the app feels real during a pitch. */
let demoBookings: BookingRow[] = [
  {
    id: "bk-past-1",
    organization_id: ORG_MAIN,
    scheduled_at: daysAgo(12),
    duration_minutes: 60,
    status: "completed",
    source: "customer_app",
    booking_number: "GLW-1042",
    notes: "Glow Facial",
  },
  {
    id: "bk-upcoming-1",
    organization_id: ORG_MAIN,
    scheduled_at: daysFromNow(1, 11),
    duration_minutes: 60,
    status: "confirmed",
    source: "customer_app",
    booking_number: "GLW-1108",
    notes: "Glow Facial with Sara",
  },
  {
    id: "bk-upcoming-2",
    organization_id: ORG_BRANCH,
    scheduled_at: daysFromNow(5, 15),
    duration_minutes: 50,
    status: "confirmed",
    source: "customer_app",
    booking_number: "GLW-1115",
    notes: "Gel Manicure",
  },
];

export function getDemoBookings(): BookingRow[] {
  return [...demoBookings].sort(
    (a, b) =>
      new Date(b.scheduled_at).getTime() - new Date(a.scheduled_at).getTime()
  );
}

export function addDemoBooking(input: {
  organizationId: string;
  scheduledAt: string;
  staffId: string;
  serviceIds: string[];
  notes?: string;
}): { appointmentId: string; bookingNumber: string } {
  const service = DEMO_SERVICES.find((s) => input.serviceIds.includes(s.id));
  const staff = DEMO_STAFF.find((s) => s.id === input.staffId);
  const id = `bk-demo-${Date.now()}`;
  const bookingNumber = `GLW-${Math.floor(1000 + Math.random() * 9000)}`;
  demoBookings = [
    {
      id,
      organization_id: input.organizationId,
      scheduled_at: input.scheduledAt,
      duration_minutes: service?.duration_minutes ?? 45,
      status: "confirmed",
      source: "customer_app",
      booking_number: bookingNumber,
      notes:
        input.notes?.trim() ||
        [service?.name, staff ? `with ${staff.fullName}` : null]
          .filter(Boolean)
          .join(" "),
    },
    ...demoBookings,
  ];
  return { appointmentId: id, bookingNumber };
}

let demoBalance = DEMO_LOYALTY_BALANCE;

export function getDemoLoyaltyBalance() {
  return demoBalance;
}

export function redeemDemoPoints(points: number): {
  ok: boolean;
  balance: number;
  redeemed: number;
} {
  const redeem = Math.max(0, Math.floor(points));
  if (redeem < DEMO_LOYALTY_RULES.minRedeemPoints) {
    return { ok: false, balance: demoBalance, redeemed: 0 };
  }
  if (redeem > demoBalance) {
    return { ok: false, balance: demoBalance, redeemed: 0 };
  }
  demoBalance -= redeem;
  return { ok: true, balance: demoBalance, redeemed: redeem };
}

export function getDemoStaff(organizationId?: string): StaffRow[] {
  if (!organizationId) return DEMO_STAFF;
  return DEMO_STAFF.filter((s) => s.organizationId === organizationId);
}
