import { useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { useApp } from "../context/AppContext";
import { radius, space } from "../theme";

export function PinField({
  label,
  value,
  onChangeText,
  hint,
  autoFocus,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  hint?: string;
  autoFocus?: boolean;
}) {
  const { theme } = useApp();
  const [visible, setVisible] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text style={{ fontWeight: "700", color: theme.text, fontSize: 13 }}>
          {label}
        </Text>
        <Pressable onPress={() => setVisible((v) => !v)} hitSlop={8}>
          <Text style={{ color: theme.primary, fontWeight: "800", fontSize: 12 }}>
            {visible ? "Hide" : "Show"}
          </Text>
        </Pressable>
      </View>
      <TextInput
        value={value}
        onChangeText={(t) => onChangeText(t.replace(/\D/g, "").slice(0, 6))}
        keyboardType="number-pad"
        secureTextEntry={!visible}
        maxLength={6}
        autoFocus={autoFocus}
        placeholder="••••••"
        placeholderTextColor={theme.muted}
        accessibilityLabel={label}
        style={{
          borderWidth: 1,
          borderColor: theme.border,
          backgroundColor: theme.card,
          color: theme.text,
          borderRadius: radius.md,
          paddingHorizontal: space.md,
          paddingVertical: 14,
          fontSize: 22,
          fontWeight: "800",
          letterSpacing: 8,
          textAlign: "center",
        }}
      />
      {hint ? (
        <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "600" }}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}
