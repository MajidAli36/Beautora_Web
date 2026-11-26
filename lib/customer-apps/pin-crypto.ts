import { createHash, randomBytes, scrypt, timingSafeEqual } from "crypto";

/** Format: scrypt$N$r$p$saltB64$hashB64 */
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEYLEN = 32;

function scryptDerive(
  password: string,
  salt: Buffer,
  options: { N: number; r: number; p: number }
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEYLEN, options, (err, derived) => {
      if (err) reject(err);
      else resolve(derived as Buffer);
    });
  });
}

export function normalizePinDigits(pin: string): string {
  return pin.replace(/\D/g, "");
}

export function validatePinExact6(pin: string): string | null {
  const digits = normalizePinDigits(pin);
  if (digits.length !== 6) return "PIN must be exactly 6 digits.";
  if (!/^\d{6}$/.test(digits)) return "PIN must be digits only.";
  return null;
}

export async function hashPin(pin: string): Promise<string> {
  const err = validatePinExact6(pin);
  if (err) throw new Error(err);
  const salt = randomBytes(16);
  const derived = await scryptDerive(normalizePinDigits(pin), salt, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });
  return [
    "scrypt",
    String(SCRYPT_N),
    String(SCRYPT_R),
    String(SCRYPT_P),
    salt.toString("base64"),
    derived.toString("base64"),
  ].join("$");
}

export async function verifyPin(pin: string, stored: string | null | undefined): Promise<boolean> {
  if (!stored || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;
  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = Buffer.from(parts[4], "base64");
  const expected = Buffer.from(parts[5], "base64");
  if (!salt.length || expected.length !== KEYLEN) return false;
  const digits = normalizePinDigits(pin);
  if (digits.length !== 6) return false;
  const derived = await scryptDerive(digits, salt, { N, r, p });
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export function hashSessionToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

export function generateSessionToken(): string {
  return randomBytes(32).toString("base64url");
}
