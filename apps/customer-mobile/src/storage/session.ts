import * as SecureStore from "expo-secure-store";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";

const TOKEN_KEY = "beautora_customer_session_token_v1";
const FALLBACK = "@beautora/customer_session_token_v1";

async function write(value: string): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.setItem(FALLBACK, value);
    return;
  }
  try {
    await SecureStore.setItemAsync(TOKEN_KEY, value);
  } catch {
    await AsyncStorage.setItem(FALLBACK, value);
  }
}

async function read(): Promise<string | null> {
  if (Platform.OS === "web") {
    return AsyncStorage.getItem(FALLBACK);
  }
  try {
    const v = await SecureStore.getItemAsync(TOKEN_KEY);
    if (v) return v;
  } catch {
    /* fall through */
  }
  return AsyncStorage.getItem(FALLBACK);
}

async function remove(): Promise<void> {
  if (Platform.OS === "web") {
    await AsyncStorage.removeItem(FALLBACK);
    return;
  }
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    /* ignore */
  }
  await AsyncStorage.removeItem(FALLBACK);
}

export async function loadSessionToken(): Promise<string | null> {
  return read();
}

export async function saveSessionToken(token: string): Promise<void> {
  await write(token);
}

export async function clearSessionToken(): Promise<void> {
  await remove();
}
