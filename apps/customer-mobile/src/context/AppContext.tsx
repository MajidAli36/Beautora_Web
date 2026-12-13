import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AppState, type AppStateStatus } from "react-native";
import {
  CustomerApiError,
  changeCustomerPinApi,
  getApiBaseUrl,
  getConfiguredAppSlug,
  getFixedAppSlug,
  loginCustomerAccount,
  registerCustomerAccount,
  setActiveAppSlug,
  syncCustomerAppBundle,
  type CustomerAppBundle,
  fetchLoyalty,
  fetchBookingsByPhone,
  fetchPendingReviewPrompt,
} from "../api/client";
import type {
  BookingRow,
  PointsHistoryRow,
  PointTypeRow,
  ReviewPromptRow,
} from "../api/types";
import { DEFAULT_BRAND, HAIR_AND_CARE_STORE } from "../brand/defaults";
import {
  clearProfile,
  loadProfile,
  saveProfile,
  type CustomerProfile,
} from "../storage/profile";
import {
  loadPreferences,
  savePreferences,
  type CustomerPreferences,
} from "../storage/preferences";
import {
  clearSessionToken,
  loadSessionToken,
  saveSessionToken,
} from "../storage/session";
import { clearPin, hasPinStored, savePin } from "../storage/pin";
import {
  saveSelectedStore,
  type SelectedStore,
} from "../storage/store";
import { registerForPushNotifications } from "../notifications/push";
import {
  buildThemeFromPreset,
  isDarkTheme,
  type AppTheme,
  type ThemePresetId,
} from "../theme";

type LoyaltyState = {
  balance: number;
  pointTypes: PointTypeRow[];
  history: PointsHistoryRow[];
  note: string;
  minRedeemPoints: number;
  redeemPointsPerCurrency: number;
  pointsPerCompletedBooking: number;
  pointsPerProductPurchase: number;
  pointsPerCurrency: number;
  welcomeBonus: number;
  rulesText: string;
} | null;

export type AppFlash = {
  title: string;
  body?: string;
  tone?: "success" | "info" | "danger";
};

type AppContextValue = {
  ready: boolean;
  syncing: boolean;
  error: string | null;
  flash: AppFlash | null;
  showFlash: (flash: AppFlash) => void;
  clearFlash: () => void;
  bundle: CustomerAppBundle | null;
  theme: AppTheme;
  isDark: boolean;
  profile: CustomerProfile;
  preferences: CustomerPreferences;
  needsOnboarding: boolean;
  needsPinUnlock: boolean;
  pinUnlocked: boolean;
  sessionToken: string | null;
  selectedStore: SelectedStore | null;
  loyalty: LoyaltyState;
  bookings: BookingRow[];
  reviewPrompt: ReviewPromptRow | null;
  clearReviewPrompt: () => void;
  refreshReviewPrompt: () => Promise<void>;
  refresh: (phoneOverride?: string) => Promise<void>;
  updateProfile: (patch: Partial<CustomerProfile>) => Promise<void>;
  refreshPersonal: (phoneOverride?: string) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  registerAccount: (input: {
    fullName: string;
    phone: string;
    email: string;
    pin: string;
    confirmPin: string;
    referralCode?: string;
  }) => Promise<{ welcomePoints: number; referralApplied: boolean }>;
  loginWithPin: (identifier: string, pin: string) => Promise<void>;
  changePin: (current: string, next: string, confirm: string) => Promise<void>;
  lockSession: () => void;
  logout: () => Promise<void>;
  setThemeId: (themeId: ThemePresetId, markSelected?: boolean) => Promise<void>;
  /** Always false — live Customer API only. */
  demoMode: boolean;
  apiMeta: { baseUrl: string; slug: string };
};

const AppContext = createContext<AppContextValue | null>(null);

const EMPTY_PREFS: CustomerPreferences = {
  onboardingComplete: false,
  pinSet: false,
  themeSelected: false,
  themeId: "salon",
};

const EMPTY_PROFILE: CustomerProfile = {
  firstName: "",
  lastName: "",
  phone: "",
  email: "",
  customerId: "",
  userCode: "",
  username: "",
  cardNumber: "",
};

function splitName(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().replace(/\s+/g, " ").split(" ");
  return { firstName: parts[0] || "", lastName: parts.slice(1).join(" ") };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bundle, setBundle] = useState<CustomerAppBundle | null>(null);
  const [profile, setProfile] = useState<CustomerProfile>(EMPTY_PROFILE);
  const [preferences, setPreferences] = useState<CustomerPreferences>(EMPTY_PREFS);
  const [pinUnlocked, setPinUnlocked] = useState(false);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [loyalty, setLoyalty] = useState<LoyaltyState>(null);
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [selectedStore, setSelectedStore] = useState<SelectedStore | null>(null);
  const [flash, setFlash] = useState<AppFlash | null>(null);
  const [reviewPrompt, setReviewPrompt] = useState<ReviewPromptRow | null>(null);
  const flashTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearReviewPrompt = useCallback(() => setReviewPrompt(null), []);

  const refreshReviewPrompt = useCallback(async () => {
    if (!sessionToken) {
      setReviewPrompt(null);
      return;
    }
    try {
      const res = await fetchPendingReviewPrompt(sessionToken);
      setReviewPrompt(res.prompt);
    } catch {
      /* migration may be pending */
    }
  }, [sessionToken]);

  const clearFlash = useCallback(() => {
    if (flashTimer.current) {
      clearTimeout(flashTimer.current);
      flashTimer.current = null;
    }
    setFlash(null);
  }, []);

  const showFlash = useCallback(
    (next: AppFlash) => {
      if (flashTimer.current) clearTimeout(flashTimer.current);
      setFlash(next);
      flashTimer.current = setTimeout(() => {
        setFlash(null);
        flashTimer.current = null;
      }, 8000);
    },
    []
  );

  const applyLoyalty = useCallback(
    (loy: Awaited<ReturnType<typeof fetchLoyalty>> | null) => {
      if (!loy) {
        setLoyalty(null);
        return;
      }
      const note = loy.rules.note || "";
      const lines: string[] = [];
      if (note.trim()) lines.push(note.trim(), "");
      lines.push("How to earn points:");
      if (loy.rules.welcomeBonus > 0) {
        lines.push(`• Welcome bonus: ${loy.rules.welcomeBonus} points`);
      }
      if (loy.rules.pointsPerCompletedBooking > 0) {
        lines.push(
          `• Completed booking: ${loy.rules.pointsPerCompletedBooking} points`
        );
      }
      if (loy.rules.pointsPerProductPurchase > 0) {
        lines.push(
          `• Product purchase: ${loy.rules.pointsPerProductPurchase} points`
        );
      }
      if (loy.rules.pointsPerCurrency > 0) {
        lines.push(
          `• Spending: ${loy.rules.pointsPerCurrency} point(s) per currency unit`
        );
      }
      for (const t of loy.pointTypes ?? []) {
        if (t.earnHint?.trim()) lines.push(`• ${t.name}: ${t.earnHint.trim()}`);
      }
      lines.push("", "How to redeem:");
      lines.push(`• Minimum redeem: ${loy.rules.minRedeemPoints ?? 0} points`);
      if (loy.rules.redeemPointsPerCurrency > 0) {
        lines.push(
          `• ${loy.rules.redeemPointsPerCurrency} points ≈ 1 currency unit off`
        );
      }
      lines.push("• Show your virtual card QR at the salon desk to redeem.");

      setLoyalty({
        balance: loy.balance,
        pointTypes: loy.pointTypes ?? [],
        history: loy.history ?? [],
        note,
        minRedeemPoints: loy.rules.minRedeemPoints ?? 0,
        redeemPointsPerCurrency: loy.rules.redeemPointsPerCurrency ?? 0,
        pointsPerCompletedBooking: loy.rules.pointsPerCompletedBooking ?? 0,
        pointsPerProductPurchase: loy.rules.pointsPerProductPurchase ?? 0,
        pointsPerCurrency: loy.rules.pointsPerCurrency ?? 0,
        welcomeBonus: loy.rules.welcomeBonus ?? 0,
        rulesText: lines.join("\n").trim(),
      });
    },
    []
  );

  const refreshPersonal = useCallback(
    async (phoneOverride?: string) => {
      const phone = (phoneOverride ?? profile.phone).trim();
      if (!phone || !bundle) {
        setLoyalty(null);
        setBookings([]);
        return;
      }
      const features = bundle.config.settings.features;
      try {
        const [loy, books] = await Promise.all([
          features.loyalty
            ? fetchLoyalty(phone).catch(() => null)
            : Promise.resolve(null),
          fetchBookingsByPhone(phone).catch(() => ({
            bookings: [] as BookingRow[],
          })),
        ]);
        applyLoyalty(loy);
        setBookings(books.bookings ?? []);
      } catch {
        /* personal data is best-effort */
      }
    },
    [applyLoyalty, bundle, profile.phone]
  );

  const refresh = useCallback(
    async (phoneOverride?: string) => {
      if (!getConfiguredAppSlug()) {
        setActiveAppSlug(getFixedAppSlug());
      }
      setSyncing(true);
      setError(null);
      try {
        const next = await syncCustomerAppBundle();
        setBundle(next);
        const phone = (phoneOverride ?? profile.phone).trim();
        if (phone) {
          const features = next.config.settings.features;
          const [loy, books] = await Promise.all([
            features.loyalty
              ? fetchLoyalty(phone).catch(() => null)
              : Promise.resolve(null),
            fetchBookingsByPhone(phone).catch(() => ({
              bookings: [] as BookingRow[],
            })),
          ]);
          applyLoyalty(loy);
          setBookings(books.bookings ?? []);
        } else {
          setLoyalty(null);
          setBookings([]);
        }
      } catch (e) {
        const msg =
          e instanceof CustomerApiError
            ? e.message
            : e instanceof Error
              ? e.message
              : "Sync failed";
        setError(msg);
      } finally {
        setSyncing(false);
        setReady(true);
      }
    },
    [applyLoyalty, profile.phone]
  );

  const clearAccountLocal = useCallback(async () => {
    await Promise.all([
      clearSessionToken(),
      clearPin(),
      clearProfile(),
      savePreferences({ ...EMPTY_PREFS }),
    ]);
    setSessionToken(null);
    setProfile({ ...EMPTY_PROFILE });
    setPreferences({ ...EMPTY_PREFS });
    setPinUnlocked(false);
    setLoyalty(null);
    setBookings([]);
    setBundle(null);
  }, []);

  const logout = useCallback(async () => {
    await Promise.all([
      clearSessionToken(),
      clearPin(),
      clearProfile(),
      savePreferences({ ...EMPTY_PREFS }),
    ]);
    setSessionToken(null);
    setProfile({ ...EMPTY_PROFILE });
    setPreferences({ ...EMPTY_PREFS });
    setPinUnlocked(false);
    setLoyalty(null);
    setBookings([]);
    // Keep Hair & Care catalog/branding loaded for login/register screens
    setError(null);
  }, []);

  useEffect(() => {
    void (async () => {
      const fixed: SelectedStore = {
        slug: getFixedAppSlug(),
        displayName: HAIR_AND_CARE_STORE.displayName,
      };
      setActiveAppSlug(fixed.slug);
      await saveSelectedStore(fixed);
      setSelectedStore(fixed);

      const [p, prefs, token] = await Promise.all([
        loadProfile(),
        loadPreferences(),
        loadSessionToken(),
      ]);
      const pinExists = await hasPinStored();

      setProfile(p);
      const migrated: CustomerPreferences = {
        ...prefs,
        onboardingComplete:
          prefs.onboardingComplete ||
          Boolean(p.phone.trim() && p.firstName.trim()),
        pinSet: prefs.pinSet || pinExists || Boolean(token),
        // Keep themeSelected as stored. Register sets false (one theme step);
        // login sets true so this screen never returns.
        themeSelected: prefs.themeSelected,
      };
      // Stuck returning users: already have a session but never got themeSelected.
      // Skip the picker — they can change look under More → Appearance.
      if (token && migrated.onboardingComplete && migrated.pinSet && !migrated.themeSelected) {
        migrated.themeSelected = true;
      }
      setPreferences(migrated);
      if (
        migrated.onboardingComplete !== prefs.onboardingComplete ||
        migrated.pinSet !== prefs.pinSet ||
        migrated.themeSelected !== prefs.themeSelected
      ) {
        void savePreferences(migrated);
      }
      setSessionToken(token);
      // Returning users with a saved session go straight to the app
      setPinUnlocked(Boolean(token));

      setSyncing(true);
      try {
        const next = await syncCustomerAppBundle();
        setBundle(next);
        if (p.phone.trim()) {
          const features = next.config.settings.features;
          const [loy, books] = await Promise.all([
            features.loyalty
              ? fetchLoyalty(p.phone).catch(() => null)
              : Promise.resolve(null),
            fetchBookingsByPhone(p.phone).catch(() => ({
              bookings: [] as BookingRow[],
            })),
          ]);
          applyLoyalty(loy);
          setBookings(books.bookings ?? []);
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load app");
      } finally {
        setSyncing(false);
        setReady(true);
      }
    })();
  }, [applyLoyalty]);

  /** Background / focus sync — keeps products, deals, points, notifications live. */
  const silentRefresh = useCallback(async () => {
    if (!getConfiguredAppSlug()) return;
    try {
      const next = await syncCustomerAppBundle();
      setBundle(next);
      setError(null);
      const phone = profile.phone.trim();
      if (phone) {
        const features = next.config.settings.features;
        const [loy, books] = await Promise.all([
          features.loyalty
            ? fetchLoyalty(phone).catch(() => null)
            : Promise.resolve(null),
          fetchBookingsByPhone(phone).catch(() => ({
            bookings: [] as BookingRow[],
          })),
        ]);
        applyLoyalty(loy);
        setBookings(books.bookings ?? []);
      }
      if (sessionToken) {
        const res = await fetchPendingReviewPrompt(sessionToken).catch(() => null);
        if (res) setReviewPrompt(res.prompt);
      }
    } catch {
      /* keep last good bundle on background sync failure */
    }
  }, [applyLoyalty, profile.phone, sessionToken]);

  const silentRefreshRef = useRef(silentRefresh);
  silentRefreshRef.current = silentRefresh;

  useEffect(() => {
    if (!selectedStore?.slug || !ready) return;

    const POLL_MS = 45_000;
    const tick = () => {
      void silentRefreshRef.current();
    };

    const onAppState = (state: AppStateStatus) => {
      if (state === "active") tick();
    };

    const sub = AppState.addEventListener("change", onAppState);
    const interval = setInterval(tick, POLL_MS);
    return () => {
      sub.remove();
      clearInterval(interval);
    };
  }, [ready, selectedStore?.slug]);

  const updateProfile = useCallback(async (patch: Partial<CustomerProfile>) => {
    setProfile((prev) => {
      const next = { ...prev, ...patch };
      void saveProfile(next);
      return next;
    });
  }, []);

  const completeOnboarding = useCallback(async () => {
    const prev = await loadPreferences();
    const next: CustomerPreferences = { ...prev, onboardingComplete: true };
    await savePreferences(next);
    setPreferences(next);
  }, []);

  const registerAccount = useCallback(
    async (input: {
      fullName: string;
      phone: string;
      email: string;
      pin: string;
      confirmPin: string;
      referralCode?: string;
    }) => {
      const result = await registerCustomerAccount(input);
      const { firstName, lastName } = splitName(
        result.customer.fullName || input.fullName
      );
      const nextProfile: CustomerProfile = {
        firstName: result.customer.firstName || firstName,
        lastName: result.customer.lastName || lastName,
        phone: result.customer.phone,
        email: result.customer.email || input.email,
        customerId: result.customer.id,
        userCode: result.customer.userCode || "",
        username: result.customer.username || "",
        cardNumber: result.customer.cardNumber || "",
      };
      await saveProfile(nextProfile);
      setProfile(nextProfile);
      await saveSessionToken(result.token);
      setSessionToken(result.token);
      try {
        await savePin(input.pin);
      } catch {
        /* ignore local cache failures */
      }
      const prev = await loadPreferences();
      // Theme picker is first-register only — force it once after signup.
      const nextPrefs: CustomerPreferences = {
        ...prev,
        onboardingComplete: true,
        pinSet: true,
        themeSelected: false,
      };
      await savePreferences(nextPrefs);
      setPreferences(nextPrefs);
      setPinUnlocked(true);
      await refresh(nextProfile.phone);
      return {
        welcomePoints: Number(result.welcomePoints) || 0,
        referralApplied: Boolean(result.referralApplied),
      };
    },
    [refresh]
  );

  const loginWithPin = useCallback(
    async (identifier: string, pin: string) => {
      const result = await loginCustomerAccount({ identifier, pin });
      const nextProfile: CustomerProfile = {
        firstName: result.customer.firstName,
        lastName: result.customer.lastName,
        phone: result.customer.phone,
        email: result.customer.email || "",
        customerId: result.customer.id,
        userCode: result.customer.userCode || "",
        username: result.customer.username || "",
        cardNumber: result.customer.cardNumber || "",
      };
      await saveProfile(nextProfile);
      setProfile(nextProfile);
      await saveSessionToken(result.token);
      setSessionToken(result.token);
      try {
        await savePin(pin);
      } catch {
        /* ignore */
      }
      const prev = await loadPreferences();
      // Returning users skip theme onboarding — change look in More → Appearance.
      const nextPrefs: CustomerPreferences = {
        ...prev,
        onboardingComplete: true,
        pinSet: true,
        themeSelected: true,
        themeId: prev.themeId || "salon",
      };
      await savePreferences(nextPrefs);
      setPreferences(nextPrefs);
      setPinUnlocked(true);
      await refresh(nextProfile.phone);
    },
    [refresh]
  );

  const changePin = useCallback(
    async (current: string, nextPin: string, confirm: string) => {
      const token = sessionToken || (await loadSessionToken());
      if (!token) throw new Error("Please log in again before changing your PIN.");
      const result = await changeCustomerPinApi(token, {
        currentPin: current,
        newPin: nextPin,
        confirmPin: confirm,
      });
      await saveSessionToken(result.token);
      setSessionToken(result.token);
      try {
        await savePin(nextPin);
      } catch {
        /* ignore */
      }
      setPinUnlocked(true);
    },
    [sessionToken]
  );

  const lockSession = useCallback(() => {
    setPinUnlocked(false);
  }, []);

  const setThemeId = useCallback(
    async (themeId: ThemePresetId, markSelected = true) => {
      const prev = await loadPreferences();
      const next: CustomerPreferences = {
        ...prev,
        themeId,
        themeSelected: markSelected ? true : prev.themeSelected,
      };
      await savePreferences(next);
      setPreferences(next);
    },
    []
  );

  const theme = useMemo(
    () => buildThemeFromPreset(preferences.themeId || "salon"),
    [preferences.themeId]
  );

  const needsOnboarding =
    !preferences.onboardingComplete ||
    !preferences.pinSet ||
    !preferences.themeSelected;

  // Login screen when account exists but session is not unlocked
  const needsPinUnlock =
    preferences.onboardingComplete &&
    preferences.pinSet &&
    preferences.themeSelected &&
    !pinUnlocked;

  /** Register OS push token so alerts work when the app is closed. */
  useEffect(() => {
    if (!ready || !selectedStore?.slug) return;
    if (needsOnboarding || needsPinUnlock) return;
    void registerForPushNotifications(sessionToken);
  }, [
    ready,
    selectedStore?.slug,
    sessionToken,
    needsOnboarding,
    needsPinUnlock,
  ]);

  /** Keep post-POS review popup in sync for logged-in customers. */
  useEffect(() => {
    if (!ready || needsOnboarding || needsPinUnlock || !sessionToken) {
      setReviewPrompt(null);
      return;
    }
    void refreshReviewPrompt();
    const id = setInterval(() => void refreshReviewPrompt(), 30_000);
    return () => clearInterval(id);
  }, [
    ready,
    needsOnboarding,
    needsPinUnlock,
    sessionToken,
    refreshReviewPrompt,
  ]);

  const value: AppContextValue = {
    ready,
    syncing,
    error,
    flash,
    showFlash,
    clearFlash,
    bundle,
    theme,
    isDark: isDarkTheme(preferences.themeId),
    profile,
    preferences,
    needsOnboarding,
    needsPinUnlock,
    pinUnlocked,
    sessionToken,
    selectedStore,
    loyalty,
    bookings,
    reviewPrompt,
    clearReviewPrompt,
    refreshReviewPrompt,
    refresh,
    updateProfile,
    refreshPersonal,
    completeOnboarding,
    registerAccount,
    loginWithPin,
    changePin,
    lockSession,
    logout,
    setThemeId,
    demoMode: false,
    apiMeta: { baseUrl: getApiBaseUrl(), slug: getConfiguredAppSlug() },
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside AppProvider");
  return ctx;
}
