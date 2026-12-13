import { Ionicons } from "@expo/vector-icons";
import { Link, router, type Href } from "expo-router";
import { Image, Pressable, Text, View } from "react-native";
import { useApp } from "../../src/context/AppContext";
import {
  Card,
  ErrorState,
  HeroBanner,
  LoadingState,
  Muted,
  OutlineButton,
  PrimaryButton,
  Screen,
  SectionHeader,
  StatusPill,
} from "../../src/components/ui";
import { formatMoney } from "../../src/lib/format";
import { LoyaltyCard } from "../../src/components/LoyaltyCard";
import { DEFAULT_BRAND_LOGO } from "../../src/brand/defaults";
import { space } from "../../src/theme";

export default function HomeScreen() {
  const {
    ready,
    syncing,
    error,
    bundle,
    theme,
    loyalty,
    refresh,
    profile,
    bookings,
  } = useApp();

  if (!ready) return <LoadingState label="Opening your salon app…" />;
  if (error && !bundle) return <ErrorState message={error} onRetry={() => void refresh()} />;
  if (!bundle) return <ErrorState message="No app data" onRetry={() => void refresh()} />;

  const b = bundle.config.settings.branding;
  const x = bundle.config.settings.experience;
  const f = bundle.config.settings.features;
  const upcoming = bookings
    .filter((row) => {
      const s = (row.status || "").toUpperCase();
      return s === "SCHEDULED" || s === "CONFIRMED" || s === "PENDING";
    })
    .slice(0, 1)[0];
  const featuredDeal = bundle.deals[0];
  const featuredReel = bundle.reels[0];
  const brandTitle = b.appName || "Hair and Care";

  return (
    <Screen onRefresh={() => void refresh()} refreshing={syncing} bottomPad={56}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text
            numberOfLines={1}
            style={{
              fontSize: 22,
              fontWeight: "900",
              color: theme.text,
              letterSpacing: -0.3,
            }}
          >
            {brandTitle}
          </Text>
          {b.shortDescription || x.welcomeMessage ? (
            <Text
              numberOfLines={2}
              style={{ color: theme.muted, fontSize: 13, marginTop: 2, lineHeight: 18 }}
            >
              {x.welcomeMessage || b.shortDescription}
            </Text>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", gap: 8, alignItems: "center" }}>
          {f.loyalty ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Loyalty points"
              onPress={() => router.push("/(tabs)/rewards" as Href)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 8,
                borderRadius: 999,
                backgroundColor: theme.primary,
                flexDirection: "row",
                alignItems: "center",
                gap: 6,
              }}
            >
              <View
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: theme.accent,
                }}
              />
              <Text style={{ color: "#F7F0E8", fontWeight: "800", fontSize: 12 }}>
                {loyalty?.balance == null ? "—" : loyalty.balance} pts
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            hitSlop={10}
            onPress={() => router.push("/notifications")}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.card,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <Ionicons
              name="notifications-outline"
              size={22}
              color={theme.primary}
            />
            {(bundle.notifications?.length ?? 0) > 0 ? (
              <View
                style={{
                  position: "absolute",
                  top: 8,
                  right: 9,
                  width: 8,
                  height: 8,
                  borderRadius: 4,
                  backgroundColor: theme.danger || "#DC2626",
                }}
              />
            ) : null}
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Settings"
            hitSlop={10}
            onPress={() => router.push("/appearance")}
            style={{
              width: 42,
              height: 42,
              borderRadius: 21,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: theme.card,
              borderWidth: 1,
              borderColor: theme.border,
            }}
          >
            <Ionicons name="settings-outline" size={22} color={theme.primary} />
          </Pressable>
        </View>
      </View>

      <HeroBanner
        brand={b.brandName || b.salonDisplayName || "Hair and Care Salon"}
        title={brandTitle}
        subtitle={undefined}
        // Prefer the bundled salon logo so the full HC mark always fits the medium banner.
        logoSource={DEFAULT_BRAND_LOGO}
      />

      {(x.homepageHeadline || x.homepageDescription) && (
        <Card>
          <Text style={{ fontWeight: "800", fontSize: 17, color: theme.text }}>
            {x.homepageHeadline || "Welcome"}
          </Text>
          {x.homepageDescription ? <Muted>{x.homepageDescription}</Muted> : null}
        </Card>
      )}

      <View style={{ flexDirection: "row", gap: 10 }}>
        {f.online_appointments ? (
          <View style={{ flex: 1 }}>
            <Link href="/book" asChild>
              <PrimaryButton label="Book now" />
            </Link>
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Link href="/reels" asChild>
            <OutlineButton label="Watch reels" />
          </Link>
        </View>
      </View>

      {loyalty || bundle.config.settings.features.loyalty ? (
        <View style={{ marginTop: 2 }}>
          <LoyaltyCard
            compact
            onOpenRewards={() => router.push("/(tabs)/rewards")}
          />
        </View>
      ) : null}

      {(bundle.notifications?.length ?? 0) > 0 ? (
        <Card onPress={() => router.push("/notifications")}>
          <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "700" }}>
            NOTIFICATIONS
          </Text>
          <Text style={{ color: theme.text, fontWeight: "800", fontSize: 16, marginTop: 4 }}>
            {bundle.notifications[0]?.title || "Salon updates"}
          </Text>
          <Muted>
            {bundle.notifications.length} message
            {bundle.notifications.length === 1 ? "" : "s"} · tap to read rules & updates
          </Muted>
        </Card>
      ) : null}

      {upcoming ? (
        <Card onPress={() => router.push("/bookings")}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 8 }}>
            <Text style={{ fontWeight: "800", color: theme.text }}>Next visit</Text>
            <StatusPill label={upcoming.status} tone="ok" />
          </View>
          <Text style={{ color: theme.text, fontSize: 16, fontWeight: "700", marginTop: 4 }}>
            {new Date(upcoming.scheduled_at).toLocaleString(undefined, {
              weekday: "short",
              month: "short",
              day: "numeric",
              hour: "numeric",
              minute: "2-digit",
            })}
          </Text>
          {upcoming.booking_number ? (
            <Muted>Booking #{upcoming.booking_number}</Muted>
          ) : null}
        </Card>
      ) : null}

      {featuredDeal ? (
        <>
          <SectionHeader
            title="Featured deal"
            actionLabel="All"
            onAction={() => router.push("/(tabs)/deals" as Href)}
          />
          <Card onPress={() => router.push("/(tabs)/deals" as Href)}>
            {featuredDeal.imageUrl ? (
              <Image
                source={{ uri: featuredDeal.imageUrl }}
                style={{
                  width: "100%",
                  height: 150,
                  borderRadius: 14,
                  marginBottom: 10,
                  backgroundColor: theme.bgSoft,
                }}
                resizeMode="cover"
              />
            ) : null}
            <Text style={{ fontWeight: "800", fontSize: 17, color: theme.text }}>
              {featuredDeal.title}
            </Text>
            {featuredDeal.discountPercent != null ? (
              <Text style={{ color: theme.primary, fontWeight: "900", fontSize: 20 }}>
                {featuredDeal.discountPercent}% off
              </Text>
            ) : featuredDeal.discountAmount != null ? (
              <Text style={{ color: theme.primary, fontWeight: "900", fontSize: 20 }}>
                Save {formatMoney(featuredDeal.discountAmount)}
              </Text>
            ) : null}
            {featuredDeal.description ? <Muted>{featuredDeal.description}</Muted> : null}
          </Card>
        </>
      ) : null}

      {featuredReel ? (
        <>
          <SectionHeader
            title="From the salon"
            actionLabel="Reels"
            onAction={() => router.push("/reels")}
          />
          <Pressable onPress={() => router.push("/reels")}>
            <Card style={{ padding: 0, overflow: "hidden" }}>
              <Image
                source={{
                  uri:
                    featuredReel.posterUrl ||
                    "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?w=900&q=80",
                }}
                style={{ width: "100%", height: 180, backgroundColor: theme.bgSoft }}
                resizeMode="cover"
              />
              <View style={{ padding: space.md, gap: 4 }}>
                <Text style={{ fontWeight: "800", color: theme.text }}>
                  {featuredReel.title || "Salon reel"}
                </Text>
                {featuredReel.caption ? <Muted>{featuredReel.caption}</Muted> : null}
              </View>
            </Card>
          </Pressable>
        </>
      ) : null}

      <SectionHeader title="Quick links" />
      <View style={{ gap: 8 }}>
        <Link href="/salons" asChild>
          <OutlineButton label={`${bundle.salons.length || 0} salon locations`} />
        </Link>
        {f.product_catalog ? (
          <Link href={"/(tabs)/products" as Href} asChild>
            <OutlineButton label={`${bundle.products.length} products`} />
          </Link>
        ) : null}
        {f.deals || bundle.deals.length ? (
          <Link href={"/(tabs)/deals" as Href} asChild>
            <OutlineButton label={`${bundle.deals.length} deals`} />
          </Link>
        ) : null}
        {!profile.phone ? (
          <Link href="/profile" asChild>
            <OutlineButton label="Save your phone for bookings & points" />
          </Link>
        ) : null}
      </View>
    </Screen>
  );
}
