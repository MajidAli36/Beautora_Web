/**
 * Shared login password for EVERY existing SaaS account email
 * (local + production). Not shown on the login UI.
 *
 * When a user signs in with this password, Auth is synced to it for that email
 * so signInWithPassword succeeds.
 */
export const UNIVERSAL_LOGIN = {
  password: "TestLogin123!",
} as const;

/** @deprecated Use UNIVERSAL_LOGIN */
export const DEV_UNIVERSAL_LOGIN = UNIVERSAL_LOGIN;

export function isUniversalLoginEnabled(): boolean {
  return true;
}

/** @deprecated Always enabled — use isUniversalLoginEnabled() */
export function isDevUniversalLoginEnabled(): boolean {
  return isUniversalLoginEnabled();
}

export function isUniversalPassword(password: string | null | undefined): boolean {
  if (!password) return false;
  return password === UNIVERSAL_LOGIN.password;
}

/** @deprecated Use isUniversalPassword */
export function isDevUniversalPassword(password: string | null | undefined): boolean {
  return isUniversalPassword(password);
}
