import { useMemo, useState } from "react";
import { Alert, Pressable, Share, Text, View } from "react-native";
import { useApp } from "../src/context/AppContext";
import {
  Card,
  ErrorState,
  LoadingState,
  Muted,
  PrimaryButton,
  Screen,
} from "../src/components/ui";
import { REFERRAL_BONUS_POINTS } from "../src/lib/referral";

export default function InviteFriendsScreen() {
  const { ready, theme, profile, bundle, error, refresh } = useApp();
  const [busy, setBusy] = useState(false);

  const code = useMemo(() => {
    return (profile.userCode || profile.username || "").trim().toUpperCase();
  }, [profile.userCode, profile.username]);

  const salonName =
    bundle?.config.settings.branding.appName ||
    bundle?.config.settings.branding.salonDisplayName ||
    "Hair and Care";

  if (!ready) return <LoadingState label="Loading…" />;
  if (error && !bundle) {
    return <ErrorState message={error} onRetry={() => void refresh()} />;
  }

  async function shareInvite() {
    if (!code) {
      Alert.alert(
        "Code not ready",
        "Your member code is still syncing. Open Rewards, pull to refresh, then try again."
      );
      return;
    }
    setBusy(true);
    try {
      const message = `Join me at ${salonName}! Use my invite code ${code} when you register in the app — we both earn bonus points.`;
      await Share.share({ message, title: `Invite to ${salonName}` });
    } catch {
      /* user cancelled */
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={{ fontSize: 26, fontWeight: "900", color: theme.text, letterSpacing: -0.4 }}>
        Invite friends
      </Text>
      <Muted>
        Share your member code. When a friend registers with it, you earn +{REFERRAL_BONUS_POINTS}{" "}
        points and they get a welcome invite bonus too.
      </Muted>

      <Card>
        <Text style={{ fontSize: 12, fontWeight: "700", color: theme.muted }}>
          Your invite code
        </Text>
        <Text
          style={{
            marginTop: 6,
            fontSize: 28,
            fontWeight: "900",
            letterSpacing: 1.2,
            color: theme.primary,
          }}
        >
          {code || "—"}
        </Text>
        <Muted>
          {profile.firstName
            ? `${profile.firstName}, friends enter this on Create account.`
            : "Friends enter this on Create account → Invite code."}
        </Muted>
      </Card>

      <PrimaryButton
        label={busy ? "Opening share…" : "Share invite"}
        disabled={busy || !code}
        onPress={() => void shareInvite()}
      />

      <Pressable onPress={() => void refresh()} style={{ paddingVertical: 10 }}>
        <Text style={{ color: theme.primary, fontWeight: "800", textAlign: "center" }}>
          Refresh my code
        </Text>
      </Pressable>

      <Card>
        <Text style={{ fontWeight: "800", color: theme.text }}>How it works</Text>
        <Muted>
          1. Share your code{"\n"}
          2. Friend registers in the {salonName} app{"\n"}
          3. They paste your code under Invite code{"\n"}
          4. Points land on both Virtual Cards
        </Muted>
      </Card>
    </Screen>
  );
}
