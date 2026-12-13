import React, { forwardRef } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type ImageSourcePropType,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../context/AppContext";
import { DEFAULT_BRAND_LOGO_ASPECT } from "../brand/defaults";
import { radius, space } from "../theme";
import type { BookingStatusTone } from "../lib/format";

/** Medium home banner height — full logo, not a full-screen crop. */
const HERO_LOGO_MAX_HEIGHT = 148;

export function Screen({
  children,
  onRefresh,
  refreshing,
  padded = true,
  bottomPad = 40,
  /** Extra top inset for screens without a nav header (auth). Default off — tab/stack headers already clear the notch. */
  safeTop = false,
}: {
  children: React.ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  padded?: boolean;
  bottomPad?: number;
  safeTop?: boolean;
}) {
  const { theme } = useApp();
  const insets = useSafeAreaInsets();
  const topPad = (padded ? space.lg : 0) + (safeTop ? Math.max(insets.top, 0) : 0);
  const bottom = bottomPad + Math.max(insets.bottom, 0);

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={[
        styles.page,
        padded && {
          paddingHorizontal: space.lg,
          paddingTop: topPad,
        },
        !padded && safeTop ? { paddingTop: Math.max(insets.top, 0) } : null,
        { paddingBottom: bottom },
      ]}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            tintColor={theme.primary}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export function Center({ children }: { children: React.ReactNode }) {
  const { theme } = useApp();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.center,
        {
          backgroundColor: theme.bg,
          paddingTop: insets.top,
          paddingBottom: insets.bottom,
          paddingHorizontal: space.lg,
        },
      ]}
    >
      {children}
    </View>
  );
}

export function LoadingState({ label }: { label?: string }) {
  const { theme } = useApp();
  return (
    <Center>
      <ActivityIndicator color={theme.primary} size="large" />
      {label ? (
        <Text style={{ color: theme.muted, marginTop: 12, fontSize: 14 }}>{label}</Text>
      ) : null}
    </Center>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { theme, apiMeta } = useApp();
  return (
    <Center>
      <View
        style={[
          styles.errorBadge,
          { backgroundColor: `${theme.danger}14`, borderColor: `${theme.danger}33` },
        ]}
      >
        <Text style={{ color: theme.danger, fontWeight: "800", fontSize: 13 }}>SYNC ERROR</Text>
      </View>
      <Text style={[styles.errorTitle, { color: theme.text }]}>Cannot reach your salon app</Text>
      <Text style={{ color: theme.muted, textAlign: "center", marginTop: 8, lineHeight: 20 }}>
        {message}
      </Text>
      <Text style={{ color: theme.muted, fontSize: 12, textAlign: "center", marginTop: 14 }}>
        API {apiMeta.baseUrl}
        {"\n"}
        Slug {apiMeta.slug || "(missing)"}
      </Text>
      {onRetry ? (
        <PrimaryButton label="Retry sync" onPress={onRetry} style={{ marginTop: 18, minWidth: 160 }} />
      ) : null}
    </Center>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: React.ReactNode;
}) {
  const { theme } = useApp();
  return (
    <Card style={{ alignItems: "center", paddingVertical: 28 }}>
      <Text style={{ fontSize: 17, fontWeight: "700", color: theme.text, textAlign: "center" }}>
        {title}
      </Text>
      {body ? (
        <Text
          style={{
            color: theme.muted,
            textAlign: "center",
            marginTop: 8,
            lineHeight: 20,
            fontSize: 14,
          }}
        >
          {body}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: 16, width: "100%" }}>{action}</View> : null}
    </Card>
  );
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: React.ReactNode;
  style?: ViewStyle;
  onPress?: () => void;
}) {
  const { theme } = useApp();
  const body = (
    <View
      style={[
        styles.card,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          shadowColor: theme.text,
        },
        style,
      ]}
    >
      {children}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ opacity: pressed ? 0.92 : 1 }]}>
      {body}
    </Pressable>
  );
}

export function HeroBanner({
  brand,
  title,
  subtitle,
  logoSource,
  logoAspectRatio = DEFAULT_BRAND_LOGO_ASPECT,
}: {
  brand: string;
  title: string;
  subtitle?: string;
  logoSource?: ImageSourcePropType | null;
  /** Width / height of the logo artwork (default Hair and Care asset). */
  logoAspectRatio?: number;
}) {
  const { theme } = useApp();
  const { width: windowWidth } = useWindowDimensions();

  if (logoSource) {
    // Medium landscape card: full logo via contain, never a tall zoomed crop.
    const contentWidth = Math.max(0, windowWidth - space.lg * 2);
    const naturalHeight = contentWidth / logoAspectRatio;
    const bannerHeight = Math.min(HERO_LOGO_MAX_HEIGHT, Math.round(naturalHeight));

    return (
      <View style={styles.heroLogoOuter}>
        <View style={[styles.heroLogoWrap, { height: bannerHeight }]}>
          <Image
            source={logoSource}
            style={styles.heroLogo}
            resizeMode="contain"
            accessibilityLabel={brand || title}
          />
        </View>
        {subtitle ? (
          <Text style={[styles.heroLogoSub, { color: theme.muted, backgroundColor: theme.card }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
    );
  }
  return (
    <View
      style={[
        styles.hero,
        {
          backgroundColor: theme.primary,
        },
      ]}
    >
      <View style={styles.heroGlow} />
      <Text style={styles.heroBrand}>{brand}</Text>
      <Text style={styles.heroTitle}>{title}</Text>
      {subtitle ? <Text style={styles.heroSub}>{subtitle}</Text> : null}
    </View>
  );
}

export function SectionHeader({
  title,
  actionLabel,
  onAction,
}: {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { theme } = useApp();
  return (
    <View style={styles.sectionRow}>
      <Text style={[styles.sectionTitle, { color: theme.text }]}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={{ color: theme.primary, fontWeight: "700", fontSize: 13 }}>
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Title({ children }: { children: React.ReactNode }) {
  const { theme } = useApp();
  return <Text style={[styles.title, { color: theme.text }]}>{children}</Text>;
}

export function Muted({ children, center }: { children: React.ReactNode; center?: boolean }) {
  const { theme } = useApp();
  return (
    <Text
      style={{
        color: theme.muted,
        fontSize: 14,
        lineHeight: 20,
        textAlign: center ? "center" : "left",
      }}
    >
      {children}
    </Text>
  );
}

export function StatusPill({
  label,
  tone = "neutral",
}: {
  label: string;
  tone?: BookingStatusTone;
}) {
  const { theme } = useApp();
  const map = {
    ok: { bg: `${theme.success}18`, fg: theme.success },
    warn: { bg: `${theme.warning}18`, fg: theme.warning },
    bad: { bg: `${theme.danger}18`, fg: theme.danger },
    neutral: { bg: theme.bgSoft, fg: theme.muted },
  }[tone];
  return (
    <View style={[styles.pill, { backgroundColor: map.bg }]}>
      <Text style={{ color: map.fg, fontWeight: "700", fontSize: 11 }}>{label}</Text>
    </View>
  );
}

export function Avatar({
  label,
  size = 44,
  color,
}: {
  label: string;
  size?: number;
  color?: string;
}) {
  const { theme } = useApp();
  const bg = color || theme.primary;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: `${bg}22`,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ color: bg, fontWeight: "800", fontSize: size * 0.34 }}>{label}</Text>
    </View>
  );
}

export function MenuRow({
  title,
  subtitle,
  onPress,
  trailing,
}: {
  title: string;
  subtitle?: string;
  onPress?: () => void;
  trailing?: string;
}) {
  const { theme } = useApp();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.menuRow,
        {
          backgroundColor: theme.card,
          borderColor: theme.border,
          opacity: pressed ? 0.9 : 1,
        },
      ]}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: theme.text, fontWeight: "700", fontSize: 15 }}>{title}</Text>
        {subtitle ? (
          <Text style={{ color: theme.muted, fontSize: 13 }}>{subtitle}</Text>
        ) : null}
      </View>
      <Text style={{ color: theme.muted, fontSize: 18 }}>{trailing || "›"}</Text>
    </Pressable>
  );
}

export const PrimaryButton = forwardRef<
  React.ElementRef<typeof Pressable>,
  {
    label: string;
    onPress?: () => void;
    disabled?: boolean;
    style?: ViewStyle;
  }
>(function PrimaryButton({ label, onPress, disabled, style }, ref) {
  const { theme } = useApp();
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btn,
        {
          backgroundColor: theme.primary,
          opacity: disabled ? 0.45 : pressed ? 0.9 : 1,
        },
        style,
      ]}
    >
      <Text style={styles.btnText} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
});

/** Global success / info banner — works on web + native (Alert is weak on web). */
export function AppFlashBanner() {
  const { flash, clearFlash, theme } = useApp();
  const insets = useSafeAreaInsets();
  if (!flash) return null;
  const tone = flash.tone || "success";
  const bg =
    tone === "danger"
      ? theme.danger
      : tone === "info"
        ? theme.primary
        : theme.success;
  return (
    <Pressable
      onPress={clearFlash}
      style={{
        position: "absolute",
        left: 12,
        right: 12,
        top: Math.max(insets.top, 12) + 8,
        zIndex: 1000,
        backgroundColor: bg,
        borderRadius: radius.lg,
        paddingVertical: 12,
        paddingHorizontal: 14,
        gap: 2,
        shadowColor: "#000",
        shadowOpacity: 0.18,
        shadowRadius: 10,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      }}
      accessibilityRole="alert"
    >
      <Text style={{ color: "#fff", fontWeight: "800", fontSize: 15 }}>
        {flash.title}
      </Text>
      {flash.body ? (
        <Text style={{ color: "#fff", opacity: 0.95, fontSize: 13, lineHeight: 18 }}>
          {flash.body}
        </Text>
      ) : null}
      <Text style={{ color: "#fff", opacity: 0.8, fontSize: 11, marginTop: 4 }}>
        Tap to dismiss
      </Text>
    </Pressable>
  );
}

export const OutlineButton = forwardRef<
  React.ElementRef<typeof Pressable>,
  {
    label: string;
    onPress?: () => void;
    disabled?: boolean;
    style?: ViewStyle;
  }
>(function OutlineButton({ label, onPress, disabled, style }, ref) {
  const { theme } = useApp();
  return (
    <Pressable
      ref={ref}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.btnOutline,
        {
          borderColor: theme.primary,
          backgroundColor: pressed ? `${theme.primary}10` : "transparent",
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      <Text style={{ color: theme.primary, fontWeight: "700" }}>{label}</Text>
    </Pressable>
  );
});

export function Field({
  label,
  hint,
  ...props
}: { label: string; hint?: string } & TextInputProps) {
  const { theme } = useApp();
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}>{label}</Text>
      <TextInput
        placeholderTextColor={`${theme.muted}99`}
        {...props}
        style={[
          styles.input,
          {
            borderColor: theme.border,
            color: theme.text,
            backgroundColor: theme.card,
          },
          props.style,
        ]}
      />
      {hint ? <Text style={{ color: theme.muted, fontSize: 11 }}>{hint}</Text> : null}
    </View>
  );
}

export function Chip({
  label,
  active,
  onPress,
  sublabel,
  disabled,
  booked,
}: {
  label: string;
  active?: boolean;
  onPress?: () => void;
  sublabel?: string;
  disabled?: boolean;
  /** Visual “already taken” state for booking slots */
  booked?: boolean;
}) {
  const { theme } = useApp();
  const isBooked = Boolean(booked || disabled);
  return (
    <Pressable
      onPress={isBooked ? undefined : onPress}
      disabled={isBooked}
      style={[
        styles.chip,
        {
          backgroundColor: active
            ? theme.primary
            : isBooked
              ? theme.border
              : theme.card,
          borderColor: active
            ? theme.primary
            : isBooked
              ? theme.muted
              : theme.border,
          opacity: isBooked && !active ? 0.72 : 1,
        },
      ]}
    >
      <Text
        style={{
          color: active ? "#fff" : isBooked ? theme.muted : theme.text,
          fontWeight: "700",
          fontSize: 13,
          textDecorationLine: isBooked ? "line-through" : "none",
        }}
      >
        {label}
      </Text>
      {sublabel || isBooked ? (
        <Text
          style={{
            color: active ? "rgba(255,255,255,0.85)" : theme.muted,
            fontSize: 11,
            marginTop: 2,
            fontWeight: isBooked ? "700" : "500",
          }}
        >
          {isBooked ? sublabel || "Booked" : sublabel}
        </Text>
      ) : null}
    </Pressable>
  );
}


const styles = StyleSheet.create({
  page: { gap: 14 },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  card: {
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: space.md,
    gap: 6,
    shadowOpacity: 0.04,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 1,
  },
  hero: {
    borderRadius: radius.xl,
    padding: space.lg,
    paddingVertical: 26,
    overflow: "hidden",
    minHeight: 150,
    justifyContent: "flex-end",
  },
  heroLogoOuter: {
    width: "100%",
    gap: 0,
  },
  heroLogoWrap: {
    width: "100%",
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#4A0A12",
    alignItems: "center",
    justifyContent: "center",
  },
  heroLogo: {
    width: "100%",
    height: "100%",
  },
  heroLogoSub: {
    marginTop: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "600",
    textAlign: "center",
  },
  heroGlow: {
    position: "absolute",
    right: -40,
    top: -40,
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  heroBrand: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 12,
    fontWeight: "800",
    letterSpacing: 1.4,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  heroTitle: {
    color: "#fff",
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: -0.4,
  },
  heroSub: {
    color: "rgba(255,255,255,0.88)",
    marginTop: 8,
    fontSize: 14,
    lineHeight: 20,
  },
  sectionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  sectionTitle: { fontSize: 17, fontWeight: "800" },
  title: { fontSize: 26, fontWeight: "800", letterSpacing: -0.3 },
  btn: {
    paddingVertical: 15,
    paddingHorizontal: 12,
    borderRadius: radius.md,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 50,
  },
  btnText: {
    color: "#fff",
    fontWeight: "800",
    fontSize: 15,
    textAlign: "center",
  },
  btnOutline: {
    paddingVertical: 14,
    borderRadius: radius.md,
    alignItems: "center",
    borderWidth: 1.5,
  },
  input: {
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  errorTitle: { fontSize: 18, fontWeight: "800", marginTop: 14, textAlign: "center" },
  errorBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    alignSelf: "flex-start",
  },
  menuRow: {
    borderWidth: 1,
    borderRadius: radius.lg,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
});
