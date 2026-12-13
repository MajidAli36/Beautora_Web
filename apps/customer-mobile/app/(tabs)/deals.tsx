import { Image, Text, View } from "react-native";
import { useApp } from "../../src/context/AppContext";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Muted,
  Screen,
} from "../../src/components/ui";
import { formatMoney } from "../../src/lib/format";

export default function DealsScreen() {
  const { ready, syncing, error, bundle, theme, refresh } = useApp();

  if (!ready) return <LoadingState label="Loading deals…" />;
  if (error && !bundle) return <ErrorState message={error} onRetry={() => void refresh()} />;
  if (!bundle) return null;

  const deals = bundle.deals;

  return (
    <Screen onRefresh={() => void refresh()} refreshing={syncing}>
      <Text style={{ fontSize: 26, fontWeight: "800", color: theme.text, letterSpacing: -0.3 }}>
        Deals
      </Text>
      <Muted>Exclusive offers published from your salon’s customer app.</Muted>

      {deals.length === 0 ? (
        <EmptyState
          title="No deals yet"
          body="When your salon publishes a deal in the App dashboard, it shows up here."
        />
      ) : (
        deals.map((d) => (
          <Card key={d.id} style={{ padding: 0, overflow: "hidden" }}>
            {d.imageUrl ? (
              <Image source={{ uri: d.imageUrl }} style={{ width: "100%", height: 160 }} />
            ) : (
              <View
                style={{
                  height: 88,
                  backgroundColor: `${theme.primary}12`,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: theme.primary, fontWeight: "900", fontSize: 18 }}>
                  DEAL
                </Text>
              </View>
            )}
            <View style={{ padding: 14, gap: 6 }}>
              <Text style={{ fontWeight: "800", fontSize: 17, color: theme.text }}>
                {d.title}
              </Text>
              {d.discountPercent != null ? (
                <Text style={{ color: theme.primary, fontWeight: "900", fontSize: 22 }}>
                  {d.discountPercent}% off
                </Text>
              ) : d.discountAmount != null ? (
                <Text style={{ color: theme.primary, fontWeight: "900", fontSize: 22 }}>
                  Save {formatMoney(d.discountAmount)}
                </Text>
              ) : null}
              {d.description ? <Muted>{d.description}</Muted> : null}
              {(d.ratingCount ?? 0) > 0 ? (
                <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "700" }}>
                  ★ {Number(d.avgRating ?? 0).toFixed(1)} ({d.ratingCount})
                </Text>
              ) : null}
              {d.endsAt ? (
                <Text style={{ color: theme.muted, fontSize: 12, marginTop: 2 }}>
                  Ends {new Date(d.endsAt).toLocaleDateString()}
                </Text>
              ) : null}
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}
