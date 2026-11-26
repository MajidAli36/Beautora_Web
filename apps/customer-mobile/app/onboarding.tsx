import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../src/context/AppContext";
import {
  Field,
  Muted,
  PrimaryButton,
  Screen,
} from "../src/components/ui";
import { PinField } from "../src/components/PinField";
import { THEME_PRESETS, type ThemePresetId } from "../src/theme/presets";
import { radius, space } from "../src/theme";
import {
  DEFAULT_BRAND_LOGO,
  DEFAULT_BRAND_LOGO_ASPECT,
} from "../src/brand/defaults";

type Step = "register" | "theme";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function OnboardingScreen() {
  const {
    theme,
    profile,
    preferences,
    setThemeId,
    registerAccount,
    bundle,
  } = useApp();

  const startStep: Step =
    preferences.onboardingComplete && preferences.pinSet && !preferences.themeSelected
      ? "theme"
      : "register";
  const [step, setStep] = useState<Step>(startStep);
  const [fullName, setFullName] = useState(
    [profile.firstName, profile.lastName].filter(Boolean).join(" ")
  );
  const [countryCode, setCountryCode] = useState("+92");
  const [phoneLocal, setPhoneLocal] = useState(
    profile.phone.replace(/^\+?92/, "").replace(/\D/g, "")
  );
  const [email, setEmail] = useState(profile.email);
  const [pin, setPin] = useState("");
  const [pinConfirm, setPinConfirm] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [picked, setPicked] = useState<ThemePresetId>(preferences.themeId || "salon");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pointsNote, setPointsNote] = useState<string | null>(null);

  useEffect(() => {
    if (
      preferences.onboardingComplete &&
      preferences.pinSet &&
      !preferences.themeSelected
    ) {
      setStep("theme");
    }
  }, [
    preferences.onboardingComplete,
    preferences.pinSet,
    preferences.themeSelected,
  ]);

  const salonName =
    bundle?.config.settings.branding.appName ||
    bundle?.config.settings.branding.salonDisplayName ||
    "Hair and Care Salon";

  const brandPrimary = bundle?.config.settings.branding.primaryColor;
  const brandAccent = bundle?.config.settings.branding.accentColor;

  const previewPresets = useMemo(
    () =>
      THEME_PRESETS.map((p) =>
        p.id === "salon"
          ? {
              ...p,
              primary: brandPrimary || p.primary,
              accent: brandAccent || p.accent,
            }
          : p
      ),
    [brandAccent, brandPrimary]
  );

  function validateLocal(): string | null {
    if (!fullName.trim() || fullName.trim().length < 2) {
      return "Full name is required.";
    }
    const digits = phoneLocal.replace(/\D/g, "");
    if (digits.length < 10) {
      return "Enter a valid phone number (at least 10 digits).";
    }
    if (!EMAIL_RE.test(email.trim())) {
      return "Enter a valid email address.";
    }
    if (!/^\d{6}$/.test(pin)) {
      return "PIN must be exactly 6 digits.";
    }
    if (pin !== pinConfirm) {
      return "PINs do not match.";
    }
    return null;
  }

  async function saveRegister() {
    setErr(null);
    const localErr = validateLocal();
    if (localErr) {
      setErr(localErr);
      return;
    }
    setBusy(true);
    try {
      const cc = countryCode.trim().startsWith("+")
        ? countryCode.trim()
        : `+${countryCode.trim()}`;
      const phone = `${cc}${phoneLocal.replace(/\D/g, "")}`;
      const outcome = await registerAccount({
        fullName: fullName.trim(),
        phone,
        email: email.trim(),
        pin,
        confirmPin: pinConfirm,
        referralCode: inviteCode.trim() || undefined,
      });
      const bits: string[] = [];
      if (outcome.welcomePoints > 0) {
        bits.push(`Welcome bonus: +${outcome.welcomePoints} points`);
      }
      if (outcome.referralApplied) {
        bits.push("Invite code applied — bonus points added");
      }
      setPointsNote(bits.length ? bits.join(" · ") : null);
      setStep("theme");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not register");
    } finally {
      setBusy(false);
    }
  }

  async function finishTheme() {
    setBusy(true);
    setErr(null);
    try {
      await setThemeId(picked, true);
      router.replace("/(tabs)");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not save theme");
    } finally {
      setBusy(false);
    }
  }

  if (step === "theme") {
    return (
      <Screen>
        <Text style={{ fontSize: 26, fontWeight: "900", color: theme.text, letterSpacing: -0.4 }}>
          Choose your look
        </Text>
        <Muted>
          Pick a look once for {salonName}. Change it later anytime from More → Appearance.
        </Muted>
        {pointsNote ? (
          <Text style={{ color: theme.primary, fontWeight: "800", marginTop: 4 }}>
            {pointsNote}
          </Text>
        ) : null}

        <View style={{ gap: 12, marginTop: 8 }}>
          {previewPresets.map((p) => {
            const active = picked === p.id;
            return (
              <Pressable
                key={p.id}
                onPress={() => setPicked(p.id)}
                style={{
                  borderRadius: radius.lg,
                  borderWidth: active ? 2 : 1,
                  borderColor: active ? p.primary : theme.border,
                  backgroundColor: theme.card,
                  padding: space.md,
                  flexDirection: "row",
                  gap: 14,
                  alignItems: "center",
                }}
              >
                <View style={{ flexDirection: "row", gap: 6 }}>
                  <View
                    style={{
                      width: 28,
                      height: 44,
                      borderRadius: 10,
                      backgroundColor: p.primary,
                    }}
                  />
                  <View
                    style={{
                      width: 28,
                      height: 44,
                      borderRadius: 10,
                      backgroundColor: p.bg,
                      borderWidth: 1,
                      borderColor: p.border,
                    }}
                  />
                  <View
                    style={{
                      width: 28,
                      height: 44,
                      borderRadius: 10,
                      backgroundColor: p.accent,
                    }}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontWeight: "800", fontSize: 16, color: theme.text }}>
                    {p.name}
                  </Text>
                  <Muted>{p.description}</Muted>
                </View>
                {active ? (
                  <Text style={{ color: p.primary, fontWeight: "900" }}>✓</Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>

        <PrimaryButton
          label={busy ? "Saving…" : "Continue to app"}
          disabled={busy}
          onPress={() => void finishTheme()}
        />
        {err ? (
          <Text style={{ color: theme.danger, fontWeight: "700" }}>{err}</Text>
        ) : null}
      </Screen>
    );
  }

  return (
    <Screen>
      <View
        style={{
          alignSelf: "center",
          width: "72%",
          maxWidth: 280,
          borderRadius: radius.lg,
          overflow: "hidden",
          backgroundColor: "#4A0A12",
          marginBottom: 8,
        }}
      >
        <Image
          source={DEFAULT_BRAND_LOGO}
          style={{ width: "100%", aspectRatio: DEFAULT_BRAND_LOGO_ASPECT }}
          resizeMode="contain"
          accessibilityLabel="Hair and Care"
        />
      </View>
      <Text style={{ fontSize: 26, fontWeight: "900", color: theme.text, letterSpacing: -0.4 }}>
        Create account
      </Text>
      <Muted>
        Register for {salonName}. Your PIN unlocks the app — no SMS verification required
        right now.
      </Muted>

      <Field label="Full name" value={fullName} onChangeText={setFullName} />
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ width: 88 }}>
          <Field
            label="Code"
            keyboardType="phone-pad"
            value={countryCode}
            onChangeText={setCountryCode}
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label="Phone number"
            keyboardType="phone-pad"
            value={phoneLocal}
            onChangeText={setPhoneLocal}
            hint="Without country code"
          />
        </View>
      </View>
      <Field
        label="Email address"
        keyboardType="email-address"
        autoCapitalize="none"
        value={email}
        onChangeText={setEmail}
      />
      <PinField label="6-digit PIN" value={pin} onChangeText={setPin} hint="Exactly 6 digits" />
      <PinField label="Confirm PIN" value={pinConfirm} onChangeText={setPinConfirm} />
      <Field
        label="Invite code (optional)"
        value={inviteCode}
        onChangeText={setInviteCode}
        autoCapitalize="characters"
        hint="Friend’s member code — you both earn bonus points"
      />

      <PrimaryButton
        label={busy ? "Creating account…" : "Register"}
        disabled={busy}
        onPress={() => void saveRegister()}
      />
      {err ? <Text style={{ color: theme.danger, fontWeight: "700" }}>{err}</Text> : null}

      <Pressable onPress={() => router.push("/pin-login")} style={{ paddingVertical: 10 }}>
        <Text style={{ color: theme.primary, fontWeight: "800", textAlign: "center" }}>
          Already have an account? Log in
        </Text>
      </Pressable>

      <Text
        style={{
          marginTop: 18,
          marginBottom: 8,
          textAlign: "center",
          fontSize: 12,
          fontWeight: "600",
          color: "#8B6B5C",
          letterSpacing: 0.2,
        }}
      >
        Built by SyncOps
      </Text>
    </Screen>
  );
}
