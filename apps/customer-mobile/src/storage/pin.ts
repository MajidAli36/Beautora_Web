import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const HASH_KEY = "beautora_customer_pin_hash_v1";
const SALT_KEY = "beautora_customer_pin_salt_v1";
const FALLBACK_HASH = "@beautora/customer_pin_hash_v1";
const FALLBACK_SALT = "@beautora/customer_pin_salt_v1";

const PIN_LEN = 6;

export function normalizePin(pin: string): string {
  return pin.replace(/\D/g, "").slice(0, PIN_LEN);
}

export function validatePinFormat(pin: string): string | null {
  const digits = normalizePin(pin);
  if (digits.length !== PIN_LEN) {
    return "PIN must be exactly 6 digits.";
  }
  if (!/^\d{6}$/.test(digits)) {
    return "PIN must be digits only.";
  }
  return null;
}

async function writeSecret(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(key === HASH_KEY ? FALLBACK_HASH : FALLBACK_SALT, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(key, value);
  } catch {
    await AsyncStorage.setItem(key === HASH_KEY ? FALLBACK_HASH : FALLBACK_SALT, value);
  }
}

async function readSecret(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(key === HASH_KEY ? FALLBACK_HASH : FALLBACK_SALT);
  }
  try {
    const v = await SecureStore.getItemAsync(key);
    if (v) return v;
  } catch {
    /* fall through */
  }
  return AsyncStorage.getItem(key === HASH_KEY ? FALLBACK_HASH : FALLBACK_SALT);
}

async function deleteSecret(key: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(key === HASH_KEY ? FALLBACK_HASH : FALLBACK_SALT);
    return;
  }
  try {
    await SecureStore.deleteItemAsync(key);
  } catch {
    /* ignore */
  }
  await AsyncStorage.removeItem(key === HASH_KEY ? FALLBACK_HASH : FALLBACK_SALT);
}

async function hashPin(pin: string, salt: string): Promise<string> {
  return Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `${salt}:${normalizePin(pin)}`
  );
}

function randomSalt(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export async function hasPinStored(): Promise<boolean> {
  const hash = await readSecret(HASH_KEY);
  return Boolean(hash);
}

export async function savePin(pin: string): Promise<void> {
  const err = validatePinFormat(pin);
  if (err) throw new Error(err);
  const salt = randomSalt();
  const hash = await hashPin(pin, salt);
  await writeSecret(SALT_KEY, salt);
  await writeSecret(HASH_KEY, hash);
}

export async function verifyPin(pin: string): Promise<boolean> {
  const [hash, salt] = await Promise.all([readSecret(HASH_KEY), readSecret(SALT_KEY)]);
  if (!hash || !salt) return false;
  const attempt = await hashPin(pin, salt);
  return attempt === hash;
}

export async function clearPin(): Promise<void> {
  await Promise.all([deleteSecret(HASH_KEY), deleteSecret(SALT_KEY)]);
}
