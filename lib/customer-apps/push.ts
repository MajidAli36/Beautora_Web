import { caAdmin } from "@/lib/customer-apps/admin";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK = 100;

export type PushPayload = {
  title: string;
  body: string;
  data?: Record<string, unknown>;
  sound?: "default" | null;
};

function isExpoPushToken(token: string): boolean {
  const t = token.trim();
  return (
    t.startsWith("ExponentPushToken[") ||
    t.startsWith("ExpoPushToken[") ||
    /^[a-z0-9_-]{20,}$/i.test(t)
  );
}

export async function upsertPushToken(input: {
  customerAppId: string;
  expoPushToken: string;
  platform?: string | null;
  deviceId?: string | null;
  appCustomerId?: string | null;
}): Promise<void> {
  const token = input.expoPushToken.trim();
  if (!isExpoPushToken(token)) {
    throw new Error("Invalid Expo push token");
  }
  const admin = caAdmin();
  const { error } = await admin.from("customer_app_push_tokens").upsert(
    {
      customer_app_id: input.customerAppId,
      expo_push_token: token,
      platform: input.platform?.trim() || null,
      device_id: input.deviceId?.trim() || null,
      app_customer_id: input.appCustomerId || null,
      last_seen_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "customer_app_id,expo_push_token" }
  );
  if (error) throw new Error(error.message);
}

export async function deletePushToken(input: {
  customerAppId: string;
  expoPushToken: string;
}): Promise<void> {
  const admin = caAdmin();
  await admin
    .from("customer_app_push_tokens")
    .delete()
    .eq("customer_app_id", input.customerAppId)
    .eq("expo_push_token", input.expoPushToken.trim());
}

async function listTokens(input: {
  customerAppId: string;
  appCustomerId?: string | null;
}): Promise<string[]> {
  const admin = caAdmin();
  let q = admin
    .from("customer_app_push_tokens")
    .select("expo_push_token")
    .eq("customer_app_id", input.customerAppId)
    .order("last_seen_at", { ascending: false })
    .limit(2000);
  if (input.appCustomerId) {
    q = q.eq("app_customer_id", input.appCustomerId);
  }
  const { data, error } = await q;
  if (error) {
    const msg = error.message || "";
    if (
      error.code === "42P01" ||
      error.code === "PGRST205" ||
      msg.includes("does not exist") ||
      msg.includes("Could not find the table")
    ) {
      return [];
    }
    throw new Error(error.message);
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const row of data ?? []) {
    const t = String(row.expo_push_token || "").trim();
    if (!t || seen.has(t) || !isExpoPushToken(t)) continue;
    seen.add(t);
    out.push(t);
  }
  return out;
}

async function postExpoChunks(messages: Record<string, unknown>[]) {
  for (let i = 0; i < messages.length; i += CHUNK) {
    const chunk = messages.slice(i, i + CHUNK);
    try {
      const res = await fetch(EXPO_PUSH_URL, {
        method: "POST",
        headers: {
          Accept: "application/json",
          "Accept-Encoding": "gzip, deflate",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(chunk),
      });
      if (!res.ok) {
        await res.text().catch(() => "");
      }
    } catch {
      /* soft-fail — never block salon saves */
    }
  }
}

/**
 * Broadcast OS push to every device registered for this customer app.
 * Soft-fails — never throws.
 */
export async function sendExpoPushToApp(
  customerAppId: string,
  payload: PushPayload
): Promise<void> {
  try {
    const tokens = await listTokens({ customerAppId });
    if (!tokens.length) return;
    const title = payload.title.trim().slice(0, 120);
    const body = payload.body.trim().slice(0, 240);
    if (!title) return;
    const messages = tokens.map((to) => ({
      to,
      title,
      body,
      sound: payload.sound === null ? undefined : "default",
      priority: "high",
      channelId: "salon-alerts",
      data: {
        ...(payload.data || {}),
        screen: "notifications",
      },
    }));
    await postExpoChunks(messages);
  } catch {
    /* soft-fail */
  }
}

/**
 * Targeted OS push to one app customer's devices (points earn/redeem).
 * Soft-fails — never throws.
 */
export async function sendExpoPushToCustomer(input: {
  customerAppId: string;
  appCustomerId: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}): Promise<void> {
  try {
    const tokens = await listTokens({
      customerAppId: input.customerAppId,
      appCustomerId: input.appCustomerId,
    });
    if (!tokens.length) return;
    const title = input.title.trim().slice(0, 120);
    const body = input.body.trim().slice(0, 240);
    if (!title) return;
    const messages = tokens.map((to) => ({
      to,
      title,
      body,
      sound: "default",
      priority: "high",
      channelId: "salon-alerts",
      data: {
        ...(input.data || {}),
        screen: "notifications",
      },
    }));
    await postExpoChunks(messages);
  } catch {
    /* soft-fail */
  }
}

/** Soft-fail helper for points earn / redeem / grant alerts. */
export function notifyCustomerPointsPush(input: {
  customerAppId: string;
  appCustomerId: string;
  title: string;
  body: string;
}): void {
  void sendExpoPushToCustomer({
    ...input,
    data: { kind: "points" },
  });
}
