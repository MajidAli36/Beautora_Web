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

export default function ProductsScreen() {
  const { ready, syncing, error, bundle, theme, refresh } = useApp();

  if (!ready) return <LoadingState label="Loading products…" />;
  if (error && !bundle) return <ErrorState message={error} onRetry={() => void refresh()} />;
  if (!bundle) return null;

  const products = bundle.products;

  return (
    <Screen onRefresh={() => void refresh()} refreshing={syncing}>
      <Text style={{ fontSize: 26, fontWeight: "800", color: theme.text, letterSpacing: -0.3 }}>
        Products
      </Text>
      <Muted>Retail products published from your salon’s customer app.</Muted>

      {products.length === 0 ? (
        <EmptyState
          title="No products listed"
          body="App products are separate from POS inventory. Publish them from the salon App dashboard."
        />
      ) : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
          {products.map((p) => (
            <Card
              key={p.id}
              style={{
                width: "48%",
                flexGrow: 1,
                minWidth: "46%",
                padding: 0,
                overflow: "hidden",
              }}
            >
              {p.imageUrl ? (
                <Image source={{ uri: p.imageUrl }} style={{ width: "100%", height: 120 }} />
              ) : (
                <View
                  style={{
                    height: 88,
                    backgroundColor: theme.bgSoft,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text style={{ color: theme.muted, fontWeight: "700" }}>Product</Text>
                </View>
              )}
              <View style={{ padding: 12, gap: 4 }}>
                <Text style={{ fontWeight: "800", color: theme.text }} numberOfLines={2}>
                  {p.name || p.title}
                </Text>
                <Text style={{ color: theme.primary, fontWeight: "900", fontSize: 16 }}>
                  {formatMoney(p.retail_price ?? p.price)}
                </Text>
                {(p.ratingCount ?? 0) > 0 ? (
                  <Text style={{ color: theme.muted, fontSize: 12, fontWeight: "700" }}>
                    ★ {Number(p.avgRating ?? 0).toFixed(1)} ({p.ratingCount})
                  </Text>
                ) : null}
                {p.description ? (
                  <Text style={{ color: theme.muted, fontSize: 12 }} numberOfLines={2}>
                    {p.description}
                  </Text>
                ) : null}
              </View>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
