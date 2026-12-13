import { useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { ReviewPromptRow } from "../api/types";
import { respondReviewPrompt } from "../api/client";
import { useApp } from "../context/AppContext";
import { targetTypeLabel } from "../lib/review-labels";

type Props = {
  prompt: ReviewPromptRow;
  onResolved: () => void;
};

export function ReviewPromptModal({ prompt, onResolved }: Props) {
  const { theme, sessionToken, showFlash } = useApp();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [comments, setComments] = useState<Record<string, string>>({});

  const items = useMemo(() => prompt.items || [], [prompt.items]);

  async function dismiss() {
    if (!sessionToken || busy) return;
    setBusy(true);
    try {
      await respondReviewPrompt(sessionToken, {
        promptId: prompt.id,
        action: "dismiss",
      });
      onResolved();
    } catch (e) {
      showFlash({
        title: "Could not dismiss",
        body: e instanceof Error ? e.message : "Try again",
        tone: "danger",
      });
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!sessionToken || busy) return;
    const payload = items
      .map((item) => {
        const key = `${item.targetType}:${item.targetId}`;
        const rating = ratings[key];
        if (!rating) return null;
        return {
          targetType: item.targetType,
          targetId: item.targetId,
          targetName: item.targetName,
          rating,
          comment: comments[key] || "",
        };
      })
      .filter(Boolean) as Array<{
      targetType: string;
      targetId: string;
      targetName: string;
      rating: number;
      comment: string;
    }>;

    if (!payload.length) {
      showFlash({
        title: "Pick a star rating",
        body: "Rate at least one service or product, or cancel.",
        tone: "info",
      });
      return;
    }

    setBusy(true);
    try {
      await respondReviewPrompt(sessionToken, {
        promptId: prompt.id,
        action: "submit",
        ratings: payload,
      });
      showFlash({
        title: "Thanks for your review",
        body: "Your feedback helps the salon improve.",
        tone: "success",
      });
      onResolved();
    } catch (e) {
      showFlash({
        title: "Could not save",
        body: e instanceof Error ? e.message : "Try again",
        tone: "danger",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible animationType="fade" transparent onRequestClose={() => void dismiss()}>
      <View style={[styles.backdrop, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
        <View
          style={[
            styles.card,
            {
              backgroundColor: theme.card,
              borderColor: theme.border,
            },
          ]}
        >
          <Text style={[styles.title, { color: theme.text }]}>How was your visit?</Text>
          <Text style={{ color: theme.muted, lineHeight: 20, marginTop: 4 }}>
            Rate the services from your latest visit. This stays on screen until you
            review or cancel.
          </Text>

          <ScrollView style={{ maxHeight: 360, marginTop: 14 }} contentContainerStyle={{ gap: 14 }}>
            {items.map((item) => {
              const key = `${item.targetType}:${item.targetId}`;
              const rating = ratings[key] || 0;
              return (
                <View
                  key={key}
                  style={{
                    borderWidth: 1,
                    borderColor: theme.border,
                    borderRadius: 14,
                    padding: 12,
                    gap: 8,
                    backgroundColor: theme.bgSoft,
                  }}
                >
                  <Text style={{ fontWeight: "800", color: theme.text }}>
                    {item.targetName}
                  </Text>
                  <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "700" }}>
                    {targetTypeLabel(item.targetType)}
                  </Text>
                  <View style={{ flexDirection: "row", gap: 6 }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Pressable
                        key={n}
                        onPress={() => setRatings((prev) => ({ ...prev, [key]: n }))}
                        hitSlop={4}
                      >
                        <Text
                          style={{
                            fontSize: 26,
                            color: n <= rating ? theme.accent : theme.border,
                          }}
                        >
                          ★
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={comments[key] || ""}
                    onChangeText={(t) =>
                      setComments((prev) => ({ ...prev, [key]: t }))
                    }
                    placeholder="Optional comment"
                    placeholderTextColor={theme.muted}
                    style={{
                      borderWidth: 1,
                      borderColor: theme.border,
                      borderRadius: 10,
                      paddingHorizontal: 10,
                      paddingVertical: 8,
                      color: theme.text,
                      backgroundColor: theme.card,
                    }}
                  />
                </View>
              );
            })}
          </ScrollView>

          <View style={{ flexDirection: "row", gap: 10, marginTop: 16 }}>
            <Pressable
              onPress={() => void dismiss()}
              disabled={busy}
              style={{
                flex: 1,
                paddingVertical: 14,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.border,
                alignItems: "center",
                opacity: busy ? 0.6 : 1,
              }}
            >
              <Text style={{ fontWeight: "800", color: theme.text }}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => void submit()}
              disabled={busy}
              style={{
                flex: 1,
                paddingVertical: 14,
                borderRadius: 12,
                backgroundColor: theme.primary,
                alignItems: "center",
                opacity: busy ? 0.6 : 1,
              }}
            >
              <Text style={{ fontWeight: "800", color: "#F7F0E8" }}>
                {busy ? "Saving…" : "Submit review"}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(42, 10, 14, 0.72)",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 18,
    maxWidth: 480,
    width: "100%",
    alignSelf: "center",
  },
  title: {
    fontSize: 22,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
});
