import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useApp } from "../../src/context/AppContext";
import { PointsHeaderChip } from "../../src/components/PointsHeaderChip";

export default function TabsLayout() {
  const { theme, bundle } = useApp();
  const insets = useSafeAreaInsets();
  const features = bundle?.config.settings.features ?? {};
  const brand = bundle?.config.settings.branding.appName || "Home";
  const bottom = Math.max(insets.bottom, Platform.OS === "android" ? 10 : 8);
  const showProducts = Boolean(features.product_catalog);
  const showDeals = Boolean(features.deals) || (bundle?.deals.length ?? 0) > 0;
  const headerRight = () => <PointsHeaderChip />;

  return (
    <Tabs
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: theme.bg },
        headerTintColor: theme.text,
        headerTitleStyle: { fontWeight: "800", color: theme.text },
        headerTitleAlign: "left",
        headerRight,
        headerStatusBarHeight: insets.top,
        sceneStyle: { backgroundColor: theme.bg },
        tabBarActiveTintColor: theme.primary,
        tabBarInactiveTintColor: theme.muted,
        tabBarLabelStyle: { fontSize: 11, fontWeight: "700", marginBottom: 2 },
        tabBarStyle: {
          backgroundColor: theme.card,
          borderTopColor: theme.border,
          height: 56 + bottom,
          paddingBottom: bottom,
          paddingTop: 6,
        },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: brand,
          tabBarLabel: "Home",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="home" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="products"
        options={{
          title: "Products",
          href: showProducts ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="pricetag" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="deals"
        options={{
          title: "Deals",
          href: showDeals ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="sparkles" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="shop"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="rewards"
        options={{
          title: "Rewards",
          href: features.loyalty || features.leaderboard ? undefined : null,
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="gift" size={size} color={color as string} />
          ),
        }}
      />
      <Tabs.Screen
        name="more"
        options={{
          title: "More",
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="menu" size={size} color={color as string} />
          ),
        }}
      />
    </Tabs>
  );
}
