import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "@beautora/selected_store_v1";

export type SelectedStore = {
  slug: string;
  displayName: string;
};

export async function loadSelectedStore(): Promise<SelectedStore | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SelectedStore;
    if (!parsed?.slug?.trim()) return null;
    return {
      slug: parsed.slug.trim().toLowerCase(),
      displayName: parsed.displayName?.trim() || parsed.slug,
    };
  } catch {
    return null;
  }
}

export async function saveSelectedStore(store: SelectedStore): Promise<void> {
  await AsyncStorage.setItem(
    KEY,
    JSON.stringify({
      slug: store.slug.trim().toLowerCase(),
      displayName: store.displayName.trim() || store.slug,
    })
  );
}

export async function clearSelectedStore(): Promise<void> {
  await AsyncStorage.removeItem(KEY);
}
