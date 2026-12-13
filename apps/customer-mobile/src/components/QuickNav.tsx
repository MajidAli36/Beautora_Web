import { router, type Href } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { useApp } from "../context/AppContext";

type NavItem = {
  label: string;
  href: Href;
  feature?: "products" | "deals" | "rewards";
};

const ITEMS: NavItem[] = [
  { label: "Home", href: "/(tabs)" },
  { label: "Book", href: "/book" },
  { label: "Products", href: "/(tabs)/products" as Href, feature: "products" },
  { label: "Deals", href: "/(tabs)/deals" as Href, feature: "deals" },
  { label: "Rewards", href: "/(tabs)/rewards" as Href, feature: "rewards" },
  { label: "More", href: "/(tabs)/more" },
];

/** In-page shortcuts so stack screens (no tab bar) can reach main tabs. */
export function QuickNav({ active }: { active?: string }) {
  const { theme, bundle } = useApp();
  const features = bundle?.config.settings.features ?? {};
  const items = ITEMS.filter((item) => {
    if (item.feature === "products") return Boolean(features.product_catalog);
    if (item.feature === "deals") {
      return Boolean(features.deals) || (bundle?.deals.length ?? 0) > 0;
    }
    if (item.feature === "rewards") {
      return Boolean(features.loyalty || features.leaderboard);
    }
    return true;
  });

  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: 8,
      }}
    >
      {items.map((item) => {
        const isActive = active?.toLowerCase() === item.label.toLowerCase();
        return (
          <Pressable
            key={item.label}
            onPress={() =>
              item.label === "Home"
                ? router.replace(item.href)
                : router.push(item.href)
            }
            style={{
              paddingHorizontal: 12,
              paddingVertical: 8,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: isActive ? theme.primary : theme.border,
              backgroundColor: isActive ? `${theme.primary}14` : theme.card,
            }}
          >
            <Text
              style={{
                fontWeight: "800",
                fontSize: 12,
                color: isActive ? theme.primary : theme.text,
              }}
            >
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
