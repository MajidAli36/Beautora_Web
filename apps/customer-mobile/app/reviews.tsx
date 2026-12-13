import { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useApp } from "../src/context/AppContext";
import { fetchRecentPublishedReviews } from "../src/api/client";
import type { PublishedReviewRow } from "../src/api/types";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Muted,
  Screen,
} from "../src/components/ui";
import { targetTypeLabel } from "../src/lib/review-labels";

export default function ReviewsScreen() {
  const { ready, theme, syncing, refresh } = useApp();
  const [reviews, setReviews] = useState<PublishedReviewRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchRecentPublishedReviews();
      setReviews(res.reviews || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load reviews");
      setReviews([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!ready) return <LoadingState label="Loading reviews…" />;
  if (error && !reviews.length) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  return (
    <Screen
      onRefresh={async () => {
        await refresh();
        await load();
      }}
      refreshing={syncing || loading}
      bottomPad={28}
    >
      <Text style={{ fontSize: 26, fontWeight: "800", color: theme.text, letterSpacing: -0.3 }}>
        Reviews
      </Text>
      <Muted>
        Ratings from customers for services and products used at the salon.
      </Muted>

      {loading && !reviews.length ? (
        <LoadingState label="Loading…" />
      ) : reviews.length === 0 ? (
        <EmptyState
          title="No reviews yet"
          body="After a visit, customers can rate services from the app. Published reviews appear here."
        />
      ) : (
        reviews.map((r) => (
          <Card key={r.id} style={{ gap: 6 }}>
            <View
              style={{
                flexDirection: "row",
                justifyContent: "space-between",
                gap: 8,
                alignItems: "flex-start",
              }}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ fontWeight: "800", color: theme.text, fontSize: 16 }}>
                  {r.targetName || "Visit item"}
                </Text>
                <Text
                  style={{
                    color: theme.muted,
                    fontSize: 12,
                    fontWeight: "700",
                    marginTop: 2,
                  }}
                >
                  {targetTypeLabel(r.targetType)}
                </Text>
              </View>
              <Text style={{ color: theme.accent, fontWeight: "900" }}>
                {"★".repeat(r.rating)}
                <Text style={{ color: theme.border }}>
                  {"☆".repeat(Math.max(0, 5 - r.rating))}
                </Text>
              </Text>
            </View>
            {r.comment ? (
              <Text style={{ color: theme.text, lineHeight: 20 }}>{r.comment}</Text>
            ) : null}
            <Muted>
              {r.reviewerName || "Customer"} ·{" "}
              {new Date(r.createdAt).toLocaleDateString()}
            </Muted>
          </Card>
        ))
      )}
    </Screen>
  );
}
