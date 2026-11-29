import { useEffect } from "react";
import { Stack, useRouter, useSegments, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AppProvider, useApp } from "../src/context/AppContext";
import { AppFlashBanner, LoadingState } from "../src/components/ui";
import {
  addForegroundNotificationListener,
  addNotificationResponseListener,
} from "../src/notifications/push";

const TABS_HREF = "/(tabs)" as Href;
const NOTIFICATIONS_HREF = "/notifications" as Href;

function RootStack() {
  const {
    ready,
    theme,
    bundle,
    needsOnboarding,
    needsPinUnlock,
    isDark,
    showFlash,
  } = useApp();
  const title =
    bundle?.config.settings.branding.appName || "Hair and Care";
  const router = useRouter();
  const segments = useSegments();

  useEffect(() => {
    if (!ready) return;
    const root = String(segments[0] ?? "");
    const onOnboarding = root === "onboarding";
    const onPinLogin = root === "pin-login";
    const onForgotPin = root === "forgot-pin";

    // New users → register; returning without session → login
    if (needsOnboarding) {
      if (!onOnboarding && !onPinLogin && !onForgotPin) {
        router.replace("/onboarding");
      }
      return;
    }

    if (needsPinUnlock) {
      if (!onPinLogin && !onForgotPin) router.replace("/pin-login");
      return;
    }

    // Already logged in → app home
    if (onOnboarding || onPinLogin || onForgotPin) {
      router.replace(TABS_HREF);
    }
  }, [needsOnboarding, needsPinUnlock, ready, router, segments]);

  useEffect(() => {
    if (!ready || needsOnboarding || needsPinUnlock) return;
    const tapSub = addNotificationResponseListener(() => {
      router.push(NOTIFICATIONS_HREF);
    });
    const fgSub = addForegroundNotificationListener((titleText, body) => {
      showFlash({
        title: titleText || "Salon update",
        body: body || undefined,
        tone: "info",
      });
    });
    return () => {
      tapSub.remove();
      fgSub.remove();
    };
  }, [needsOnboarding, needsPinUnlock, ready, router, showFlash]);

  if (!ready) return <LoadingState label="Opening…" />;

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <AppFlashBanner />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.bg },
          headerTintColor: theme.primary,
          headerTitleStyle: { fontWeight: "700", color: theme.text },
          contentStyle: { backgroundColor: theme.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="onboarding"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen
          name="pin-login"
          options={{ headerShown: false, gestureEnabled: false }}
        />
        <Stack.Screen name="forgot-pin" options={{ title: "Forgot PIN" }} />
        <Stack.Screen name="change-pin" options={{ title: "Change PIN" }} />
        <Stack.Screen name="appearance" options={{ title: "Appearance" }} />
        <Stack.Screen name="notifications" options={{ title: "Notifications" }} />
        <Stack.Screen name="reels" options={{ title: "Reels", headerShown: false }} />
        <Stack.Screen name="bookings" options={{ title: "My bookings" }} />
        <Stack.Screen name="salons" options={{ title: "Our salons" }} />
        <Stack.Screen name="profile" options={{ title: "My profile" }} />
        <Stack.Screen name="invite" options={{ title: "Invite friends" }} />
        <Stack.Screen name="book" options={{ title: `Book · ${title}` }} />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AppProvider>
        <RootStack />
      </AppProvider>
    </SafeAreaProvider>
  );
}
