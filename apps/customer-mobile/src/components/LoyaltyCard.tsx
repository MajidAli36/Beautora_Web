import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  type ViewStyle,
} from "react-native";
import { useApp } from "../context/AppContext";
import { fetchLoyaltyQrToken } from "../api/client";
import { radius, space } from "../theme";

type LoyaltyCardProps = {
  style?: ViewStyle;
  /** Compact strip for home; full card includes QR below the plastic face */
  compact?: boolean;
  onOpenRewards?: () => void;
};

function qrImageUrl(data: string, size = 220) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&margin=8&data=${encodeURIComponent(
    data
  )}`;
}

function formatMaskedNumber(cardNumber: string): string {
  const d = cardNumber.replace(/\D/g, "");
  const tail = (d.slice(-4) || "····").padStart(4, "0");
  return `••••  ••••  ••••  ${tail}`;
}

/** Full 16-digit loyalty card number, grouped. Never invent digits. */
function formatFullNumber(cardNumber: string): string {
  const d = cardNumber.replace(/\D/g, "");
  if (!d) return "—";
  return (d.match(/.{1,4}/g) || [d]).join("  ");
}

/** EMV-style gold chip */
function CardChip() {
  return (
    <View style={styles.chip}>
      <View style={[styles.chipLineH, { top: 6 }]} />
      <View style={[styles.chipLineH, { top: 15 }]} />
      <View style={[styles.chipLineH, { top: 24 }]} />
      <View style={[styles.chipLineV, { left: 14 }]} />
      <View style={[styles.chipLineV, { left: 28 }]} />
    </View>
  );
}

/**
 * Virtual membership card — burgundy / cream / gold.
 * No SyncOps branding on this surface.
 */
export function LoyaltyCard({ style, compact, onOpenRewards }: LoyaltyCardProps) {
  const { theme, loyalty, profile, bundle } = useApp();
  const [qrPayload, setQrPayload] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [loadingQr, setLoadingQr] = useState(false);
  const [qrError, setQrError] = useState<string | null>(null);
  const [numberVisible, setNumberVisible] = useState(false);

  const brand =
    bundle?.config.settings.branding.appName ||
    bundle?.config.settings.branding.brandName ||
    "Hair and Care";
  const memberName =
    [profile.firstName, profile.lastName].filter(Boolean).join(" ") || "MEMBER";
  const balance = loyalty?.balance;
  const cardNumber = useMemo(
    () => (profile.cardNumber || "").replace(/\D/g, ""),
    [profile.cardNumber]
  );
  const userCode = (profile.userCode || "").trim();
  const username = (profile.username || "").trim();
  const displayNumber = numberVisible
    ? formatFullNumber(cardNumber)
    : formatMaskedNumber(cardNumber);

  // Reset SHOW/HIDE when the card / customer identity changes.
  useEffect(() => {
    setNumberVisible(false);
  }, [profile.cardNumber, profile.userCode, profile.customerId]);

  const loadQr = useCallback(async () => {
    if (!profile.phone.trim()) {
      setQrPayload(null);
      setCode(null);
      return;
    }
    setLoadingQr(true);
    setQrError(null);
    try {
      const res = await fetchLoyaltyQrToken(profile.phone.trim());
      setQrPayload(res.qrPayload);
      setCode(res.code);
      setExpiresAt(res.expiresAt);
    } catch (e) {
      setQrPayload(null);
      setCode(null);
      setExpiresAt(null);
      setQrError(
        e instanceof Error
          ? e.message
          : "Could not load redeem QR. Pull to refresh or try again."
      );
    } finally {
      setLoadingQr(false);
    }
  }, [profile.phone]);

  useEffect(() => {
    if (!compact && profile.phone.trim()) {
      void loadQr();
    }
  }, [compact, loadQr, profile.phone]);

  const cardFace = (
    <View
      style={[
        styles.face,
        {
          backgroundColor: theme.primary || "#4A0A12",
          paddingVertical: compact ? 14 : 16,
        },
      ]}
    >
      <View pointerEvents="none" style={styles.glossTop} />
      <View pointerEvents="none" style={styles.glossBottom} />

      {/* TOP: brand + loyalty label */}
      <View style={styles.topRow}>
        <View style={{ flex: 1, paddingRight: 8 }}>
          <Text style={styles.brandLabel} numberOfLines={1}>
            {brand.toUpperCase()}
          </Text>
          <Text style={styles.cardTypeLabel}>LOYALTY CARD</Text>
        </View>
      </View>

      {/* MIDDLE: gold chip */}
      <View style={styles.chipRow}>
        <CardChip />
      </View>

      {/* Card number + SHOW/HIDE */}
      <View style={styles.numberRow}>
        <Text
          style={[styles.numberText, compact && { fontSize: 14 }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
        >
          {cardNumber.length === 16
            ? displayNumber
            : userCode
              ? "Card pending sync"
              : "Register to get card #"}
        </Text>
        {cardNumber.length === 16 ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              numberVisible ? "Hide loyalty card number" : "Show loyalty card number"
            }
            hitSlop={8}
            onPress={(e) => {
              e.stopPropagation?.();
              setNumberVisible((v) => !v);
            }}
            style={styles.showBtn}
          >
            <Text style={styles.showBtnText}>{numberVisible ? "HIDE" : "SHOW"}</Text>
          </Pressable>
        ) : null}
      </View>

      {/* Unique User ID — always visible, human-style */}
      {userCode ? (
        <View style={styles.userIdRow}>
          <Text style={styles.metaLabel}>USER ID</Text>
          <Text style={styles.userIdValue} numberOfLines={1}>
            {userCode}
          </Text>
        </View>
      ) : null}

      {/* BOTTOM: cardholder + points */}
      <View style={styles.bottomRow}>
        <View style={styles.holderCol}>
          <Text style={styles.metaLabel}>CARDHOLDER</Text>
          <Text style={styles.holderName} numberOfLines={1}>
            {memberName.toUpperCase()}
          </Text>
          {username ? (
            <Text style={styles.usernameText} numberOfLines={1}>
              @{username}
            </Text>
          ) : null}
        </View>
        <View style={styles.pointsCol}>
          <Text style={styles.metaLabel}>POINTS</Text>
          <Text style={styles.pointsValue}>
            {balance == null ? "—" : balance}
          </Text>
        </View>
      </View>
    </View>
  );

  if (compact) {
    // Nested Pressable: SHOW/HIDE captures its own press; card tap opens Rewards.
    return (
      <Pressable
        onPress={onOpenRewards}
        style={({ pressed }) => [{ opacity: pressed ? 0.94 : 1 }, style]}
      >
        {cardFace}
      </Pressable>
    );
  }

  return (
    <View style={[{ gap: space.md }, style]}>
      {cardFace}

      {profile.phone ? (
        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: radius.lg,
            borderWidth: 1,
            borderColor: theme.border,
            padding: space.md,
            alignItems: "center",
          }}
        >
          <Text style={{ color: theme.text, fontWeight: "800", fontSize: 13 }}>
            Show QR to redeem points
          </Text>
          <Text
            style={{
              color: theme.muted,
              fontSize: 12,
              textAlign: "center",
              marginTop: 4,
            }}
          >
            Salon staff scan this code to reduce points at checkout
          </Text>

          <View
            style={{
              marginTop: 14,
              minHeight: 180,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {loadingQr ? (
              <ActivityIndicator color={theme.primary} />
            ) : qrPayload ? (
              <Image
                source={{ uri: qrImageUrl(qrPayload, 200) }}
                style={{ width: 180, height: 180, borderRadius: 12 }}
                accessibilityLabel="Loyalty redeem QR code"
              />
            ) : (
              <Text style={{ color: theme.muted }}>QR unavailable</Text>
            )}
          </View>

          {code ? (
            <Text
              style={{
                color: theme.text,
                fontWeight: "800",
                letterSpacing: 2,
                marginTop: 4,
              }}
            >
              {code}
            </Text>
          ) : null}
          {expiresAt ? (
            <Text style={{ color: theme.muted, fontSize: 11, marginTop: 6 }}>
              Expires {new Date(expiresAt).toLocaleTimeString()}
            </Text>
          ) : null}
          {qrError ? (
            <Text
              style={{
                color: theme.danger,
                fontSize: 11,
                marginTop: 6,
                textAlign: "center",
              }}
            >
              {qrError}
            </Text>
          ) : null}

          <View style={{ flexDirection: "row", gap: 10, marginTop: 14, width: "100%" }}>
            <Pressable
              onPress={() => void loadQr()}
              style={{
                flex: 1,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderColor: theme.border,
                paddingVertical: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ color: theme.primary, fontWeight: "800" }}>Refresh QR</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                if (!qrPayload) return;
                void Share.share({
                  message: `Hair and Care redeem code${code ? `: ${code}` : ""}\n${qrPayload}`,
                });
              }}
              style={{
                flex: 1,
                borderRadius: radius.md,
                backgroundColor: theme.primary,
                paddingVertical: 12,
                alignItems: "center",
              }}
            >
              <Text style={{ color: "#fff", fontWeight: "800" }}>Share</Text>
            </Pressable>
          </View>
        </View>
      ) : (
        <View
          style={{
            backgroundColor: theme.card,
            borderRadius: radius.md,
            borderWidth: 1,
            borderColor: theme.border,
            padding: space.md,
          }}
        >
          <Text style={{ color: theme.text, lineHeight: 20 }}>
            Add your phone in Profile to generate a redeem QR linked to your points.
          </Text>
        </View>
      )}
    </View>
  );
}

/** Off-white / cream face text — pairs with burgundy primary + light gold accent. */
const CREAM = "#F7F0E8";
const CREAM_SOFT = "rgba(247,240,232,0.72)";
/** Light gold — matches default theme accent (#D4AF37 family). */
const GOLD = "#D4AF37";

const styles = StyleSheet.create({
  face: {
    // Slightly taller than ISO card so USER ID + username fit without clipping.
    aspectRatio: 1.48,
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    paddingHorizontal: 18,
    justifyContent: "space-between",
    shadowColor: "#000",
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  glossTop: {
    position: "absolute",
    top: -30,
    right: -20,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  glossBottom: {
    position: "absolute",
    bottom: -50,
    left: -30,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(0,0,0,0.14)",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  brandLabel: {
    color: CREAM_SOFT,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
  },
  cardTypeLabel: {
    color: CREAM,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 2,
    letterSpacing: 0.6,
  },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 2,
  },
  chip: {
    width: 42,
    height: 32,
    borderRadius: 6,
    backgroundColor: GOLD,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "rgba(120,90,20,0.35)",
  },
  chipLineH: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "rgba(90,60,10,0.35)",
  },
  chipLineV: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: "rgba(90,60,10,0.35)",
  },
  numberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 28,
  },
  numberText: {
    flex: 1,
    flexShrink: 1,
    color: CREAM,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 1.6,
    fontVariant: ["tabular-nums"],
  },
  showBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "rgba(247,240,232,0.55)",
    backgroundColor: "rgba(255,255,255,0.08)",
  },
  showBtnText: {
    color: CREAM,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.8,
  },
  userIdRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  userIdValue: {
    color: GOLD,
    fontSize: 13,
    fontWeight: "800",
    letterSpacing: 1.2,
    flexShrink: 1,
  },
  bottomRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 12,
  },
  holderCol: {
    flex: 1,
    flexShrink: 1,
    paddingRight: 8,
  },
  pointsCol: {
    alignItems: "flex-end",
    flexShrink: 0,
  },
  metaLabel: {
    color: CREAM_SOFT,
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 1,
  },
  holderName: {
    color: CREAM,
    fontSize: 13,
    fontWeight: "800",
    marginTop: 2,
  },
  usernameText: {
    color: CREAM_SOFT,
    fontSize: 11,
    fontWeight: "600",
    marginTop: 2,
  },
  pointsValue: {
    color: CREAM,
    fontSize: 22,
    fontWeight: "900",
    marginTop: 1,
    fontVariant: ["tabular-nums"],
  },
});
