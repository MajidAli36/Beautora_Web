"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { PaginatedList } from "@/components/ui/table-pagination";
import { CustomerAppMediaField } from "@/components/features/customer-app/customer-app-media-field";
import {
  salonAddReel,
  salonCreateAppDeal,
  salonCreateAppProduct,
  salonCreatePointType,
  salonDeleteAppDeal,
  salonDeleteAppProduct,
  salonDeletePointType,
  salonDeleteReel,
  salonDeleteReelComment,
  salonGetReel,
  salonGrantTestPoints,
  salonSetReelCommentStatus,
  salonPublishCustomerApp,
  salonSaveCustomerAppDraft,
  salonSaveLeaderboardRules,
  salonSaveLeaderboardTier,
  salonCreateNotification,
  salonDeleteNotification,
  salonSaveLoyaltyRules,
  salonSaveServiceLoyaltyPoints,
  salonToggleAppDeal,
  salonToggleAppProduct,
  salonToggleNotification,
  salonToggleReel,
  salonDeleteReview,
  salonSetReviewStatus,
  salonUpdateAppDeal,
  salonUpdateAppProduct,
  salonUpdatePointType,
  salonUpdateReel,
  salonUpsertAppCustomer,
} from "@/lib/actions/customer-apps-salon";
import type { CustomerAppNotification } from "@/lib/customer-apps/notifications";
import type { AppReview } from "@/lib/customer-apps/review-types";
import { targetTypeLabel } from "@/lib/customer-apps/review-types";
import type {
  AppBookingRow,
  AppCustomer,
  AppDeal,
  AppProduct,
  LeaderboardTier,
  PointType,
} from "@/lib/customer-apps/domain";
import type {
  CustomerAppReel,
  LeaderboardRules,
  LoyaltyRules,
} from "@/lib/customer-apps/engagement";
import {
  buildLoyaltyRulesPreview,
  redeemPairFromRate,
  redeemRateFromPair,
} from "@/lib/customer-apps/loyalty-math";
import type { CustomerAppRow, CustomerAppSettings } from "@/lib/customer-apps/types";
import { useCurrencySymbol } from "@/lib/currency/labels";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type Tab =
  | "branding"
  | "customers"
  | "bookings"
  | "products"
  | "deals"
  | "reviews"
  | "points"
  | "notifications"
  | "leaderboard"
  | "reels";

const TABS: { id: Tab; label: string }[] = [
  { id: "branding", label: "Branding" },
  { id: "customers", label: "App customers" },
  { id: "bookings", label: "App bookings" },
  { id: "products", label: "App products" },
  { id: "deals", label: "Deals" },
  { id: "reviews", label: "Reviews" },
  { id: "points", label: "Points & rules" },
  { id: "notifications", label: "Notifications" },
  { id: "leaderboard", label: "Leaderboard" },
  { id: "reels", label: "Reels" },
];

/** One-tap loyalty setups for salon owners. */
const LOYALTY_PRESETS: {
  id: string;
  label: string;
  blurb: string;
  patch: Partial<LoyaltyRules>;
}[] = [
  {
    id: "parity",
    label: "1:1 value",
    blurb: "100 pts = 100 off (Rs-style)",
    patch: {
      enabled: true,
      points_per_currency: 1,
      points_per_completed_booking: 10,
      points_per_product_purchase: 5,
      welcome_bonus_points: 100,
      min_redeem_points: 100,
      redeem_points_per_currency: 1,
      rules_note: "100 points = 100 off your bill. Earn 1 point per currency spent.",
    },
  },
  {
    id: "starter",
    label: "Starter",
    blurb: "100 pts = 1 off",
    patch: {
      enabled: true,
      points_per_currency: 1,
      points_per_completed_booking: 10,
      points_per_product_purchase: 5,
      welcome_bonus_points: 50,
      min_redeem_points: 100,
      redeem_points_per_currency: 100,
      rules_note: "Earn points on visits and purchases. Redeem at the salon desk.",
    },
  },
  {
    id: "popular",
    label: "Popular",
    blurb: "Balanced · 100 pts = 1 off",
    patch: {
      enabled: true,
      points_per_currency: 1,
      points_per_completed_booking: 25,
      points_per_product_purchase: 15,
      welcome_bonus_points: 100,
      min_redeem_points: 100,
      redeem_points_per_currency: 100,
      rules_note: "Earn on every visit and product. Welcome bonus when you join.",
    },
  },
  {
    id: "generous",
    label: "Generous",
    blurb: "Faster · 50 pts = 1 off",
    patch: {
      enabled: true,
      points_per_currency: 2,
      points_per_completed_booking: 50,
      points_per_product_purchase: 25,
      welcome_bonus_points: 200,
      min_redeem_points: 50,
      redeem_points_per_currency: 50,
      rules_note: "Double points on spending. Redeem sooner with lower minimums.",
    },
  },
];

const POINT_TYPE_PRESETS: {
  code: string;
  name: string;
  earnHint: string;
  color: string;
  defaultPoints: number;
}[] = [
  {
    code: "visit",
    name: "Visit points",
    earnHint: "Earn on completed bookings and product purchases",
    color: "#0F766E",
    defaultPoints: 10,
  },
  {
    code: "referral",
    name: "Referral",
    earnHint: "Invite a friend who books with us",
    color: "#2563EB",
    defaultPoints: 100,
  },
  {
    code: "birthday",
    name: "Birthday",
    earnHint: "Bonus during your birthday month",
    color: "#DB2777",
    defaultPoints: 50,
  },
  {
    code: "review",
    name: "Review bonus",
    earnHint: "Leave a review after your visit",
    color: "#D97706",
    defaultPoints: 25,
  },
  {
    code: "vip",
    name: "VIP bonus",
    earnHint: "Extra points for loyalty members",
    color: "#7C3AED",
    defaultPoints: 100,
  },
];

const EMPTY_POINT_FORM = {
  code: "",
  name: "",
  earnHint: "",
  color: "#0F766E",
  defaultPoints: "50",
};

const EMPTY_PROD_FORM = {
  title: "",
  description: "",
  price: "0",
  imagePath: "",
  imagePreview: "",
};

const EMPTY_DEAL_FORM = {
  title: "",
  description: "",
  discountPercent: "10",
  imagePath: "",
  imagePreview: "",
};

const GRANT_QUICK_AMOUNTS = [10, 50, 100, 250, 500];

function slugifyPointCode(name: string): string {
  return (
    name
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 24) || "points"
  );
}

export function SalonCustomerAppDashboard(props: {
  app: CustomerAppRow | null;
  initialDraft: CustomerAppSettings | null;
  checklist: { key: string; label: string; ok: boolean }[];
  loyalty: LoyaltyRules | null;
  leaderboard: LeaderboardRules | null;
  reels: CustomerAppReel[];
  appCustomers: AppCustomer[];
  appBookings: AppBookingRow[];
  appProducts: (AppProduct & {
    image_preview?: string;
    avg_rating?: number;
    rating_count?: number;
  })[];
  appDeals: (AppDeal & {
    image_preview?: string;
    avg_rating?: number;
    rating_count?: number;
  })[];
  pointTypes: PointType[];
  leaderboardTiers: (LeaderboardTier & { reward_image_preview?: string })[];
  pointsHistory: {
    id: string;
    delta_points: number;
    balance_after: number;
    reason: string;
    point_type_id: string | null;
    customer_phone: string;
    created_at: string;
  }[];
  notifications: CustomerAppNotification[];
  reviews: AppReview[];
  reelComments: {
    id: string;
    reel_id: string;
    author_name: string;
    body: string;
    status: "published" | "hidden";
    created_at: string;
  }[];
  services: { id: string; name: string; loyalty_points: number | null }[];
}) {
  const {
    app,
    initialDraft,
    checklist,
    loyalty: initialLoyalty,
    leaderboard: initialLeaderboard,
    reels,
    appCustomers,
    appBookings,
    appProducts,
    appDeals,
    pointTypes,
    leaderboardTiers,
    pointsHistory,
    notifications,
    reviews,
    reelComments,
    services: initialServices,
  } = props;
  const [services, setServices] = useState(initialServices);
  useEffect(() => {
    setServices(initialServices);
  }, [initialServices]);

  const router = useRouter();
  const currencySymbol = useCurrencySymbol();
  const [pending, start] = useTransition();
  const [busyLabel, setBusyLabel] = useState("Saving…");
  const [mediaBusy, setMediaBusy] = useState(false);
  const busy = pending || mediaBusy;
  const [tab, setTab] = useState<Tab>("branding");
  const [draft, setDraft] = useState(initialDraft);
  const [loyalty, setLoyalty] = useState(initialLoyalty);
  const [leaderboard, setLeaderboard] = useState(initialLeaderboard);
  /** Friendly redeem editor: "X points = Y {currency} off" (local until Save). */
  const initialRedeemPair = redeemPairFromRate(
    initialLoyalty?.redeem_points_per_currency ?? 100
  );
  const [redeemPointsInput, setRedeemPointsInput] = useState(
    String(initialRedeemPair.points)
  );
  const [redeemOffInput, setRedeemOffInput] = useState(
    String(initialRedeemPair.currencyOff)
  );

  function applyRedeemPair(points: number, currencyOff: number) {
    if (!loyalty) return;
    setRedeemPointsInput(String(points));
    setRedeemOffInput(String(currencyOff));
    setLoyalty({
      ...loyalty,
      redeem_points_per_currency: redeemRateFromPair(points, currencyOff),
    });
  }

  const [custForm, setCustForm] = useState({ firstName: "", lastName: "", phone: "", email: "" });
  const [prodForm, setProdForm] = useState(EMPTY_PROD_FORM);
  const [dealForm, setDealForm] = useState(EMPTY_DEAL_FORM);
  const prodFormLatest = useRef(prodForm);
  const dealFormLatest = useRef(dealForm);
  prodFormLatest.current = prodForm;
  dealFormLatest.current = dealForm;
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editingDealId, setEditingDealId] = useState<string | null>(null);
  const productFormRef = useRef<HTMLDivElement>(null);
  const dealFormRef = useRef<HTMLDivElement>(null);

  function beginEditProduct(p: AppProduct & { image_preview?: string }) {
    setEditingProductId(p.id);
    setProdForm({
      title: p.title,
      description: p.description || "",
      price: String(p.price ?? 0),
      imagePath: p.image_url || "",
      imagePreview: p.image_preview || p.image_url || "",
    });
    requestAnimationFrame(() => {
      productFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  function beginEditDeal(d: AppDeal & { image_preview?: string }) {
    setEditingDealId(d.id);
    setDealForm({
      title: d.title,
      description: d.description || "",
      discountPercent:
        d.discount_percent != null ? String(d.discount_percent) : "",
      imagePath: d.image_url || "",
      imagePreview: d.image_preview || d.image_url || "",
    });
    requestAnimationFrame(() => {
      dealFormRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }
  const [pointForm, setPointForm] = useState(EMPTY_POINT_FORM);
  /** When set, the form edits this category instead of creating a new one. */
  const [editingPointTypeId, setEditingPointTypeId] = useState<string | null>(
    null
  );
  const [grantForm, setGrantForm] = useState({ phone: "", points: "50", pointTypeId: "" });
  const [reelForm, setReelForm] = useState({
    title: "",
    caption: "",
    videoPath: "",
    videoPreview: "",
    posterPath: "",
    posterPreview: "",
  });
  const [editingReelId, setEditingReelId] = useState<string | null>(null);
  const [editReelForm, setEditReelForm] = useState({
    title: "",
    caption: "",
    isPublished: true,
    videoPath: "",
    videoPreview: "",
    posterPath: "",
    posterPreview: "",
  });

  function resetReelForm() {
    setReelForm({
      title: "",
      caption: "",
      videoPath: "",
      videoPreview: "",
      posterPath: "",
      posterPreview: "",
    });
  }

  function closeReelEditor() {
    setEditingReelId(null);
    setEditReelForm({
      title: "",
      caption: "",
      isPublished: true,
      videoPath: "",
      videoPreview: "",
      posterPath: "",
      posterPreview: "",
    });
  }

  function openReelEditor(reelId: string) {
    start(async () => {
      const res = await salonGetReel(reelId);
      if (res.error || !res.reel) {
        toast.error(res.error || "Could not open reel");
        return;
      }
      const r = res.reel;
      setEditingReelId(r.id);
      setEditReelForm({
        title: r.title,
        caption: r.caption,
        isPublished: r.isPublished,
        videoPath: r.videoPath,
        videoPreview: r.videoUrl || "",
        posterPath: r.posterPath,
        posterPreview: r.posterUrl || "",
      });
    });
  }
  const [notifForm, setNotifForm] = useState({
    title: "",
    body: "",
    kind: "announcement" as CustomerAppNotification["kind"],
  });
  type TierEdit = LeaderboardTier & { reward_image_preview: string };
  const [tierEdits, setTierEdits] = useState<Record<number, TierEdit>>(
    Object.fromEntries(
      leaderboardTiers.map((t) => [
        t.rank,
        {
          ...t,
          reward_image_preview: t.reward_image_preview || "",
        },
      ])
    )
  );

  function emptyTier(rank: number): TierEdit {
    return {
      id: "",
      customer_app_id: app?.id || "",
      rank,
      title: `${rank === 1 ? "1st" : rank === 2 ? "2nd" : "3rd"} place`,
      description: "",
      reward_kind: "custom",
      reward_image_url: null,
      reward_image_preview: "",
      service_id: null,
      app_product_id: null,
      custom_reward_label:
        rank === 1 ? "Champion reward" : rank === 2 ? "Silver reward" : "Bronze reward",
    };
  }

  function patchTier(rank: number, patch: Partial<TierEdit>) {
    setTierEdits((prev) => {
      const base =
        prev[rank] ||
        leaderboardTiers.find((t) => t.rank === rank) ||
        emptyTier(rank);
      return {
        ...prev,
        [rank]: {
          ...base,
          reward_image_preview:
            "reward_image_preview" in base
              ? (base as TierEdit).reward_image_preview || ""
              : "",
          ...patch,
        },
      };
    });
  }

  if (!app || !draft) {
    return (
      <div className="rounded-lg border border-dashed px-4 py-10 text-center space-y-2">
        <h2 className="text-lg font-semibold">Customer app not enabled yet</h2>
        <p className="text-sm text-muted-foreground max-w-lg mx-auto">
          Ask Beautora Super Admin to enable your customer app under Platform → Customer apps.
        </p>
      </div>
    );
  }

  function run(
    fn: () => Promise<{ error?: string }>,
    ok: string,
    label = "Saving…"
  ) {
    if (mediaBusy) {
      toast.error("Wait for the image upload to finish.");
      return;
    }
    setBusyLabel(label);
    start(async () => {
      try {
        const res = await fn();
        if (res.error) toast.error(res.error);
        else {
          toast.success(ok);
          router.refresh();
        }
      } finally {
        setBusyLabel("Saving…");
      }
    });
  }

  function BusyIcon({ show = pending }: { show?: boolean }) {
    if (!show) return null;
    return <Loader2 className="size-3.5 animate-spin" aria-hidden />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          Status:{" "}
          <strong className="capitalize text-foreground">
            {app.status.replace(/_/g, " ")}
          </strong>{" "}
          · Slug <code>{app.slug}</code>
          <span className="block mt-1 text-xs">
            App customers, products, deals &amp; points are separate from salon CRM and marketplace.
            Bookings still use the shared appointments engine (tagged CUSTOMER_APP).
          </span>
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(
                () => salonPublishCustomerApp(),
                "Published to customers",
                "Publishing…"
              )
            }
          >
            <BusyIcon />
            Publish live
          </Button>
          <Button
            variant="ghost"
            render={
              <a href={`/a/${app.slug}`} target="_blank" rel="noreferrer" />
            }
          >
            Web preview
          </Button>
        </div>
      </div>

      {busy ? (
        <div
          className="sticky top-0 z-20 flex items-center gap-2 rounded-lg border border-primary/20 bg-background/95 px-3 py-2 text-sm shadow-sm backdrop-blur"
          role="status"
          aria-live="polite"
        >
          <Loader2 className="size-4 shrink-0 animate-spin text-primary" />
          <span>
            {mediaBusy
              ? "Uploading media… wait before saving."
              : busyLabel}
          </span>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-1 border-b pb-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-md px-3 py-1.5 text-sm",
              tab === t.id
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-muted"
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "branding" && (
        <section className="space-y-4 rounded-lg border p-4">
          <ul className="grid gap-1 sm:grid-cols-2 text-sm">
            {checklist.map((c) => (
              <li key={c.key}>
                <span className={c.ok ? "text-emerald-600" : "text-amber-600"}>
                  {c.ok ? "✓" : "○"}
                </span>{" "}
                {c.label}
              </li>
            ))}
          </ul>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="App name">
              <Input
                value={draft.branding.appName}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    branding: { ...draft.branding, appName: e.target.value },
                  })
                }
              />
            </Field>
            <Field label="Salon display name">
              <Input
                value={draft.branding.salonDisplayName}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    branding: { ...draft.branding, salonDisplayName: e.target.value },
                  })
                }
              />
            </Field>
            <Field label="WhatsApp">
              <Input
                value={draft.branding.whatsappNumber}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    branding: { ...draft.branding, whatsappNumber: e.target.value },
                  })
                }
              />
            </Field>
            <Field label="Support phone">
              <Input
                value={draft.branding.supportPhone}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    branding: { ...draft.branding, supportPhone: e.target.value },
                  })
                }
              />
            </Field>
          </div>
          <Field label="Short description">
            <Textarea
              value={draft.branding.shortDescription}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  branding: { ...draft.branding, shortDescription: e.target.value },
                })
              }
            />
          </Field>
          <Button
            disabled={busy}
            onClick={() =>
              run(
                () => salonSaveCustomerAppDraft(draft),
                "Branding draft saved",
                "Saving branding…"
              )
            }
          >
            <BusyIcon />
            Save branding
          </Button>
        </section>
      )}

      {tab === "customers" && (
        <section className="space-y-4 rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            App members register in the mobile app. They stay here as App customers, and also
            appear in POS with type badges (App / Linked). SaaS Customers directory shows
            in-house CRM profiles; Linked means the same person is connected both ways.
          </p>
          <div className="grid gap-2 sm:grid-cols-4">
            <Input
              placeholder="First name"
              value={custForm.firstName}
              onChange={(e) => setCustForm({ ...custForm, firstName: e.target.value })}
            />
            <Input
              placeholder="Last name"
              value={custForm.lastName}
              onChange={(e) => setCustForm({ ...custForm, lastName: e.target.value })}
            />
            <Input
              placeholder="Phone *"
              value={custForm.phone}
              onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })}
            />
            <Input
              placeholder="Email"
              value={custForm.email}
              onChange={(e) => setCustForm({ ...custForm, email: e.target.value })}
            />
          </div>
          <Button
            disabled={busy || !custForm.phone.trim()}
            onClick={() =>
              run(async () => {
                const res = await salonUpsertAppCustomer(custForm);
                if (!res.error) {
                  setCustForm({ firstName: "", lastName: "", phone: "", email: "" });
                }
                return res;
              }, "App customer saved")
            }
          >
            Add / update app customer
          </Button>
          <PaginatedList
            items={appCustomers}
            pageSize={10}
            empty={
              <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
                No app customers yet.
              </p>
            }
            search={{
              placeholder: "Search name or phone…",
              label: "Search app customers",
              getText: (c) =>
                `${c.first_name ?? ""} ${c.last_name ?? ""} ${c.phone} ${
                  c.salon_customer_id ? "linked" : "app only"
                }`,
              emptyFiltered: (
                <p className="text-sm text-muted-foreground">No customers match.</p>
              ),
            }}
          >
            {(slice) => (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="px-3 py-2">Name</th>
                      <th className="px-3 py-2">Phone</th>
                      <th className="px-3 py-2">Linked salon CRM</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((c) => (
                      <tr key={c.id} className="border-t">
                        <td className="px-3 py-2">
                          {c.first_name} {c.last_name}
                        </td>
                        <td className="px-3 py-2">{c.phone}</td>
                        <td className="px-3 py-2 text-xs text-muted-foreground">
                          {c.salon_customer_id ? (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                              Linked · POS ready
                            </span>
                          ) : (
                            <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold text-sky-800">
                              App only
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PaginatedList>
        </section>
      )}

      {tab === "bookings" && (
        <section className="space-y-3 rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            Only bookings that came through this customer app (source CUSTOMER_APP). Same
            records also appear in salon Appointments.
          </p>
          <PaginatedList
            items={appBookings}
            pageSize={10}
            empty={
              <p className="rounded-md border border-dashed px-3 py-4 text-center text-sm text-muted-foreground">
                No app bookings yet.
              </p>
            }
            search={{
              placeholder: "Search booking # or status…",
              label: "Search app bookings",
              getText: (b) =>
                `${b.booking_number ?? ""} ${b.status} ${b.source} ${b.scheduled_at}`,
              emptyFiltered: (
                <p className="text-sm text-muted-foreground">No bookings match.</p>
              ),
            }}
          >
            {(slice) => (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="px-3 py-2">When</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2">Booking #</th>
                      <th className="px-3 py-2">Source</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((b) => (
                      <tr key={b.id} className="border-t">
                        <td className="px-3 py-2">
                          {new Date(b.scheduled_at).toLocaleString()}
                        </td>
                        <td className="px-3 py-2">{b.status}</td>
                        <td className="px-3 py-2">{b.booking_number || "—"}</td>
                        <td className="px-3 py-2">{b.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PaginatedList>
        </section>
      )}

      {tab === "products" && (
        <section className="space-y-6">
          <div
            ref={productFormRef}
            className={cn(
              "space-y-4 rounded-lg border p-4",
              editingProductId && "border-primary/40 bg-primary/[0.02]"
            )}
          >
            <div>
              <h3 className="font-semibold">
                {editingProductId ? "Edit app product" : "Add app product"}
              </h3>
              <p className="text-sm text-muted-foreground">
                App catalog is separate from Marketplace and POS inventory. Upload a product
                image with the control below.
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-[180px_1fr]">
              <CustomerAppMediaField
                kind="product"
                label="Product image"
                valuePath={prodForm.imagePath}
                previewUrl={prodForm.imagePreview}
                // Use pending only — never disable mid-upload via mediaBusy (that remounts/disables the control).
                disabled={pending}
                onBusyChange={setMediaBusy}
                onChange={({ path, previewUrl }) =>
                  setProdForm((f) => ({
                    ...f,
                    imagePath: path,
                    imagePreview: previewUrl,
                  }))
                }
              />
              <div className="grid gap-2 sm:grid-cols-2 content-start">
                <Field label="Title *">
                  <Input
                    placeholder="e.g. Argan hair oil"
                    value={prodForm.title}
                    onChange={(e) =>
                      setProdForm((f) => ({ ...f, title: e.target.value }))
                    }
                  />
                </Field>
                <Field label="Price">
                  <Input
                    type="number"
                    value={prodForm.price}
                    onChange={(e) =>
                      setProdForm((f) => ({ ...f, price: e.target.value }))
                    }
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Description">
                    <Input
                      placeholder="Short description"
                      value={prodForm.description}
                      onChange={(e) =>
                        setProdForm((f) => ({
                          ...f,
                          description: e.target.value,
                        }))
                      }
                    />
                  </Field>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={busy || !prodForm.title.trim()}
                onClick={() =>
                  run(
                    async () => {
                      const latest = prodFormLatest.current;
                      const imageUrl = latest.imagePath.trim() || null;
                      if (editingProductId) {
                        const res = await salonUpdateAppProduct(
                          editingProductId,
                          {
                            title: latest.title,
                            description: latest.description,
                            price: Number(latest.price) || 0,
                            imageUrl,
                          }
                        );
                        if (!res.error) {
                          setEditingProductId(null);
                          setProdForm(EMPTY_PROD_FORM);
                        }
                        return res;
                      }
                      const res = await salonCreateAppProduct({
                        title: latest.title,
                        description: latest.description,
                        price: Number(latest.price) || 0,
                        imageUrl: imageUrl || undefined,
                      });
                      if (!res.error) setProdForm(EMPTY_PROD_FORM);
                      return res;
                    },
                    editingProductId ? "Product updated" : "App product added",
                    "Saving product…"
                  )
                }
              >
                <BusyIcon />
                {editingProductId ? "Save product changes" : "Add app product"}
              </Button>
              {editingProductId ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setEditingProductId(null);
                    setProdForm(EMPTY_PROD_FORM);
                  }}
                >
                  Cancel edit
                </Button>
              ) : null}
            </div>
          </div>

          <div className="rounded-lg border p-3 space-y-2">
            <div>
              <h3 className="font-semibold">Product listing</h3>
              <p className="text-xs text-muted-foreground">
                {appProducts.length} product{appProducts.length === 1 ? "" : "s"} in the app
                catalog · tap Edit to change title, price, or image
              </p>
            </div>
            <PaginatedList
              items={appProducts}
              pageSize={8}
              empty={
                <p className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                  No app products yet. Add one above.
                </p>
              }
              search={{
                placeholder: "Search products…",
                label: "Search app products",
                getText: (p) =>
                  `${p.title} ${p.description ?? ""} ${p.price} ${
                    p.is_active ? "visible" : "hidden"
                  }`,
                emptyFiltered: (
                  <p className="text-sm text-muted-foreground">No products match.</p>
                ),
              }}
            >
              {(slice) => (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-left">
                      <tr>
                        <th className="px-3 py-2 font-medium">Image</th>
                        <th className="px-3 py-2 font-medium">Product</th>
                        <th className="px-3 py-2 font-medium">Price</th>
                        <th className="px-3 py-2 font-medium">Rating</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {slice.map((p) => (
                        <tr
                          key={p.id}
                          className={cn(
                            "border-t",
                            editingProductId === p.id && "bg-primary/[0.03]"
                          )}
                        >
                          <td className="px-3 py-2">
                            {p.image_preview || p.image_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={p.image_preview || p.image_url || ""}
                                alt=""
                                className="size-12 rounded-md object-cover border"
                              />
                            ) : (
                              <div className="size-12 rounded-md border bg-muted/40" />
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium">{p.title}</div>
                            {p.description ? (
                              <div className="text-xs text-muted-foreground line-clamp-2">
                                {p.description}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 tabular-nums">{p.price}</td>
                          <td className="px-3 py-2 text-xs tabular-nums">
                            {(p.rating_count ?? 0) > 0
                              ? `${p.avg_rating?.toFixed(1)}★ (${p.rating_count})`
                              : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                              {p.is_active ? "Visible" : "Hidden"}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => beginEditProduct(p)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  run(
                                    () => salonToggleAppProduct(p.id, !p.is_active),
                                    p.is_active ? "Hidden" : "Shown"
                                  )
                                }
                              >
                                {p.is_active ? "Hide" : "Show"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() =>
                                  run(async () => {
                                    const res = await salonDeleteAppProduct(p.id);
                                    if (
                                      !res.error &&
                                      editingProductId === p.id
                                    ) {
                                      setEditingProductId(null);
                                      setProdForm(EMPTY_PROD_FORM);
                                    }
                                    return res;
                                  }, "Deleted")
                                }
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </PaginatedList>
          </div>
        </section>
      )}

      {tab === "deals" && (
        <section className="space-y-6">
          <div
            ref={dealFormRef}
            className={cn(
              "space-y-4 rounded-lg border p-4",
              editingDealId && "border-primary/40 bg-primary/[0.02]"
            )}
          >
            <div>
              <h3 className="font-semibold">
                {editingDealId ? "Edit deal" : "Add deal"}
              </h3>
              <p className="text-sm text-muted-foreground">
                Customer-app deals only (not marketplace or POS promos). Upload a deal image
                below.
              </p>
            </div>
            <div className="grid gap-4 lg:grid-cols-[180px_1fr]">
              <CustomerAppMediaField
                kind="deal"
                label="Deal image"
                valuePath={dealForm.imagePath}
                previewUrl={dealForm.imagePreview}
                disabled={pending}
                onBusyChange={setMediaBusy}
                onChange={({ path, previewUrl }) =>
                  setDealForm((f) => ({
                    ...f,
                    imagePath: path,
                    imagePreview: previewUrl,
                  }))
                }
              />
              <div className="grid gap-2 sm:grid-cols-2 content-start">
                <Field label="Title *">
                  <Input
                    placeholder="e.g. Weekend glow offer"
                    value={dealForm.title}
                    onChange={(e) =>
                      setDealForm((f) => ({ ...f, title: e.target.value }))
                    }
                  />
                </Field>
                <Field label="Discount %">
                  <Input
                    type="number"
                    value={dealForm.discountPercent}
                    onChange={(e) =>
                      setDealForm((f) => ({
                        ...f,
                        discountPercent: e.target.value,
                      }))
                    }
                  />
                </Field>
                <div className="sm:col-span-2">
                  <Field label="Description">
                    <Input
                      placeholder="Short description"
                      value={dealForm.description}
                      onChange={(e) =>
                        setDealForm((f) => ({
                          ...f,
                          description: e.target.value,
                        }))
                      }
                    />
                  </Field>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                disabled={busy || !dealForm.title.trim()}
                onClick={() =>
                  run(
                    async () => {
                      const latest = dealFormLatest.current;
                      const discountPercent =
                        latest.discountPercent.trim() === ""
                          ? null
                          : Number(latest.discountPercent);
                      const imageUrl = latest.imagePath.trim() || null;
                      if (editingDealId) {
                        const res = await salonUpdateAppDeal(editingDealId, {
                          title: latest.title,
                          description: latest.description,
                          discountPercent: Number.isFinite(
                            discountPercent as number
                          )
                            ? (discountPercent as number)
                            : null,
                          imageUrl,
                        });
                        if (!res.error) {
                          setEditingDealId(null);
                          setDealForm(EMPTY_DEAL_FORM);
                        }
                        return res;
                      }
                      const res = await salonCreateAppDeal({
                        title: latest.title,
                        description: latest.description,
                        discountPercent: Number.isFinite(
                          discountPercent as number
                        )
                          ? (discountPercent as number)
                          : null,
                        imageUrl: imageUrl || undefined,
                        isPublished: true,
                      });
                      if (!res.error) setDealForm(EMPTY_DEAL_FORM);
                      return res;
                    },
                    editingDealId ? "Deal updated" : "Deal added",
                    "Saving deal…"
                  )
                }
              >
                <BusyIcon />
                {editingDealId ? "Save deal changes" : "Add deal"}
              </Button>
              {editingDealId ? (
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    setEditingDealId(null);
                    setDealForm(EMPTY_DEAL_FORM);
                  }}
                >
                  Cancel edit
                </Button>
              ) : null}
            </div>
          </div>

          <div className="rounded-lg border p-3 space-y-2">
            <div>
              <h3 className="font-semibold">Deals listing</h3>
              <p className="text-xs text-muted-foreground">
                {appDeals.length} deal{appDeals.length === 1 ? "" : "s"} · tap Edit to
                change title, discount, or image
              </p>
            </div>
            <PaginatedList
              items={appDeals}
              pageSize={8}
              empty={
                <p className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                  No deals yet. Add one above.
                </p>
              }
              search={{
                placeholder: "Search deals…",
                label: "Search app deals",
                getText: (d) =>
                  `${d.title} ${d.description ?? ""} ${d.discount_percent ?? ""} ${
                    d.is_published ? "published" : "draft"
                  }`,
                emptyFiltered: (
                  <p className="text-sm text-muted-foreground">No deals match.</p>
                ),
              }}
            >
              {(slice) => (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-left">
                      <tr>
                        <th className="px-3 py-2 font-medium">Image</th>
                        <th className="px-3 py-2 font-medium">Deal</th>
                        <th className="px-3 py-2 font-medium">Discount</th>
                        <th className="px-3 py-2 font-medium">Rating</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {slice.map((d) => (
                        <tr
                          key={d.id}
                          className={cn(
                            "border-t",
                            editingDealId === d.id && "bg-primary/[0.03]"
                          )}
                        >
                          <td className="px-3 py-2">
                            {d.image_preview || d.image_url ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={d.image_preview || d.image_url || ""}
                                alt=""
                                className="size-12 rounded-md object-cover border"
                              />
                            ) : (
                              <div className="size-12 rounded-md border bg-muted/40" />
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-medium">{d.title}</div>
                            {d.description ? (
                              <div className="text-xs text-muted-foreground line-clamp-2">
                                {d.description}
                              </div>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 tabular-nums">
                            {d.discount_percent != null
                              ? `${d.discount_percent}%`
                              : "—"}
                          </td>
                          <td className="px-3 py-2 text-xs tabular-nums">
                            {(d.rating_count ?? 0) > 0
                              ? `${d.avg_rating?.toFixed(1)}★ (${d.rating_count})`
                              : "—"}
                          </td>
                          <td className="px-3 py-2">
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                              {d.is_published ? "Published" : "Draft"}
                            </span>
                          </td>
                          <td className="px-3 py-2">
                            <div className="flex flex-wrap gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() => beginEditDeal(d)}
                              >
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  run(
                                    () => salonToggleAppDeal(d.id, !d.is_published),
                                    d.is_published ? "Unpublished" : "Published"
                                  )
                                }
                              >
                                {d.is_published ? "Unpublish" : "Publish"}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busy}
                                onClick={() =>
                                  run(async () => {
                                    const res = await salonDeleteAppDeal(d.id);
                                    if (!res.error && editingDealId === d.id) {
                                      setEditingDealId(null);
                                      setDealForm(EMPTY_DEAL_FORM);
                                    }
                                    return res;
                                  }, "Deleted")
                                }
                              >
                                Delete
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </PaginatedList>
          </div>
        </section>
      )}

      {tab === "reviews" && (
        <section className="space-y-4">
          <div className="rounded-lg border p-4 space-y-2">
            <h3 className="font-semibold">Reviews</h3>
            <p className="text-sm text-muted-foreground">
              Star ratings for services and products used in the app — including reviews
              customers submit after a POS visit (blocking in-app popup), invoice
              collection, and catalog ratings. Hide anything that should not appear
              publicly in the customer app.
            </p>
          </div>
          <PaginatedList
            items={reviews}
            pageSize={12}
            empty={
              <p className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                No reviews yet. After a POS sale, open the invoice and use{" "}
                <span className="font-medium text-foreground">Review this visit</span>.
              </p>
            }
            search={{
              placeholder: "Search reviews…",
              label: "Search reviews",
              getText: (r) =>
                `${r.target_name} ${r.target_type} ${r.comment} ${r.reviewer_name} ${r.status} ${r.rating}`,
              emptyFiltered: (
                <p className="text-sm text-muted-foreground">No reviews match.</p>
              ),
            }}
          >
            {(slice) => (
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/40 text-left">
                    <tr>
                      <th className="px-3 py-2 font-medium">When</th>
                      <th className="px-3 py-2 font-medium">Target</th>
                      <th className="px-3 py-2 font-medium">Stars</th>
                      <th className="px-3 py-2 font-medium">Comment</th>
                      <th className="px-3 py-2 font-medium">By</th>
                      <th className="px-3 py-2 font-medium">Sale</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slice.map((r) => (
                      <tr key={r.id} className="border-t align-top">
                        <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">
                          {new Date(r.created_at).toLocaleString()}
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-medium">{r.target_name || "—"}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {targetTypeLabel(r.target_type)}
                          </div>
                        </td>
                        <td className="px-3 py-2 tabular-nums whitespace-nowrap">
                          {"★".repeat(r.rating)}
                          <span className="text-muted-foreground">
                            {"☆".repeat(Math.max(0, 5 - r.rating))}
                          </span>
                        </td>
                        <td className="px-3 py-2 max-w-[220px] text-xs text-muted-foreground">
                          {r.comment || "—"}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {r.reviewer_name || "—"}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {r.sale_id ? (
                            <Link
                              href={`/sales/${r.sale_id}`}
                              className="text-primary underline-offset-2 hover:underline"
                            >
                              Invoice
                            </Link>
                          ) : (
                            "App"
                          )}
                        </td>
                        <td className="px-3 py-2">
                          <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">
                            {r.status}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex flex-wrap gap-1">
                            {r.status !== "published" ? (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  run(
                                    () => salonSetReviewStatus(r.id, "published"),
                                    "Published"
                                  )
                                }
                              >
                                Publish
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busy}
                                onClick={() =>
                                  run(
                                    () => salonSetReviewStatus(r.id, "hidden"),
                                    "Hidden"
                                  )
                                }
                              >
                                Hide
                              </Button>
                            )}
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={busy}
                              onClick={() =>
                                run(() => salonDeleteReview(r.id), "Deleted")
                              }
                            >
                              Delete
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </PaginatedList>
        </section>
      )}

      {tab === "points" && (
        <section className="space-y-4">
          <div className="rounded-lg border border-primary/20 bg-primary/[0.03] p-3 space-y-2">
            <h3 className="text-sm font-semibold">Points & Virtual Card — simple guide</h3>
            <ol className="list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
              <li>
                <span className="font-medium text-foreground">Turn on rules</span> — choose how
                customers earn and redeem (same for app + POS).
              </li>
              <li>
                <span className="font-medium text-foreground">Service points</span> — optional
                custom points per haircut / treatment.
              </li>
              <li>
                <span className="font-medium text-foreground">Categories</span> — labels like
                Birthday or Referral that show in history.
              </li>
              <li>
                <span className="font-medium text-foreground">Give points</span> — manually add
                points by customer phone when needed.
              </li>
              <li>
                <span className="font-medium text-foreground">History</span> — every earn / redeem
                / grant is listed below.
              </li>
            </ol>
          </div>

          {loyalty ? (
            <div className="space-y-3 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <p className="text-sm font-semibold">1. Earn &amp; redeem rules</p>
                  <label className="flex items-center gap-2 text-sm font-medium">
                    <input
                      type="checkbox"
                      checked={loyalty.enabled}
                      onChange={(e) =>
                        setLoyalty({ ...loyalty, enabled: e.target.checked })
                      }
                    />
                    Enable points / Virtual Card (app + POS)
                  </label>
                </div>
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => salonSaveLoyaltyRules(loyalty),
                      "Loyalty rules saved",
                      "Saving points rules…"
                    )
                  }
                >
                  <BusyIcon />
                  Save points rules
                </Button>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Quick setup
                </p>
                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {LOYALTY_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={busy || !loyalty.enabled}
                      onClick={() => {
                        const next = {
                          ...loyalty,
                          ...preset.patch,
                          enabled: true,
                        };
                        setLoyalty(next);
                        const pair = redeemPairFromRate(
                          next.redeem_points_per_currency
                        );
                        setRedeemPointsInput(String(pair.points));
                        setRedeemOffInput(String(pair.currencyOff));
                        toast.success(`${preset.label} preset applied — click Save`);
                      }}
                      className={cn(
                        "rounded-lg border px-3 py-3 text-left transition hover:border-primary/40 hover:bg-primary/[0.03]",
                        "disabled:opacity-50"
                      )}
                    >
                      <div className="font-semibold text-sm">{preset.label}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {preset.blurb}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                <div className="rounded-lg border bg-muted/10 p-3 space-y-3">
                  <p className="text-sm font-semibold">How customers earn</p>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted-foreground">
                      After a completed booking (service)
                    </span>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        className="max-w-[120px]"
                        value={loyalty.points_per_completed_booking}
                        onChange={(e) =>
                          setLoyalty({
                            ...loyalty,
                            points_per_completed_booking: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <span className="text-xs text-muted-foreground">points</span>
                    </div>
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted-foreground">
                      When they buy a product
                    </span>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        className="max-w-[120px]"
                        value={loyalty.points_per_product_purchase}
                        onChange={(e) =>
                          setLoyalty({
                            ...loyalty,
                            points_per_product_purchase: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <span className="text-xs text-muted-foreground">points</span>
                    </div>
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted-foreground">
                      For every 1 {currencySymbol || "currency"} spent
                    </span>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        step="0.01"
                        className="max-w-[120px]"
                        value={loyalty.points_per_currency}
                        onChange={(e) =>
                          setLoyalty({
                            ...loyalty,
                            points_per_currency: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <span className="text-xs text-muted-foreground">points</span>
                    </div>
                  </label>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted-foreground">
                      Welcome bonus (new app member)
                    </span>
                    <div className="flex items-center gap-2">
                      <Input
                        type="number"
                        min={0}
                        className="max-w-[120px]"
                        value={loyalty.welcome_bonus_points}
                        onChange={(e) =>
                          setLoyalty({
                            ...loyalty,
                            welcome_bonus_points: Number(e.target.value) || 0,
                          })
                        }
                      />
                      <span className="text-xs text-muted-foreground">points once</span>
                    </div>
                  </label>
                </div>

                <div className="rounded-lg border bg-muted/10 p-3 space-y-3">
                  <p className="text-sm font-semibold">How they redeem</p>
                  <label className="block text-xs space-y-1">
                    <span className="text-muted-foreground">
                      Minimum points before redeem
                    </span>
                    <Input
                      type="number"
                      min={0}
                      className="max-w-[140px]"
                      value={loyalty.min_redeem_points}
                      onChange={(e) =>
                        setLoyalty({
                          ...loyalty,
                          min_redeem_points: Number(e.target.value) || 0,
                        })
                      }
                    />
                  </label>

                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">
                      Your redeem rule (uses salon currency:{" "}
                      <span className="font-medium text-foreground">
                        {currencySymbol || "currency"}
                      </span>
                      )
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        type="number"
                        min={1}
                        step="1"
                        className="w-[100px]"
                        value={redeemPointsInput}
                        onChange={(e) => {
                          const nextPoints = e.target.value;
                          setRedeemPointsInput(nextPoints);
                          const points = Number(nextPoints);
                          const off = Number(redeemOffInput);
                          if (!loyalty) return;
                          if (!Number.isFinite(points) || points <= 0) return;
                          if (!Number.isFinite(off) || off <= 0) return;
                          setLoyalty({
                            ...loyalty,
                            redeem_points_per_currency: redeemRateFromPair(
                              points,
                              off
                            ),
                          });
                        }}
                      />
                      <span className="text-xs font-medium">points</span>
                      <span className="text-xs text-muted-foreground">=</span>
                      <Input
                        type="number"
                        min={0.01}
                        step="0.01"
                        className="w-[100px]"
                        value={redeemOffInput}
                        onChange={(e) => {
                          const nextOff = e.target.value;
                          setRedeemOffInput(nextOff);
                          const points = Number(redeemPointsInput);
                          const off = Number(nextOff);
                          if (!loyalty) return;
                          if (!Number.isFinite(points) || points <= 0) return;
                          if (!Number.isFinite(off) || off <= 0) return;
                          setLoyalty({
                            ...loyalty,
                            redeem_points_per_currency: redeemRateFromPair(
                              points,
                              off
                            ),
                          });
                        }}
                      />
                      <span className="text-xs font-medium">
                        {currencySymbol || "currency"} off
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {[
                        { label: `100 pts = 100 ${currencySymbol || ""}`, points: 100, off: 100 },
                        { label: `100 pts = 1 ${currencySymbol || ""}`, points: 100, off: 1 },
                        { label: `50 pts = 1 ${currencySymbol || ""}`, points: 50, off: 1 },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          disabled={busy || !loyalty.enabled}
                          className="rounded-md border px-2 py-1 text-[11px] text-muted-foreground transition hover:border-primary/40 hover:text-foreground disabled:opacity-50"
                          onClick={() => applyRedeemPair(chip.points, chip.off)}
                        >
                          {chip.label.trim()}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      Examples: <strong>100 points = 100 {currencySymbol || "Rs"}</strong>{" "}
                      for rupee parity, or{" "}
                      <strong>100 points = 1 {currencySymbol || "$"}</strong> for
                      dollar-style redeem. POS and the mobile app both use this rule.
                    </p>
                  </div>

                  <div className="rounded-md border border-dashed bg-background px-3 py-2 text-xs text-muted-foreground space-y-1">
                    <p className="font-medium text-foreground">Live example</p>
                    {buildLoyaltyRulesPreview(loyalty, 1000, currencySymbol).map(
                      (line) => (
                        <p key={line}>• {line}</p>
                      )
                    )}
                  </div>
                </div>
              </div>

              <Field label="Message shown to customers (optional)">
                <Textarea
                  value={loyalty.rules_note}
                  onChange={(e) =>
                    setLoyalty({ ...loyalty, rules_note: e.target.value })
                  }
                  placeholder="Short note customers see in the app Rewards screen"
                  rows={2}
                />
              </Field>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground rounded-lg border border-dashed p-4">
              Loyalty rules are not loaded yet. Refresh the page after the Customer App is
              enabled.
            </p>
          )}

          <div className="space-y-3 rounded-lg border p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold">2. Points per service</h3>
                <p className="text-xs text-muted-foreground">
                  Optional: set exact points for each service. Leave blank to use the generic
                  booking points above. Also editable under{" "}
                  <Link href="/services" className="underline underline-offset-2">
                    Services
                  </Link>
                  .
                </p>
              </div>
              <Button
                size="sm"
                className="h-8"
                disabled={busy || services.length === 0}
                onClick={() =>
                  run(
                    () =>
                      salonSaveServiceLoyaltyPoints(
                        services.map((s) => ({
                          id: s.id,
                          loyalty_points: s.loyalty_points,
                        }))
                      ),
                    "Service points saved"
                  )
                }
              >
                Save service points
              </Button>
            </div>
            <PaginatedList
              items={services}
              pageSize={8}
              empty={
                <p className="rounded-md border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  No active services yet. Add them under Services, then assign points here.
                </p>
              }
              search={{
                placeholder: "Search service…",
                label: "Search services",
                getText: (svc) =>
                  `${svc.name} ${svc.loyalty_points ?? "base"}`,
                emptyFiltered: (
                  <p className="text-xs text-muted-foreground">No services match.</p>
                ),
              }}
            >
              {(slice) => (
                <div className="space-y-1.5">
                  {slice.map((svc) => (
                    <div
                      key={svc.id}
                      className="flex flex-wrap items-center gap-2 rounded-md border bg-muted/10 px-2.5 py-1.5"
                    >
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {svc.name}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Input
                          type="number"
                          min={0}
                          className="h-7 w-[96px]"
                          value={svc.loyalty_points ?? ""}
                          placeholder="Base"
                          onChange={(e) => {
                            const raw = e.target.value;
                            const next =
                              raw.trim() === ""
                                ? null
                                : Math.max(0, Math.trunc(Number(raw) || 0));
                            setServices((prev) =>
                              prev.map((row) =>
                                row.id === svc.id
                                  ? { ...row, loyalty_points: next }
                                  : row
                              )
                            );
                          }}
                        />
                        <span className="text-[11px] text-muted-foreground">pts</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </PaginatedList>
          </div>

          <div className="space-y-3 rounded-lg border p-3">
            <div>
              <h3 className="text-sm font-semibold">3. Point categories (history labels)</h3>
              <p className="text-xs text-muted-foreground">
                Why this section exists: so every points change has a clear name (Birthday,
                Referral, Visit…). Customers see these names in the app Rewards history.
                Staff use them when granting points. Without categories, history only shows
                a number with no reason.
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {POINT_TYPE_PRESETS.map((preset) => {
                const exists = pointTypes.some(
                  (pt) => pt.code.toLowerCase() === preset.code.toLowerCase()
                );
                return (
                  <Button
                    key={preset.code}
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs"
                    disabled={busy || exists}
                    onClick={() =>
                      run(async () => {
                        const res = await salonCreatePointType(preset);
                        return res;
                      }, `${preset.name} added`)
                    }
                  >
                    {exists
                      ? `✓ ${preset.name}`
                      : `+ ${preset.name} (${preset.defaultPoints})`}
                  </Button>
                );
              })}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="Name customers see *">
                <Input
                  className="h-8"
                  placeholder="e.g. Referral"
                  value={pointForm.name}
                  onChange={(e) => {
                    const name = e.target.value;
                    setPointForm((f) => ({
                      ...f,
                      name,
                      code:
                        editingPointTypeId ||
                        (f.code && f.code !== slugifyPointCode(f.name))
                          ? f.code
                          : slugifyPointCode(name),
                    }));
                  }}
                />
              </Field>
              <Field label="Short code (auto)">
                <Input
                  className="h-8"
                  placeholder="auto from name"
                  value={pointForm.code}
                  disabled={Boolean(editingPointTypeId)}
                  onChange={(e) =>
                    setPointForm({
                      ...pointForm,
                      code: e.target.value.toLowerCase().replace(/\s+/g, "_"),
                    })
                  }
                />
              </Field>
              <Field label="Default points * — suggested amount when you grant">
                <Input
                  className="h-8"
                  type="number"
                  min={0}
                  placeholder="50"
                  value={pointForm.defaultPoints}
                  onChange={(e) =>
                    setPointForm({ ...pointForm, defaultPoints: e.target.value })
                  }
                />
              </Field>
              <Field label="Hint — short line customers read in the app">
                <Input
                  className="h-8"
                  placeholder="e.g. Gift on your birthday month"
                  value={pointForm.earnHint}
                  onChange={(e) =>
                    setPointForm({ ...pointForm, earnHint: e.target.value })
                  }
                />
              </Field>
              <Field label="Color — dot next to this name in lists">
                <div className="flex gap-2">
                  <Input
                    type="color"
                    className="h-8 w-12 p-1"
                    value={pointForm.color || "#0F766E"}
                    onChange={(e) =>
                      setPointForm({ ...pointForm, color: e.target.value })
                    }
                  />
                  <Input
                    className="h-8"
                    value={pointForm.color}
                    onChange={(e) =>
                      setPointForm({ ...pointForm, color: e.target.value })
                    }
                  />
                </div>
              </Field>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                className="h-8"
                disabled={
                  busy ||
                  !pointForm.name.trim() ||
                  !(pointForm.code.trim() || slugifyPointCode(pointForm.name))
                }
                onClick={() =>
                  run(async () => {
                    const code =
                      pointForm.code.trim() || slugifyPointCode(pointForm.name);
                    const defaultPoints = Math.max(
                      0,
                      Math.trunc(Number(pointForm.defaultPoints) || 0)
                    );
                    if (editingPointTypeId) {
                      const res = await salonUpdatePointType(editingPointTypeId, {
                        name: pointForm.name.trim(),
                        color: pointForm.color,
                        earn_hint: pointForm.earnHint,
                        default_points: defaultPoints,
                      });
                      if (!res.error) {
                        setEditingPointTypeId(null);
                        setPointForm(EMPTY_POINT_FORM);
                      }
                      return res;
                    }
                    const res = await salonCreatePointType({
                      ...pointForm,
                      code,
                      defaultPoints,
                    });
                    if (!res.error) setPointForm(EMPTY_POINT_FORM);
                    return res;
                  }, editingPointTypeId ? "Category updated" : "Point type created")
                }
              >
                {editingPointTypeId ? "Save changes" : "Add custom category"}
              </Button>
              {editingPointTypeId ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8"
                  disabled={busy}
                  onClick={() => {
                    setEditingPointTypeId(null);
                    setPointForm(EMPTY_POINT_FORM);
                  }}
                >
                  Cancel edit
                </Button>
              ) : null}
            </div>
            <PaginatedList
              items={pointTypes}
              pageSize={6}
              empty={
                <p className="rounded-md border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  No categories yet — tap Referral, Birthday, or Visit above.
                </p>
              }
              search={{
                placeholder: "Search category…",
                label: "Search point categories",
                getText: (pt) =>
                  `${pt.name} ${pt.code} ${pt.earn_hint ?? ""} ${pt.default_points ?? 0} ${pt.is_active ? "active" : "hidden"}`,
                emptyFiltered: (
                  <p className="text-xs text-muted-foreground">No categories match.</p>
                ),
              }}
            >
              {(slice) => (
                <div className="space-y-1.5">
                  {slice.map((pt) => (
                    <div
                      key={pt.id}
                      className={cn(
                        "flex flex-wrap items-center justify-between gap-2 rounded-md border px-2.5 py-1.5",
                        editingPointTypeId === pt.id && "border-primary/40 bg-primary/[0.03]"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span
                          className="size-2.5 shrink-0 rounded-full"
                          style={{ background: pt.color }}
                        />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-medium">
                            {pt.name}{" "}
                            <code className="text-[11px] text-muted-foreground">
                              {pt.code}
                            </code>
                            <span className="ml-1.5 text-[11px] font-semibold tabular-nums text-primary">
                              {pt.default_points ?? 0} pts
                            </span>
                            {!pt.is_active ? (
                              <span className="ml-1.5 text-[11px] text-amber-700">
                                Hidden
                              </span>
                            ) : null}
                          </p>
                          <p className="truncate text-[11px] text-muted-foreground">
                            {pt.earn_hint || "No customer hint"}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-1">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={busy}
                          onClick={() => {
                            setEditingPointTypeId(pt.id);
                            setPointForm({
                              code: pt.code,
                              name: pt.name,
                              earnHint: pt.earn_hint || "",
                              color: pt.color || "#0F766E",
                              defaultPoints: String(pt.default_points ?? 0),
                            });
                          }}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs"
                          disabled={busy}
                          onClick={() =>
                            run(
                              () =>
                                salonUpdatePointType(pt.id, {
                                  is_active: !pt.is_active,
                                }),
                              pt.is_active ? "Disabled" : "Enabled"
                            )
                          }
                        >
                          {pt.is_active ? "Disable" : "Enable"}
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-7 text-xs"
                          disabled={busy}
                          onClick={() =>
                            run(() => salonDeletePointType(pt.id), "Deleted")
                          }
                        >
                          Delete
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </PaginatedList>
          </div>

          <div className="space-y-2.5 rounded-lg border p-3">
            <div>
              <h3 className="text-sm font-semibold">4. Give points to a customer</h3>
              <p className="text-xs text-muted-foreground">
                Enter the customer&apos;s phone (same as app login), choose how many points,
                pick a category, then tap Grant. Use this for birthday gifts, desk fixes, or
                testing — it writes to the ledger immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Customer phone *">
                <Input
                  className="h-8 min-w-[160px]"
                  placeholder="+92…"
                  value={grantForm.phone}
                  onChange={(e) =>
                    setGrantForm({ ...grantForm, phone: e.target.value })
                  }
                />
              </Field>
              <Field label="Points *">
                <Input
                  className="h-8 w-[100px]"
                  type="number"
                  value={grantForm.points}
                  onChange={(e) =>
                    setGrantForm({ ...grantForm, points: e.target.value })
                  }
                />
              </Field>
              <Field label="Category *">
                <select
                  className="h-8 min-w-[160px] rounded-md border bg-background px-2 text-sm"
                  value={grantForm.pointTypeId || pointTypes[0]?.id || ""}
                  onChange={(e) => {
                    const id = e.target.value;
                    const pt = pointTypes.find((t) => t.id === id);
                    setGrantForm((f) => ({
                      ...f,
                      pointTypeId: id,
                      points:
                        pt && (pt.default_points ?? 0) > 0
                          ? String(pt.default_points)
                          : f.points,
                    }));
                  }}
                >
                  {pointTypes.length === 0 ? (
                    <option value="">Add a category first</option>
                  ) : (
                    pointTypes.map((pt) => (
                      <option key={pt.id} value={pt.id}>
                        {pt.name}
                        {(pt.default_points ?? 0) > 0
                          ? ` (${pt.default_points} pts)`
                          : ""}
                      </option>
                    ))
                  )}
                </select>
              </Field>
              <Button
                size="sm"
                className="h-8"
                disabled={
                  busy || !grantForm.phone.trim() || pointTypes.length === 0
                }
                onClick={() =>
                  run(
                    () =>
                      salonGrantTestPoints(
                        grantForm.phone,
                        Number(grantForm.points) || 0,
                        grantForm.pointTypeId || pointTypes[0]?.id
                      ),
                    "Points granted"
                  )
                }
              >
                Grant points
              </Button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              <span className="self-center text-[11px] text-muted-foreground">
                Quick amount:
              </span>
              {GRANT_QUICK_AMOUNTS.map((n) => (
                <Button
                  key={n}
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={() =>
                    setGrantForm((f) => ({ ...f, points: String(n) }))
                  }
                >
                  +{n}
                </Button>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-lg border p-3">
            <div>
              <h3 className="text-sm font-semibold">5. All points history</h3>
              <p className="text-xs text-muted-foreground">
                Every earn, redeem, and manual grant. Search by phone, reason, or category.
              </p>
            </div>
            <PaginatedList
              items={pointsHistory}
              pageSize={10}
              empty={
                <p className="rounded-md border border-dashed px-3 py-4 text-center text-xs text-muted-foreground">
                  No points yet. Complete a sale, redeem at POS, or grant points above.
                </p>
              }
              search={{
                placeholder: "Search phone, reason, type…",
                label: "Search points history",
                getText: (h) =>
                  [
                    h.customer_phone,
                    h.reason,
                    h.delta_points,
                    h.balance_after,
                    pointTypes.find((t) => t.id === h.point_type_id)?.name ?? "",
                  ].join(" "),
                emptyFiltered: (
                  <p className="text-xs text-muted-foreground">No history matches.</p>
                ),
              }}
            >
              {(slice) => (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-left text-xs">
                      <tr>
                        <th className="px-2.5 py-1.5">When</th>
                        <th className="px-2.5 py-1.5">Phone</th>
                        <th className="px-2.5 py-1.5">Change</th>
                        <th className="px-2.5 py-1.5">Balance</th>
                        <th className="px-2.5 py-1.5">Category</th>
                        <th className="px-2.5 py-1.5">Reason</th>
                      </tr>
                    </thead>
                    <tbody>
                      {slice.map((h) => (
                        <tr key={h.id} className="border-t">
                          <td className="whitespace-nowrap px-2.5 py-1.5 text-xs">
                            {new Date(h.created_at).toLocaleString()}
                          </td>
                          <td className="px-2.5 py-1.5 text-xs">{h.customer_phone}</td>
                          <td
                            className={`px-2.5 py-1.5 text-xs font-medium tabular-nums ${
                              h.delta_points >= 0
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "text-rose-700 dark:text-rose-400"
                            }`}
                          >
                            {h.delta_points > 0 ? "+" : ""}
                            {h.delta_points}
                          </td>
                          <td className="px-2.5 py-1.5 text-xs tabular-nums">
                            {h.balance_after}
                          </td>
                          <td className="px-2.5 py-1.5 text-xs">
                            {pointTypes.find((t) => t.id === h.point_type_id)?.name ||
                              "—"}
                          </td>
                          <td className="max-w-[220px] truncate px-2.5 py-1.5 text-xs">
                            {h.reason}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </PaginatedList>
          </div>
        </section>
      )}

      {tab === "notifications" && (
        <section className="space-y-4 rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            Messages appear in the customer app inbox. Loyalty “how to earn” rules are also
            auto-shown there from the Points &amp; rules tab.
          </p>
          <div className="grid gap-2">
            <Input
              placeholder="Title *"
              value={notifForm.title}
              onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })}
            />
            <Textarea
              placeholder="Message body (plain text) *"
              rows={4}
              value={notifForm.body}
              onChange={(e) => setNotifForm({ ...notifForm, body: e.target.value })}
            />
            <select
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
              value={notifForm.kind}
              onChange={(e) =>
                setNotifForm({
                  ...notifForm,
                  kind: e.target.value as CustomerAppNotification["kind"],
                })
              }
            >
              <option value="announcement">Announcement</option>
              <option value="promo">Promo</option>
              <option value="rules">Rules</option>
              <option value="reminder">Reminder</option>
            </select>
            <Button
              disabled={busy || !notifForm.title.trim() || !notifForm.body.trim()}
              onClick={() =>
                run(async () => {
                  const res = await salonCreateNotification({
                    ...notifForm,
                    publish: true,
                  });
                  if (!res.error) {
                    setNotifForm({ title: "", body: "", kind: "announcement" });
                  }
                  return res;
                }, "Notification published")
              }
            >
              Publish to customer app
            </Button>
          </div>
          <PaginatedList
            items={notifications}
            pageSize={8}
            empty={
              <p className="text-sm text-muted-foreground">No salon notifications yet.</p>
            }
            search={{
              placeholder: "Search notifications…",
              label: "Search notifications",
              getText: (n) =>
                `${n.title} ${n.body} ${n.kind} ${n.is_published ? "live" : "draft"}`,
              emptyFiltered: (
                <p className="text-sm text-muted-foreground">No notifications match.</p>
              ),
            }}
          >
            {(slice) => (
              <div className="space-y-2">
                {slice.map((n) => (
                  <div
                    key={n.id}
                    className="flex flex-wrap items-start justify-between gap-2 rounded-md border px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium">
                        {n.title}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          · {n.kind}
                          {n.is_published ? " · live" : " · draft"}
                        </span>
                      </p>
                      <p className="whitespace-pre-wrap text-xs text-muted-foreground">
                        {n.body}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() =>
                          run(
                            () => salonToggleNotification(n.id, !n.is_published),
                            n.is_published ? "Unpublished" : "Published"
                          )
                        }
                      >
                        {n.is_published ? "Unpublish" : "Publish"}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={busy}
                        onClick={() =>
                          run(() => salonDeleteNotification(n.id), "Deleted")
                        }
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </PaginatedList>
        </section>
      )}

      {tab === "leaderboard" && (
        <section className="space-y-6">
          <div className="rounded-lg border p-4 space-y-2">
            <h3 className="font-semibold">Leaderboard</h3>
            <p className="text-sm text-muted-foreground">
              Rank customers in the app and show prize images for 1st / 2nd / 3rd.
              Upload reward photos with the image control — same storage as products.
            </p>
          </div>

          {leaderboard ? (
            <div className="space-y-4 rounded-lg border p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="flex items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={leaderboard.enabled}
                    onChange={(e) =>
                      setLeaderboard({
                        ...leaderboard,
                        enabled: e.target.checked,
                      })
                    }
                  />
                  Enable leaderboard in the customer app
                </label>
                <Button
                  size="sm"
                  disabled={busy}
                  onClick={() =>
                    run(
                      () => salonSaveLeaderboardRules(leaderboard),
                      "Leaderboard settings saved"
                    )
                  }
                >
                  Save leaderboard settings
                </Button>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Board title">
                  <Input
                    value={leaderboard.title}
                    onChange={(e) =>
                      setLeaderboard({ ...leaderboard, title: e.target.value })
                    }
                    placeholder="e.g. Top clients"
                  />
                </Field>
                <Field label="Rank by">
                  <select
                    className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                    value={leaderboard.metric}
                    onChange={(e) =>
                      setLeaderboard({
                        ...leaderboard,
                        metric: e.target.value as LeaderboardRules["metric"],
                      })
                    }
                  >
                    <option value="points">Points earned</option>
                    <option value="bookings">Completed bookings</option>
                    <option value="spend">Money spent</option>
                  </select>
                </Field>
                <Field label="Time window (days)">
                  <Input
                    type="number"
                    min={1}
                    value={leaderboard.window_days}
                    onChange={(e) =>
                      setLeaderboard({
                        ...leaderboard,
                        window_days: Number(e.target.value) || 30,
                      })
                    }
                  />
                </Field>
                <Field label="Show top N">
                  <Input
                    type="number"
                    min={3}
                    max={50}
                    value={leaderboard.top_n}
                    onChange={(e) =>
                      setLeaderboard({
                        ...leaderboard,
                        top_n: Number(e.target.value) || 10,
                      })
                    }
                  />
                </Field>
                <label className="flex items-center gap-2 text-sm pt-6">
                  <input
                    type="checkbox"
                    checked={leaderboard.show_display_name}
                    onChange={(e) =>
                      setLeaderboard({
                        ...leaderboard,
                        show_display_name: e.target.checked,
                      })
                    }
                  />
                  Show customer names
                </label>
                <label className="flex items-center gap-2 text-sm pt-6">
                  <input
                    type="checkbox"
                    checked={leaderboard.show_on_customer_app}
                    onChange={(e) =>
                      setLeaderboard({
                        ...leaderboard,
                        show_on_customer_app: e.target.checked,
                      })
                    }
                  />
                  Visible in customer app
                </label>
              </div>

              <div className="flex flex-wrap gap-2">
                {[
                  { label: "This week", days: 7 },
                  { label: "This month", days: 30 },
                  { label: "90 days", days: 90 },
                ].map((chip) => (
                  <Button
                    key={chip.days}
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setLeaderboard({
                        ...leaderboard,
                        window_days: chip.days,
                      })
                    }
                  >
                    {chip.label}
                  </Button>
                ))}
              </div>

              <Field label="Note shown to customers (optional)">
                <Textarea
                  value={leaderboard.rules_note}
                  onChange={(e) =>
                    setLeaderboard({
                      ...leaderboard,
                      rules_note: e.target.value,
                    })
                  }
                  placeholder="e.g. Rankings reset each month. Top 3 win prizes."
                  rows={2}
                />
              </Field>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground rounded-lg border border-dashed p-4">
              Leaderboard settings are not loaded yet. Refresh after the Customer App
              is enabled.
            </p>
          )}

          <div className="space-y-4 rounded-lg border p-4">
            <div>
              <h3 className="font-semibold">Prize tiers (1st / 2nd / 3rd)</h3>
              <p className="text-sm text-muted-foreground">
                Upload a reward image for each place — customers see it on the
                leaderboard screen.
              </p>
            </div>
            {[1, 2, 3].map((rank) => {
              const tier =
                tierEdits[rank] ||
                (() => {
                  const found = leaderboardTiers.find((t) => t.rank === rank);
                  return found
                    ? {
                        ...found,
                        reward_image_preview: found.reward_image_preview || "",
                      }
                    : emptyTier(rank);
                })();
              const placeLabel =
                rank === 1 ? "1st place" : rank === 2 ? "2nd place" : "3rd place";
              return (
                <div
                  key={rank}
                  className="rounded-lg border bg-muted/10 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold">
                      <span
                        className={cn(
                          "mr-2 inline-flex size-6 items-center justify-center rounded-full text-xs font-bold text-white",
                          rank === 1
                            ? "bg-amber-500"
                            : rank === 2
                              ? "bg-slate-400"
                              : "bg-amber-700"
                        )}
                      >
                        {rank}
                      </span>
                      {placeLabel}
                    </p>
                    <Button
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        const t = tierEdits[rank] || tier;
                        run(
                          () =>
                            salonSaveLeaderboardTier({
                              rank,
                              title: t.title,
                              description: t.description,
                              rewardKind: t.reward_kind,
                              rewardImageUrl: t.reward_image_url,
                              serviceId: t.service_id,
                              appProductId: t.app_product_id,
                              customRewardLabel: t.custom_reward_label,
                            }),
                          `Rank ${rank} prize saved`
                        );
                      }}
                    >
                      Save tier #{rank}
                    </Button>
                  </div>

                  <div className="grid gap-4 lg:grid-cols-[180px_1fr]">
                    <CustomerAppMediaField
                      kind="leaderboard-reward"
                      label="Reward image"
                      valuePath={tier.reward_image_url || ""}
                      previewUrl={tier.reward_image_preview || ""}
                      disabled={pending}
                      onBusyChange={setMediaBusy}
                      onChange={({ path, previewUrl }) =>
                        patchTier(rank, {
                          reward_image_url: path || null,
                          reward_image_preview: previewUrl,
                        })
                      }
                    />
                    <div className="grid gap-2 sm:grid-cols-2 content-start">
                      <Field label="Place title">
                        <Input
                          placeholder="e.g. 1st place"
                          value={tier.title}
                          onChange={(e) =>
                            patchTier(rank, { title: e.target.value })
                          }
                        />
                      </Field>
                      <Field label="Reward type">
                        <select
                          className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                          value={tier.reward_kind}
                          onChange={(e) =>
                            patchTier(rank, {
                              reward_kind: e.target
                                .value as LeaderboardTier["reward_kind"],
                            })
                          }
                        >
                          <option value="custom">Custom prize</option>
                          <option value="service">Free / discounted service</option>
                          <option value="product">App product</option>
                        </select>
                      </Field>
                      {tier.reward_kind === "custom" ? (
                        <Field label="Prize name">
                          <Input
                            placeholder="e.g. Champion gift bag"
                            value={tier.custom_reward_label}
                            onChange={(e) =>
                              patchTier(rank, {
                                custom_reward_label: e.target.value,
                              })
                            }
                          />
                        </Field>
                      ) : null}
                      {tier.reward_kind === "service" ? (
                        <Field label="Service">
                          <select
                            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                            value={tier.service_id || ""}
                            onChange={(e) =>
                              patchTier(rank, {
                                service_id: e.target.value || null,
                              })
                            }
                          >
                            <option value="">Select service</option>
                            {services.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                          </select>
                        </Field>
                      ) : null}
                      {tier.reward_kind === "product" ? (
                        <Field label="App product">
                          <select
                            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
                            value={tier.app_product_id || ""}
                            onChange={(e) =>
                              patchTier(rank, {
                                app_product_id: e.target.value || null,
                              })
                            }
                          >
                            <option value="">Select product</option>
                            {appProducts.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.title}
                              </option>
                            ))}
                          </select>
                        </Field>
                      ) : null}
                      <div className="sm:col-span-2">
                        <Field label="Description for customers">
                          <Textarea
                            placeholder="What they win and how to claim it"
                            value={tier.description}
                            rows={2}
                            onChange={(e) =>
                              patchTier(rank, { description: e.target.value })
                            }
                          />
                        </Field>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {tab === "reels" && (
        <section className="space-y-6">
          {editingReelId ? (
            <div className="space-y-4 rounded-lg border border-primary/30 bg-primary/[0.02] p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-semibold">Edit reel</h3>
                  <p className="text-sm text-muted-foreground">
                    Video plays here. Listing shows the poster image only. Replace media
                    anytime — old files are removed from storage.
                  </p>
                </div>
                <Button type="button" size="sm" variant="ghost" onClick={closeReelEditor}>
                  Close
                </Button>
              </div>
              <div className="grid gap-4 lg:grid-cols-[minmax(0,280px)_1fr]">
                <div className="space-y-3">
                  <label className="text-xs text-muted-foreground">Video preview</label>
                  {editReelForm.videoPreview ? (
                    <video
                      key={editReelForm.videoPreview}
                      src={editReelForm.videoPreview}
                      poster={editReelForm.posterPreview || undefined}
                      controls
                      playsInline
                      className="aspect-[9/16] max-h-[420px] w-full rounded-lg border bg-black object-contain"
                    />
                  ) : (
                    <div className="flex aspect-[9/16] max-h-[280px] items-center justify-center rounded-lg border bg-muted/30 text-sm text-muted-foreground">
                      No video
                    </div>
                  )}
                </div>
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <CustomerAppMediaField
                      kind="reel-video"
                      label="Replace video"
                      valuePath={editReelForm.videoPath}
                      previewUrl={editReelForm.videoPreview}
                      disabled={pending}
                      onBusyChange={setMediaBusy}
                      onChange={({ path, previewUrl }) =>
                        setEditReelForm((f) => ({
                          ...f,
                          videoPath: path,
                          videoPreview: previewUrl,
                        }))
                      }
                    />
                    <CustomerAppMediaField
                      kind="reel-poster"
                      label="Poster image (listing thumbnail)"
                      valuePath={editReelForm.posterPath}
                      previewUrl={editReelForm.posterPreview}
                      disabled={pending}
                      onBusyChange={setMediaBusy}
                      onChange={({ path, previewUrl }) =>
                        setEditReelForm((f) => ({
                          ...f,
                          posterPath: path,
                          posterPreview: previewUrl,
                        }))
                      }
                    />
                  </div>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="Title">
                      <Input
                        value={editReelForm.title}
                        onChange={(e) =>
                          setEditReelForm({ ...editReelForm, title: e.target.value })
                        }
                      />
                    </Field>
                    <Field label="Caption">
                      <Input
                        value={editReelForm.caption}
                        onChange={(e) =>
                          setEditReelForm({ ...editReelForm, caption: e.target.value })
                        }
                      />
                    </Field>
                  </div>
                  <label className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={editReelForm.isPublished}
                      onChange={(e) =>
                        setEditReelForm({
                          ...editReelForm,
                          isPublished: e.target.checked,
                        })
                      }
                    />
                    Published in customer app
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={busy || !editReelForm.videoPath.trim()}
                      onClick={() =>
                        run(
                          async () => {
                            const res = await salonUpdateReel({
                              reelId: editingReelId,
                              title: editReelForm.title,
                              caption: editReelForm.caption,
                              videoUrl: editReelForm.videoPath,
                              posterUrl: editReelForm.posterPath || null,
                              isPublished: editReelForm.isPublished,
                            });
                            if (!res.error) closeReelEditor();
                            return res;
                          },
                          "Reel updated",
                          "Saving reel…"
                        )
                      }
                    >
                      <BusyIcon />
                      Save changes
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={closeReelEditor}
                    >
                      Cancel
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const res = await salonDeleteReel(editingReelId);
                          if (!res.error) closeReelEditor();
                          return res;
                        }, "Deleted")
                      }
                    >
                      Delete reel
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-4 rounded-lg border p-4">
              <div>
                <h3 className="font-semibold">Add reel</h3>
                <p className="text-sm text-muted-foreground">
                  Upload a vertical video and a poster image. The listing shows the poster;
                  open Edit to play the video.
                </p>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <CustomerAppMediaField
                  kind="reel-video"
                  label="Video *"
                  valuePath={reelForm.videoPath}
                  previewUrl={reelForm.videoPreview}
                  disabled={pending}
                  onBusyChange={setMediaBusy}
                  onChange={({ path, previewUrl }) =>
                    setReelForm((f) => ({
                      ...f,
                      videoPath: path,
                      videoPreview: previewUrl,
                    }))
                  }
                />
                <CustomerAppMediaField
                  kind="reel-poster"
                  label="Poster image (shown in listing)"
                  valuePath={reelForm.posterPath}
                  previewUrl={reelForm.posterPreview}
                  disabled={pending}
                  onBusyChange={setMediaBusy}
                  onChange={({ path, previewUrl }) =>
                    setReelForm((f) => ({
                      ...f,
                      posterPath: path,
                      posterPreview: previewUrl,
                    }))
                  }
                />
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                <Field label="Title">
                  <Input
                    value={reelForm.title}
                    onChange={(e) => setReelForm({ ...reelForm, title: e.target.value })}
                  />
                </Field>
                <Field label="Caption">
                  <Input
                    value={reelForm.caption}
                    onChange={(e) => setReelForm({ ...reelForm, caption: e.target.value })}
                  />
                </Field>
              </div>
              <Button
                disabled={busy || !reelForm.videoPath.trim()}
                onClick={() =>
                  run(
                    async () => {
                      const res = await salonAddReel({
                        title: reelForm.title,
                        caption: reelForm.caption,
                        videoUrl: reelForm.videoPath,
                        posterUrl: reelForm.posterPath || undefined,
                      });
                      if (!res.error) resetReelForm();
                      return res;
                    },
                    "Reel added",
                    "Saving reel…"
                  )
                }
              >
                <BusyIcon />
                Add reel
              </Button>
            </div>
          )}

          <div className="rounded-lg border overflow-x-auto">
            <div className="border-b px-4 py-3">
              <h3 className="font-semibold">Reels listing</h3>
              <p className="text-xs text-muted-foreground">
                {reels.length} reel{reels.length === 1 ? "" : "s"} · poster thumbnail only —
                open Edit to watch video
              </p>
            </div>
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">Poster</th>
                  <th className="px-3 py-2 font-medium">Title</th>
                  <th className="px-3 py-2 font-medium">Status</th>
                  <th className="px-3 py-2 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {reels.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="px-3 py-8 text-center text-muted-foreground">
                      No reels yet. Add one above.
                    </td>
                  </tr>
                ) : (
                  reels.map((r) => (
                    <tr
                      key={r.id}
                      className={cn(
                        "border-t",
                        editingReelId === r.id && "bg-primary/[0.04]"
                      )}
                    >
                      <td className="px-3 py-2">
                        {r.poster_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={r.poster_url}
                            alt=""
                            className="h-16 w-12 rounded-md object-cover border bg-muted"
                          />
                        ) : (
                          <div className="flex h-16 w-12 items-center justify-center rounded-md border bg-muted/40 text-[10px] text-muted-foreground">
                            No poster
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{r.title || "Untitled"}</div>
                        {r.caption ? (
                          <div className="text-xs text-muted-foreground line-clamp-2">
                            {r.caption}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs">
                          {r.is_published ? "Published" : "Draft"}
                        </span>
                      </td>
                      <td className="px-3 py-2">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() => openReelEditor(r.id)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={busy}
                            onClick={() =>
                              run(
                                () => salonToggleReel(r.id, !r.is_published),
                                r.is_published ? "Unpublished" : "Published"
                              )
                            }
                          >
                            {r.is_published ? "Unpublish" : "Publish"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                const res = await salonDeleteReel(r.id);
                                if (!res.error && editingReelId === r.id) {
                                  closeReelEditor();
                                }
                                return res;
                              }, "Deleted")
                            }
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="rounded-lg border p-4 space-y-3">
            <div>
              <h3 className="font-semibold">Reel comments</h3>
              <p className="text-sm text-muted-foreground">
                Comments customers leave inside the app Reels player. Hide or delete
                anything that should not stay public.
              </p>
            </div>
            <PaginatedList
              items={reelComments}
              pageSize={10}
              empty={
                <p className="rounded-md border border-dashed px-3 py-6 text-center text-sm text-muted-foreground">
                  No reel comments yet.
                </p>
              }
              search={{
                placeholder: "Search comments…",
                label: "Search reel comments",
                getText: (c) =>
                  `${c.author_name} ${c.body} ${c.status} ${c.reel_id}`,
                emptyFiltered: (
                  <p className="text-sm text-muted-foreground">No comments match.</p>
                ),
              }}
            >
              {(slice) => (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/40 text-left">
                      <tr>
                        <th className="px-3 py-2 font-medium">When</th>
                        <th className="px-3 py-2 font-medium">Reel</th>
                        <th className="px-3 py-2 font-medium">By</th>
                        <th className="px-3 py-2 font-medium">Comment</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {slice.map((c) => {
                        const reelTitle =
                          reels.find((r) => r.id === c.reel_id)?.title ||
                          c.reel_id.slice(0, 8);
                        return (
                          <tr key={c.id} className="border-t align-top">
                            <td className="px-3 py-2 text-xs text-muted-foreground whitespace-nowrap">
                              {new Date(c.created_at).toLocaleString()}
                            </td>
                            <td className="px-3 py-2 text-xs font-medium">
                              {reelTitle}
                            </td>
                            <td className="px-3 py-2 text-xs">
                              {c.author_name || "—"}
                            </td>
                            <td className="px-3 py-2 max-w-[260px] text-xs text-muted-foreground">
                              {c.body}
                            </td>
                            <td className="px-3 py-2">
                              <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">
                                {c.status}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <div className="flex flex-wrap gap-1">
                                {c.status !== "published" ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() =>
                                      run(
                                        () =>
                                          salonSetReelCommentStatus(
                                            c.id,
                                            "published"
                                          ),
                                        "Published"
                                      )
                                    }
                                  >
                                    Publish
                                  </Button>
                                ) : (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    disabled={busy}
                                    onClick={() =>
                                      run(
                                        () =>
                                          salonSetReelCommentStatus(c.id, "hidden"),
                                        "Hidden"
                                      )
                                    }
                                  >
                                    Hide
                                  </Button>
                                )}
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={busy}
                                  onClick={() =>
                                    run(
                                      () => salonDeleteReelComment(c.id),
                                      "Deleted"
                                    )
                                  }
                                >
                                  Delete
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </PaginatedList>
          </div>
        </section>
      )}
    </div>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="text-xs text-muted-foreground">{label}</label>
      <div className="mt-1">{children}</div>
    </div>
  );
}
