import { Text } from "react-native";
import { router } from "expo-router";
import { useApp } from "../src/context/AppContext";
import { Muted, OutlineButton, PrimaryButton, Screen } from "../src/components/ui";

/**
 * Secure placeholder — do not allow PIN reset by phone/email alone
 * until SMS or email verification is implemented.
 */
export default function ForgotPinScreen() {
  const { theme, bundle } = useApp();
  const salonName =
    bundle?.config.settings.branding.appName ||
    bundle?.config.settings.branding.salonDisplayName ||
    "the salon";
  const support =
    bundle?.config.settings.branding.supportPhone ||
    bundle?.config.settings.branding.whatsappNumber ||
    null;

  return (
    <Screen>
      <Text style={{ fontSize: 26, fontWeight: "900", color: theme.text, letterSpacing: -0.4 }}>
        Account recovery
      </Text>
      <Muted>
        Secure PIN reset is not available yet. We will not reset your PIN just because someone
        knows your phone number or email — that would be unsafe.
      </Muted>
      <Muted>
        Coming next: verified SMS or email recovery. Until then, contact {salonName}
        {support ? ` (${support})` : ""} if you are locked out, or try logging in again if you
        remember your PIN.
      </Muted>

      <PrimaryButton label="Back to login" onPress={() => router.replace("/pin-login")} />
      <OutlineButton label="Create a new account" onPress={() => router.replace("/onboarding")} />
    </Screen>
  );
}
