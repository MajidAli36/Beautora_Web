/**
 * First-launch demo identity so Home / Rewards / Bookings are full
 * without forcing empty onboarding mid-pitch.
 */
import type { CustomerProfile } from "../storage/profile";
import type { CustomerPreferences } from "../storage/preferences";
import { hasPinStored, savePin } from "../storage/pin";

export const DEMO_PROFILE: CustomerProfile = {
  firstName: "Ayesha",
  lastName: "Khan",
  phone: "03001234567",
  email: "ayesha.demo@hairandcare.pk",
};

export const DEMO_PREFERENCES: CustomerPreferences = {
  onboardingComplete: true,
  pinSet: true,
  themeSelected: true,
  themeId: "salon",
};

/** Demo unlock PIN for pitch builds (exactly 6 digits) */
export const DEMO_PIN = "123456";

export function shouldSeedDemoIdentity(
  profile: CustomerProfile,
  prefs: CustomerPreferences
): boolean {
  const emptyProfile =
    !profile.firstName.trim() && !profile.lastName.trim() && !profile.phone.trim();
  const incompleteOnboarding =
    !prefs.onboardingComplete || !prefs.pinSet || !prefs.themeSelected;
  return emptyProfile || incompleteOnboarding;
}

export async function ensureDemoPin(): Promise<void> {
  if (!(await hasPinStored())) {
    await savePin(DEMO_PIN);
  }
}
