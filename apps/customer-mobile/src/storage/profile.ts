import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "@beautora/customer_profile_v1";

export type CustomerProfile = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  /** Server UUID (internal) */
  customerId?: string;
  /** Human-style unique member ID, e.g. HC-4K7M2N */
  userCode?: string;
  /** Unique username handle, e.g. ayesha.khan */
  username?: string;
  /** 16-digit loyalty card number */
  cardNumber?: string;
};

const EMPTY: CustomerProfile = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  customerId: "",
  userCode: "",
  username: "",
  cardNumber: "",
};

export async function loadProfile(): Promise<CustomerProfile> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { ...EMPTY };
    return { ...EMPTY, ...(JSON.parse(raw) as CustomerProfile) };
  } catch {
    return { ...EMPTY };
  }
}

export async function saveProfile(profile: CustomerProfile): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(profile));
}

export async function clearProfile(): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify({ ...EMPTY }));
}
