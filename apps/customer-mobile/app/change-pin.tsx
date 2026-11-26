import { useState } from "react";
import { Text } from "react-native";
import { router } from "expo-router";
import { useApp } from "../src/context/AppContext";
import { Muted, PrimaryButton, Screen } from "../src/components/ui";
import { PinField } from "../src/components/PinField";

export default function ChangePinScreen() {
  const { theme, changePin } = useApp();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  async function submit() {
    setErr(null);
    setOk(false);
    if (!/^\d{6}$/.test(current) || !/^\d{6}$/.test(next)) {
      setErr("PIN must be exactly 6 digits.");
      return;
    }
    if (next !== confirm) {
      setErr("New PINs do not match.");
      return;
    }
    setBusy(true);
    try {
      await changePin(current, next, confirm);
      setOk(true);
      setCurrent("");
      setNext("");
      setConfirm("");
      setTimeout(() => router.back(), 800);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not change PIN");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <Text style={{ fontSize: 26, fontWeight: "900", color: theme.text, letterSpacing: -0.4 }}>
        Change PIN
      </Text>
      <Muted>
        Enter your current PIN, then choose a new 6-digit PIN. Other devices will need to log
        in again.
      </Muted>

      <PinField label="Current PIN" value={current} onChangeText={setCurrent} autoFocus />
      <PinField label="New PIN" value={next} onChangeText={setNext} />
      <PinField label="Confirm new PIN" value={confirm} onChangeText={setConfirm} />

      <PrimaryButton
        label={busy ? "Saving…" : "Update PIN"}
        disabled={busy}
        onPress={() => void submit()}
      />
      {ok ? (
        <Text style={{ color: theme.primary, fontWeight: "800" }}>PIN updated.</Text>
      ) : null}
      {err ? <Text style={{ color: theme.danger, fontWeight: "700" }}>{err}</Text> : null}
    </Screen>
  );
}
