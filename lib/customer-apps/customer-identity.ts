import { randomBytes } from "crypto";
import { caAdmin } from "@/lib/customer-apps/admin";

/** Crockford base32 — no ambiguous 0/O/I/1/L/U */
const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

export type CustomerIdentity = {
  userCode: string;
  username: string;
  cardNumber: string;
};

function randomCrockford(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += CROCKFORD[bytes[i]! % CROCKFORD.length]!;
  }
  return out;
}

function randomDigits(length: number): string {
  const bytes = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i++) {
    out += String(bytes[i]! % 10);
  }
  return out;
}

/** Two-letter prefix from app slug, e.g. hair-and-care → HC */
export function identityPrefixFromSlug(slug: string | null | undefined): string {
  const clean = (slug || "hc").toLowerCase().replace(/[^a-z0-9]+/g, "-");
  const parts = clean.split("-").filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  }
  const letters = clean.replace(/[^a-z]/g, "");
  if (letters.length >= 2) return letters.slice(0, 2).toUpperCase();
  return "HC";
}

/** HC-4K7M2N — short, sayable, unique membership ID */
export function generateUserCode(prefix = "HC"): string {
  const p = (prefix.replace(/[^A-Za-z0-9]/g, "") || "HC").slice(0, 3).toUpperCase();
  return `${p}-${randomCrockford(6)}`;
}

/** 16-digit loyalty card number (not a payment PAN). */
export function generateCardNumber(): string {
  // Avoid leading 0; stay away from classic payment BIN look by starting 5–9.
  const first = String(5 + (randomBytes(1)[0]! % 5));
  return first + randomDigits(15);
}

export function formatCardNumberGroups(cardNumber: string): string {
  const d = cardNumber.replace(/\D/g, "");
  return (d.match(/.{1,4}/g) || [d]).join("  ");
}

export function maskCardNumber(cardNumber: string): string {
  const d = cardNumber.replace(/\D/g, "");
  const tail = (d.slice(-4) || "····").padStart(4, "0");
  return `••••  ••••  ••••  ${tail}`;
}

function slugPart(value: string, max = 12): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, max);
}

/**
 * Human username from name: ayesha.khan
 * Collision-safe caller adds numeric suffix.
 */
export function baseUsernameFromName(firstName: string, lastName: string): string {
  const first = slugPart(firstName, 14) || "guest";
  const last = slugPart(lastName, 14);
  const base = last ? `${first}.${last}` : first;
  return base.slice(0, 24);
}

async function isTaken(
  customerAppId: string,
  column: "user_code" | "username" | "card_number",
  value: string
): Promise<boolean> {
  const admin = caAdmin();
  let q = admin
    .from("customer_app_customers")
    .select("id")
    .eq("customer_app_id", customerAppId)
    .limit(1);
  if (column === "username") {
    q = q.ilike("username", value);
  } else {
    q = q.eq(column, value);
  }
  const { data } = await q.maybeSingle();
  return Boolean(data);
}

export async function allocateUniqueUserCode(
  customerAppId: string,
  prefix: string
): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const code = generateUserCode(prefix);
    if (!(await isTaken(customerAppId, "user_code", code))) return code;
  }
  // Extremely unlikely fallback
  return generateUserCode(prefix) + randomCrockford(2);
}

export async function allocateUniqueUsername(
  customerAppId: string,
  firstName: string,
  lastName: string
): Promise<string> {
  const base = baseUsernameFromName(firstName, lastName);
  if (!(await isTaken(customerAppId, "username", base))) return base;
  for (let n = 2; n < 1000; n++) {
    const candidate = `${base.slice(0, 20)}${n}`.slice(0, 24);
    if (!(await isTaken(customerAppId, "username", candidate))) return candidate;
  }
  return `${base.slice(0, 16)}${randomCrockford(4).toLowerCase()}`.slice(0, 24);
}

export async function allocateUniqueCardNumber(
  customerAppId: string
): Promise<string> {
  for (let i = 0; i < 12; i++) {
    const num = generateCardNumber();
    if (!(await isTaken(customerAppId, "card_number", num))) return num;
  }
  return generateCardNumber();
}

/** Allocate a full identity set for a new (or backfilled) app customer. */
export async function allocateCustomerIdentity(input: {
  customerAppId: string;
  firstName: string;
  lastName: string;
  appSlug?: string | null;
}): Promise<CustomerIdentity> {
  const prefix = identityPrefixFromSlug(input.appSlug);
  const [userCode, username, cardNumber] = await Promise.all([
    allocateUniqueUserCode(input.customerAppId, prefix),
    allocateUniqueUsername(input.customerAppId, input.firstName, input.lastName),
    allocateUniqueCardNumber(input.customerAppId),
  ]);
  return { userCode, username, cardNumber };
}
