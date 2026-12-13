import { useState } from "react";
import { Pressable, Text } from "react-native";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useApp } from "../src/context/AppContext";
import { Field, Muted, PrimaryButton, Screen } from "../src/components/ui";
import { PinField } from "../src/components/PinField";
import { AuthBrandBanner } from "../src/components/AuthBrandBanner";

export default function PinLoginScreen() {
  const { theme, profile, loginWithPin, bundle } = useApp();
  const [identifier, setIdentifier] = useState(
    profile.phone || profile.email || ""
  );
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const salonName =
    bundle?.config.settings.branding.appName ||
    bundle?.config.settings.branding.salonDisplayName ||
    "Hair and Care";

  async function submit() {
    setErr(null);
    if (!identifier.trim()) {
      setErr("Enter your phone number or email.");
      return;
    }
    if (!/^\d{6}$/.test(pin)) {
      setErr("PIN must be exactly 6 digits.");
      return;
    }
    setBusy(true);
    try {
      await loginWithPin(identifier.trim(), pin);
      // Theme is only for first-time register — login always opens the app.
      router.replace("/(tabs)");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not unlock");
      setPin("");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <StatusBar style="light" />
      <AuthBrandBanner />
      <Text style={{ fontSize: 26, fontWeight: "900", color: theme.text, letterSpacing: -0.4 }}>
        Log in
      </Text>
      <Muted>
        Unlock {salonName} with your phone or email and your 6-digit PIN.
      </Muted>

      <Field
        label="Phone or email"
        value={identifier}
        onChangeText={setIdentifier}
        autoCapitalize="none"
        keyboardType="email-address"
      />
      <PinField label="6-digit PIN" value={pin} onChangeText={setPin} autoFocus />

      <PrimaryButton
        label={busy ? "Checking…" : "Unlock"}
        disabled={busy || pin.length < 6}
        onPress={() => void submit()}
      />

      <Pressable onPress={() => router.push("/forgot-pin")} style={{ paddingVertical: 8 }}>
        <Text style={{ color: theme.primary, fontWeight: "800", textAlign: "center" }}>
          Forgot PIN?
        </Text>
      </Pressable>

      <Pressable onPress={() => router.replace("/onboarding")} style={{ paddingVertical: 8 }}>
        <Text style={{ color: theme.muted, fontWeight: "700", textAlign: "center" }}>
          New here? Create an account
        </Text>
      </Pressable>

      {err ? <Text style={{ color: theme.danger, fontWeight: "700" }}>{err}</Text> : null}
    </Screen>
  );
}
