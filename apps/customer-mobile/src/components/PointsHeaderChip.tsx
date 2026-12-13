import { Pressable, Text, View } from "react-native";
import { router, type Href } from "expo-router";
import { useApp } from "../context/AppContext";

/** Compact points pill for tab / stack headers. */
export function PointsHeaderChip() {
  const { theme, loyalty, bundle } = useApp();
  const loyaltyOn = Boolean(bundle?.config.settings.features.loyalty);
  if (!loyaltyOn) return null;

  const balance = loyalty?.balance;
  const label = balance == null ? "—" : String(balance);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label} loyalty points`}
      onPress={() => router.push("/(tabs)/rewards" as Href)}
      style={{
        marginRight: 12,
        paddingHorizontal: 10,
        paddingVertical: 6,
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
        {label} pts
      </Text>
    </Pressable>
  );
}
