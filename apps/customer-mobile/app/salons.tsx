import { Linking, Text, View } from "react-native";
import { router } from "expo-router";
import { useApp } from "../src/context/AppContext";
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  Muted,
  OutlineButton,
  PrimaryButton,
  Screen,
} from "../src/components/ui";
import type {
  SalonBusinessHoursDay,
  SalonPaymentAccount,
  SalonRow,
} from "../src/api/types";

const ACCOUNT_TYPE_LABELS: Record<string, string> = {
  JAZZCASH: "JazzCash",
  EASYPAISA: "EasyPaisa",
  BANK: "Bank transfer",
  OTHER: "Other",
};

function formatClock(time: string): string {
  const [hRaw, mRaw] = time.slice(0, 5).split(":");
  let hour = Number(hRaw);
  const minute = Number(mRaw);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) return time.slice(0, 5);
  const suffix = hour >= 12 ? "PM" : "AM";
  hour = hour % 12;
  if (hour === 0) hour = 12;
  return `${hour}:${String(minute).padStart(2, "0")} ${suffix}`;
}

function hoursLine(day: SalonBusinessHoursDay): string {
  if (day.closed) return "Closed";
  return `${formatClock(day.open)} – ${formatClock(day.close)}`;
}

function PaymentAccounts({ accounts }: { accounts: SalonPaymentAccount[] }) {
  const { theme } = useApp();
  if (!accounts.length) return null;
  return (
    <View style={{ gap: 8, marginTop: 10 }}>
      <Text style={{ fontWeight: "800", color: theme.text, fontSize: 13 }}>
        Payment accounts
      </Text>
      {accounts.map((a) => (
        <View
          key={a.id}
          style={{
            borderWidth: 1,
            borderColor: theme.border,
            borderRadius: 12,
            padding: 10,
            backgroundColor: theme.bgSoft,
            gap: 2,
          }}
        >
          <Text style={{ fontWeight: "800", color: theme.text }}>
            {a.label}
            <Text style={{ fontWeight: "600", color: theme.muted }}>
              {" "}
              · {ACCOUNT_TYPE_LABELS[a.account_type] || a.account_type}
            </Text>
          </Text>
          {a.account_title ? <Muted>Title: {a.account_title}</Muted> : null}
          {a.bank_name ? <Muted>Bank: {a.bank_name}</Muted> : null}
          <Text style={{ fontWeight: "800", color: theme.primary, letterSpacing: 0.3 }}>
            {a.account_number}
          </Text>
          {a.extra_note ? <Muted>{a.extra_note}</Muted> : null}
        </View>
      ))}
    </View>
  );
}

function BusinessHours({ hours }: { hours: SalonBusinessHoursDay[] }) {
  const { theme } = useApp();
  if (!hours.length) return null;
  return (
    <View style={{ gap: 4, marginTop: 10 }}>
      <Text style={{ fontWeight: "800", color: theme.text, fontSize: 13 }}>Hours</Text>
      {hours.map((h) => (
        <View
          key={h.day}
          style={{ flexDirection: "row", justifyContent: "space-between", gap: 12 }}
        >
          <Muted>{h.label || h.day}</Muted>
          <Text style={{ color: theme.text, fontWeight: "600", fontSize: 13 }}>
            {hoursLine(h)}
          </Text>
        </View>
      ))}
    </View>
  );
}

function SalonCard({
  salon,
  canBook,
}: {
  salon: SalonRow;
  canBook: boolean;
}) {
  const { theme } = useApp();
  const hours = Array.isArray(salon.business_hours) ? salon.business_hours : [];
  const accounts = salon.payment_accounts ?? [];
  const wa = salon.whatsapp_phone?.replace(/[^\d]/g, "");

  return (
    <Card key={salon.id}>
      <View
        style={{
          width: 44,
          height: 44,
          borderRadius: 14,
          backgroundColor: `${theme.primary}14`,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 4,
        }}
      >
        <Text style={{ color: theme.primary, fontWeight: "900" }}>
          {salon.name.slice(0, 1).toUpperCase()}
        </Text>
      </View>
      <Text style={{ fontWeight: "800", fontSize: 18, color: theme.text }}>
        {salon.name}
      </Text>
      {salon.tagline ? <Muted>{salon.tagline}</Muted> : null}
      {salon.city ? <Muted>{salon.city}</Muted> : null}
      {salon.address ? <Muted>{salon.address}</Muted> : null}
      {salon.email ? <Muted>{salon.email}</Muted> : null}
      {salon.phone ? <Muted>Phone: {salon.phone}</Muted> : null}
      {salon.whatsapp_phone ? <Muted>WhatsApp: {salon.whatsapp_phone}</Muted> : null}

      <BusinessHours hours={hours} />

      {salon.arrival_notes?.trim() ? (
        <View style={{ marginTop: 10, gap: 4 }}>
          <Text style={{ fontWeight: "800", color: theme.text, fontSize: 13 }}>
            Before you arrive
          </Text>
          <Muted>{salon.arrival_notes.trim()}</Muted>
        </View>
      ) : null}

      <PaymentAccounts accounts={accounts} />

      <View style={{ flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
        {canBook ? (
          <View style={{ flexGrow: 1, minWidth: 120 }}>
            <PrimaryButton label="Book here" onPress={() => router.push("/book")} />
          </View>
        ) : null}
        {salon.phone ? (
          <View style={{ flexGrow: 1, minWidth: 120 }}>
            <OutlineButton
              label="Call"
              onPress={() => void Linking.openURL(`tel:${salon.phone}`)}
            />
          </View>
        ) : null}
        {wa ? (
          <View style={{ flexGrow: 1, minWidth: 120 }}>
            <OutlineButton
              label="WhatsApp"
              onPress={() => void Linking.openURL(`https://wa.me/${wa}`)}
            />
          </View>
        ) : null}
        {salon.email ? (
          <View style={{ flexGrow: 1, minWidth: 120 }}>
            <OutlineButton
              label="Email"
              onPress={() => void Linking.openURL(`mailto:${salon.email}`)}
            />
          </View>
        ) : null}
      </View>
    </Card>
  );
}

export default function SalonsScreen() {
  const { ready, syncing, error, bundle, theme, refresh } = useApp();

  if (!ready) return <LoadingState label="Loading salons…" />;
  if (error && !bundle) return <ErrorState message={error} onRetry={() => void refresh()} />;
  if (!bundle) return null;

  const canBook = Boolean(bundle.config.settings.features.online_appointments);

  return (
    <Screen onRefresh={() => void refresh()} refreshing={syncing}>
      <Text style={{ fontSize: 24, fontWeight: "800", color: theme.text }}>Our salons</Text>
      <Muted>
        Contact details, hours, and payment accounts from salon Settings.
      </Muted>

      {bundle.salons.length === 0 ? (
        <EmptyState
          title="No salons yet"
          body="Ask the salon to assign locations to this customer app."
        />
      ) : (
        bundle.salons.map((s) => (
          <SalonCard key={s.id} salon={s} canBook={canBook} />
        ))
      )}
    </Screen>
  );
}
