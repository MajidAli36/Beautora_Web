import { caAdmin } from "@/lib/customer-apps/admin";
import { allocateCustomerIdentity } from "@/lib/customer-apps/customer-identity";
import {
  generateSessionToken,
  hashPin,
  hashSessionToken,
  normalizePinDigits,
  validatePinExact6,
  verifyPin,
} from "@/lib/customer-apps/pin-crypto";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;

/** In-process rate limit buckets (per server instance). */
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

export type PublicAuthCustomer = {
  id: string;
  fullName: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
  phoneVerified: boolean;
  emailVerified: boolean;
  accountStatus: string;
  /** Human-style unique member ID, e.g. HC-4K7M2N */
  userCode: string | null;
  /** Unique handle, e.g. ayesha.khan */
  username: string | null;
  /** 16-digit loyalty card number */
  cardNumber: string | null;
};

const CUSTOMER_PUBLIC_COLS =
  "id, first_name, last_name, phone, email, phone_verified, email_verified, account_status, user_code, username, card_number";

export type AuthSessionResult = {
  token: string;
  expiresAt: string;
  customer: PublicAuthCustomer;
};

function normalizePhone(phone: string): string {
  return phone.replace(/[^\d+]/g, "").trim();
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().replace(/\s+/g, " ").split(" ");
  const firstName = parts[0] || "";
  const lastName = parts.slice(1).join(" ");
  return { firstName, lastName };
}

function toPublic(row: Record<string, unknown>): PublicAuthCustomer {
  const first = String(row.first_name ?? "");
  const last = String(row.last_name ?? "");
  return {
    id: String(row.id),
    fullName: [first, last].filter(Boolean).join(" ").trim(),
    firstName: first,
    lastName: last,
    phone: String(row.phone ?? ""),
    email: row.email ? String(row.email) : null,
    phoneVerified: Boolean(row.phone_verified),
    emailVerified: Boolean(row.email_verified),
    accountStatus: String(row.account_status ?? "active"),
    userCode: row.user_code ? String(row.user_code) : null,
    username: row.username ? String(row.username) : null,
    cardNumber: row.card_number ? String(row.card_number) : null,
  };
}

async function resolveAppSlug(customerAppId: string): Promise<string | null> {
  const admin = caAdmin();
  const { data } = await admin
    .from("customer_apps")
    .select("slug")
    .eq("id", customerAppId)
    .maybeSingle();
  return data?.slug ? String(data.slug) : null;
}

/** Ensure legacy rows get user_code / username / card_number once. */
async function ensureCustomerIdentity(
  customerAppId: string,
  row: Record<string, unknown>
): Promise<Record<string, unknown>> {
  if (row.user_code && row.username && row.card_number) return row;
  const admin = caAdmin();
  const slug = await resolveAppSlug(customerAppId);
  const identity = await allocateCustomerIdentity({
    customerAppId,
    firstName: String(row.first_name ?? ""),
    lastName: String(row.last_name ?? ""),
    appSlug: slug,
  });
  const patch: Record<string, unknown> = {};
  if (!row.user_code) patch.user_code = identity.userCode;
  if (!row.username) patch.username = identity.username;
  if (!row.card_number) patch.card_number = identity.cardNumber;
  if (!Object.keys(patch).length) return row;

  const { data, error } = await admin
    .from("customer_app_customers")
    .update(patch)
    .eq("id", row.id)
    .eq("customer_app_id", customerAppId)
    .select(CUSTOMER_PUBLIC_COLS)
    .single();
  if (error || !data) {
    // Race on unique — re-read
    const { data: again } = await admin
      .from("customer_app_customers")
      .select(CUSTOMER_PUBLIC_COLS)
      .eq("id", row.id)
      .maybeSingle();
    return (again as Record<string, unknown>) || row;
  }
  return data as Record<string, unknown>;
}

export function validateEmailFormat(email: string): string | null {
  const e = email.trim();
  if (!e) return "Email is required.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return "Enter a valid email address.";
  if (e.length > 254) return "Email is too long.";
  return null;
}

export function validatePhoneFormat(phone: string): string | null {
  const digits = normalizePhone(phone).replace(/\D/g, "");
  if (digits.length < 10) return "Phone must include country code and at least 10 digits.";
  if (digits.length > 15) return "Phone number is too long.";
  return null;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): { ok: true } | { ok: false; retryAfterSec: number } {
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (bucket.count >= limit) {
    return { ok: false, retryAfterSec: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  bucket.count += 1;
  return { ok: true };
}

async function logAttempt(input: {
  customerAppId: string;
  identifierKey: string;
  attemptKind: "login" | "register" | "change_pin";
  success: boolean;
}) {
  try {
    const admin = caAdmin();
    await admin.from("customer_app_auth_attempts").insert({
      customer_app_id: input.customerAppId,
      identifier_key: input.identifierKey.slice(0, 120),
      attempt_kind: input.attemptKind,
      success: input.success,
    });
  } catch {
    /* best-effort audit */
  }
}

export async function createSessionForCustomer(
  customerAppId: string,
  appCustomerId: string
): Promise<{ token: string; expiresAt: string }> {
  return createSession(customerAppId, appCustomerId);
}

async function createSession(
  customerAppId: string,
  appCustomerId: string
): Promise<{ token: string; expiresAt: string }> {
  const admin = caAdmin();
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  const { error } = await admin.from("customer_app_sessions").insert({
    customer_app_id: customerAppId,
    app_customer_id: appCustomerId,
    token_hash: tokenHash,
    expires_at: expiresAt,
  });
  if (error) throw new Error(error.message);
  return { token, expiresAt };
}

export async function revokeCustomerSessions(appCustomerId: string): Promise<void> {
  const admin = caAdmin();
  await admin
    .from("customer_app_sessions")
    .update({ revoked_at: new Date().toISOString() })
    .eq("app_customer_id", appCustomerId)
    .is("revoked_at", null);
}

export async function resolveSessionToken(
  customerAppId: string,
  rawToken: string | null | undefined
): Promise<
  | { ok: true; customer: PublicAuthCustomer; sessionId: string }
  | { ok: false; error: string; status: number }
> {
  if (!rawToken?.trim()) return { ok: false, error: "Not authenticated", status: 401 };
  const admin = caAdmin();
  const tokenHash = hashSessionToken(rawToken.trim());
  const { data: session } = await admin
    .from("customer_app_sessions")
    .select("id, app_customer_id, expires_at, revoked_at")
    .eq("customer_app_id", customerAppId)
    .eq("token_hash", tokenHash)
    .maybeSingle();

  if (!session) return { ok: false, error: "Invalid session", status: 401 };
  if (session.revoked_at) return { ok: false, error: "Session revoked", status: 401 };
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    return { ok: false, error: "Session expired", status: 401 };
  }

  const { data: customer } = await admin
    .from("customer_app_customers")
    .select(`${CUSTOMER_PUBLIC_COLS}, is_active`)
    .eq("id", session.app_customer_id)
    .eq("customer_app_id", customerAppId)
    .maybeSingle();

  if (!customer || !customer.is_active || customer.account_status === "disabled") {
    return { ok: false, error: "Account unavailable", status: 403 };
  }

  void admin
    .from("customer_app_sessions")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", session.id);

  const ensured = await ensureCustomerIdentity(
    customerAppId,
    customer as Record<string, unknown>
  );

  return {
    ok: true,
    customer: toPublic(ensured),
    sessionId: session.id as string,
  };
}

export function bearerFromRequest(request: Request): string | null {
  const h = request.headers.get("authorization") || "";
  const m = /^Bearer\s+(.+)$/i.exec(h.trim());
  return m?.[1]?.trim() || null;
}

/** Points awarded to the referrer when a friend registers with their code. */
export const REFERRAL_BONUS_POINTS = 50;

export async function registerCustomer(input: {
  customerAppId: string;
  organizationId: string;
  fullName: string;
  phone: string;
  email: string;
  pin: string;
  confirmPin: string;
  clientKey: string;
  /** Optional friend invite code (user_code / username). */
  referralCode?: string | null;
}): Promise<AuthSessionResult & { welcomePoints?: number; referralApplied?: boolean }> {
  const rate = checkRateLimit(
    `reg:${input.customerAppId}:${input.clientKey}`,
    8,
    15 * 60 * 1000
  );
  if (!rate.ok) {
    throw Object.assign(new Error("Too many registration attempts. Try again later."), {
      status: 429,
      retryAfterSec: rate.retryAfterSec,
    });
  }

  const fullName = input.fullName.trim();
  if (!fullName || fullName.length < 2) {
    throw Object.assign(new Error("Full name is required."), { status: 400 });
  }

  const phoneErr = validatePhoneFormat(input.phone);
  if (phoneErr) throw Object.assign(new Error(phoneErr), { status: 400 });

  const emailErr = validateEmailFormat(input.email);
  if (emailErr) throw Object.assign(new Error(emailErr), { status: 400 });

  const pinErr = validatePinExact6(input.pin);
  if (pinErr) throw Object.assign(new Error(pinErr), { status: 400 });
  if (normalizePinDigits(input.pin) !== normalizePinDigits(input.confirmPin)) {
    throw Object.assign(new Error("PINs do not match."), { status: 400 });
  }

  const phone = normalizePhone(input.phone);
  const email = normalizeEmail(input.email);
  const { firstName, lastName } = splitFullName(fullName);
  const admin = caAdmin();

  const { data: byPhone } = await admin
    .from("customer_app_customers")
    .select("id, pin_hash, email")
    .eq("customer_app_id", input.customerAppId)
    .eq("phone", phone)
    .maybeSingle();

  if (byPhone?.pin_hash) {
    await logAttempt({
      customerAppId: input.customerAppId,
      identifierKey: phone,
      attemptKind: "register",
      success: false,
    });
    throw Object.assign(new Error("An account with this phone number already exists."), {
      status: 409,
    });
  }

  const { data: byEmail } = await admin
    .from("customer_app_customers")
    .select("id, pin_hash, phone")
    .eq("customer_app_id", input.customerAppId)
    .ilike("email", email)
    .maybeSingle();

  if (byEmail?.pin_hash) {
    await logAttempt({
      customerAppId: input.customerAppId,
      identifierKey: email,
      attemptKind: "register",
      success: false,
    });
    throw Object.assign(new Error("An account with this email already exists."), {
      status: 409,
    });
  }

  if (byEmail && byPhone && byEmail.id !== byPhone.id) {
    throw Object.assign(
      new Error("Phone and email belong to different existing records. Contact the salon."),
      { status: 409 }
    );
  }

  const pinHash = await hashPin(input.pin);
  const now = new Date().toISOString();
  const slug = await resolveAppSlug(input.customerAppId);
  const identity = await allocateCustomerIdentity({
    customerAppId: input.customerAppId,
    firstName,
    lastName,
    appSlug: slug,
  });
  let customerRow: Record<string, unknown>;

  if (byPhone) {
    const { data: existing } = await admin
      .from("customer_app_customers")
      .select(CUSTOMER_PUBLIC_COLS)
      .eq("id", byPhone.id)
      .maybeSingle();
    const { data, error } = await admin
      .from("customer_app_customers")
      .update({
        first_name: firstName,
        last_name: lastName,
        email,
        pin_hash: pinHash,
        pin_updated_at: now,
        phone_verified: false,
        email_verified: false,
        account_status: "active",
        failed_pin_attempts: 0,
        pin_locked_until: null,
        is_active: true,
        user_code: existing?.user_code || identity.userCode,
        username: existing?.username || identity.username,
        card_number: existing?.card_number || identity.cardNumber,
      })
      .eq("id", byPhone.id)
      .select(CUSTOMER_PUBLIC_COLS)
      .single();
    if (error) throw Object.assign(new Error(error.message), { status: 500 });
    customerRow = data as Record<string, unknown>;
  } else {
    const { data, error } = await admin
      .from("customer_app_customers")
      .insert({
        customer_app_id: input.customerAppId,
        organization_id: input.organizationId,
        first_name: firstName,
        last_name: lastName,
        phone,
        email,
        pin_hash: pinHash,
        pin_updated_at: now,
        phone_verified: false,
        email_verified: false,
        account_status: "active",
        failed_pin_attempts: 0,
        is_active: true,
        user_code: identity.userCode,
        username: identity.username,
        card_number: identity.cardNumber,
      })
      .select(CUSTOMER_PUBLIC_COLS)
      .single();
    if (error) {
      if (error.message?.toLowerCase().includes("unique") || error.code === "23505") {
        throw Object.assign(new Error("Phone or email is already registered."), {
          status: 409,
        });
      }
      throw Object.assign(new Error(error.message), { status: 500 });
    }
    customerRow = data as Record<string, unknown>;
  }
  const customerId = String(customerRow.id);

  // Store-level CRM link: app members also appear in POS as LINKED / APP type.
  try {
    const { ensureCustomerFromBooking } = await import(
      "@/lib/customers/ensure-from-booking"
    );
    const ensured = await ensureCustomerFromBooking(admin, input.organizationId, {
      firstName,
      lastName,
      phone,
      email,
      notes: "Registered via customer app",
    });
    if (!("error" in ensured)) {
      await admin
        .from("customers")
        .update({ customer_origin: "APP" })
        .eq("id", ensured.customerId)
        .eq("organization_id", input.organizationId);
      await admin
        .from("customer_app_customers")
        .update({ salon_customer_id: ensured.customerId })
        .eq("id", customerId);
      customerRow = {
        ...customerRow,
        salon_customer_id: ensured.customerId,
      };
    }
  } catch {
    /* linking is best-effort — app account still works */
  }

  const session = await createSession(input.customerAppId, customerId);
  await admin
    .from("customer_app_customers")
    .update({ last_login_at: now })
    .eq("id", customerId);

  await logAttempt({
    customerAppId: input.customerAppId,
    identifierKey: phone,
    attemptKind: "register",
    success: true,
  });

  let welcomePoints = 0;
  let referralApplied = false;

  // Welcome bonus + optional referral rewards (best-effort; never fail registration).
  try {
    const { getLoyaltyRules, awardLoyaltyPoints } = await import(
      "@/lib/customer-apps/engagement"
    );
    const rules = await getLoyaltyRules(input.customerAppId);
    if (rules.enabled && rules.welcome_bonus_points > 0) {
      const welcome = await awardLoyaltyPoints({
        customerAppId: input.customerAppId,
        organizationId: input.organizationId,
        phone,
        delta: rules.welcome_bonus_points,
        reason: "Welcome bonus",
        idempotencyKey: `welcome:${customerId}`,
        referenceType: "register",
        referenceId: customerId,
      });
      if (welcome.awarded) welcomePoints = rules.welcome_bonus_points;
    }

    const code = (input.referralCode || "").trim();
      if (code && rules.enabled) {
      const codeNorm = code.toUpperCase();
      const { data: byCode } = await admin
        .from("customer_app_customers")
        .select("id, phone, user_code, username, first_name")
        .eq("customer_app_id", input.customerAppId)
        .eq("user_code", codeNorm)
        .neq("id", customerId)
        .maybeSingle();
      let referrer = byCode;
      if (!referrer) {
        const { data: byUser } = await admin
          .from("customer_app_customers")
          .select("id, phone, user_code, username, first_name")
          .eq("customer_app_id", input.customerAppId)
          .ilike("username", code.toLowerCase())
          .neq("id", customerId)
          .maybeSingle();
        referrer = byUser;
      }

      if (referrer?.phone) {
        const refPhone = String(referrer.phone);
        const awarded = await awardLoyaltyPoints({
          customerAppId: input.customerAppId,
          organizationId: input.organizationId,
          phone: refPhone,
          delta: REFERRAL_BONUS_POINTS,
          reason: `Referral bonus — ${firstName || "a friend"} joined`,
          idempotencyKey: `referral:${customerId}`,
          referenceType: "referral",
          referenceId: customerId,
        });
        if (awarded.awarded) {
          referralApplied = true;
          // Small thank-you for the new member who used an invite
          await awardLoyaltyPoints({
            customerAppId: input.customerAppId,
            organizationId: input.organizationId,
            phone,
            delta: Math.min(25, REFERRAL_BONUS_POINTS),
            reason: "Invite code bonus",
            idempotencyKey: `referral-join:${customerId}`,
            referenceType: "referral",
            referenceId: String(referrer.id),
          });
        }
      }
    }
  } catch {
    /* loyalty is optional at register time */
  }

  return {
    token: session.token,
    expiresAt: session.expiresAt,
    customer: toPublic(customerRow as Record<string, unknown>),
    welcomePoints,
    referralApplied,
  };
}

export async function loginCustomer(input: {
  customerAppId: string;
  identifier: string;
  pin: string;
  clientKey: string;
}): Promise<AuthSessionResult> {
  const rate = checkRateLimit(
    `login:${input.customerAppId}:${input.clientKey}`,
    20,
    15 * 60 * 1000
  );
  if (!rate.ok) {
    throw Object.assign(new Error("Too many login attempts. Try again later."), {
      status: 429,
      retryAfterSec: rate.retryAfterSec,
    });
  }

  const pinErr = validatePinExact6(input.pin);
  if (pinErr) throw Object.assign(new Error(pinErr), { status: 400 });

  const identifier = input.identifier.trim();
  if (!identifier) {
    throw Object.assign(new Error("Enter your phone number or email."), { status: 400 });
  }

  const admin = caAdmin();
  const looksEmail = identifier.includes("@");
  let row: Record<string, unknown> | null = null;

  const loginSelect = `${CUSTOMER_PUBLIC_COLS}, pin_hash, is_active, failed_pin_attempts, pin_locked_until`;

  if (looksEmail) {
    const email = normalizeEmail(identifier);
    const { data } = await admin
      .from("customer_app_customers")
      .select(loginSelect)
      .eq("customer_app_id", input.customerAppId)
      .ilike("email", email)
      .maybeSingle();
    row = data as Record<string, unknown> | null;
  } else {
    const phone = normalizePhone(identifier);
    const phoneErr = validatePhoneFormat(phone);
    if (phoneErr) throw Object.assign(new Error(phoneErr), { status: 400 });
    const { data } = await admin
      .from("customer_app_customers")
      .select(loginSelect)
      .eq("customer_app_id", input.customerAppId)
      .eq("phone", phone)
      .maybeSingle();
    row = data as Record<string, unknown> | null;
  }

  const failGeneric = async () => {
    await logAttempt({
      customerAppId: input.customerAppId,
      identifierKey: identifier.slice(0, 80),
      attemptKind: "login",
      success: false,
    });
    throw Object.assign(new Error("Invalid credentials."), { status: 401 });
  };

  if (!row || !row.pin_hash || !row.is_active) {
    await failGeneric();
  }

  if (String(row!.account_status) === "disabled") {
    throw Object.assign(new Error("This account has been disabled."), { status: 403 });
  }

  const lockedUntil = row!.pin_locked_until
    ? new Date(String(row!.pin_locked_until)).getTime()
    : 0;
  if (lockedUntil > Date.now() || String(row!.account_status) === "locked") {
    const mins = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60000));
    throw Object.assign(
      new Error(`Account temporarily locked. Try again in about ${mins} minute(s).`),
      { status: 423 }
    );
  }

  const ok = await verifyPin(input.pin, String(row!.pin_hash));
  if (!ok) {
    const attempts = Number(row!.failed_pin_attempts ?? 0) + 1;
    const patch: Record<string, unknown> = { failed_pin_attempts: attempts };
    if (attempts >= MAX_FAILED) {
      patch.account_status = "locked";
      patch.pin_locked_until = new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString();
    }
    await admin.from("customer_app_customers").update(patch).eq("id", row!.id);
    await failGeneric();
  }

  const now = new Date().toISOString();
  await admin
    .from("customer_app_customers")
    .update({
      failed_pin_attempts: 0,
      pin_locked_until: null,
      account_status: "active",
      last_login_at: now,
    })
    .eq("id", row!.id);

  const session = await createSession(input.customerAppId, String(row!.id));
  await logAttempt({
    customerAppId: input.customerAppId,
    identifierKey: identifier.slice(0, 80),
    attemptKind: "login",
    success: true,
  });

  const ensured = await ensureCustomerIdentity(input.customerAppId, row!);

  return {
    token: session.token,
    expiresAt: session.expiresAt,
    customer: toPublic(ensured),
  };
}

export async function changeCustomerPin(input: {
  customerAppId: string;
  appCustomerId: string;
  currentPin: string;
  newPin: string;
  confirmPin: string;
  clientKey: string;
}): Promise<void> {
  const rate = checkRateLimit(
    `chpin:${input.customerAppId}:${input.clientKey}`,
    10,
    15 * 60 * 1000
  );
  if (!rate.ok) {
    throw Object.assign(new Error("Too many PIN change attempts. Try again later."), {
      status: 429,
    });
  }

  const curErr = validatePinExact6(input.currentPin);
  if (curErr) throw Object.assign(new Error(curErr), { status: 400 });
  const newErr = validatePinExact6(input.newPin);
  if (newErr) throw Object.assign(new Error(newErr), { status: 400 });
  if (normalizePinDigits(input.newPin) !== normalizePinDigits(input.confirmPin)) {
    throw Object.assign(new Error("New PINs do not match."), { status: 400 });
  }
  if (normalizePinDigits(input.currentPin) === normalizePinDigits(input.newPin)) {
    throw Object.assign(new Error("New PIN must be different from current PIN."), {
      status: 400,
    });
  }

  const admin = caAdmin();
  const { data: row } = await admin
    .from("customer_app_customers")
    .select("id, pin_hash, failed_pin_attempts, pin_locked_until, account_status")
    .eq("id", input.appCustomerId)
    .eq("customer_app_id", input.customerAppId)
    .maybeSingle();

  if (!row?.pin_hash) {
    throw Object.assign(new Error("Account not found."), { status: 404 });
  }

  const lockedUntil = row.pin_locked_until
    ? new Date(String(row.pin_locked_until)).getTime()
    : 0;
  if (lockedUntil > Date.now()) {
    throw Object.assign(new Error("Account temporarily locked. Try again later."), {
      status: 423,
    });
  }

  const ok = await verifyPin(input.currentPin, row.pin_hash);
  if (!ok) {
    const attempts = Number(row.failed_pin_attempts ?? 0) + 1;
    const patch: Record<string, unknown> = { failed_pin_attempts: attempts };
    if (attempts >= MAX_FAILED) {
      patch.account_status = "locked";
      patch.pin_locked_until = new Date(Date.now() + LOCK_MINUTES * 60 * 1000).toISOString();
    }
    await admin.from("customer_app_customers").update(patch).eq("id", row.id);
    await logAttempt({
      customerAppId: input.customerAppId,
      identifierKey: String(row.id),
      attemptKind: "change_pin",
      success: false,
    });
    throw Object.assign(new Error("Current PIN is incorrect."), { status: 401 });
  }

  const pinHash = await hashPin(input.newPin);
  const { error } = await admin
    .from("customer_app_customers")
    .update({
      pin_hash: pinHash,
      pin_updated_at: new Date().toISOString(),
      failed_pin_attempts: 0,
      pin_locked_until: null,
      account_status: "active",
    })
    .eq("id", row.id);
  if (error) throw Object.assign(new Error(error.message), { status: 500 });

  await revokeCustomerSessions(String(row.id));
  await logAttempt({
    customerAppId: input.customerAppId,
    identifierKey: String(row.id),
    attemptKind: "change_pin",
    success: true,
  });
}
