"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { getSupabaseServiceRoleKey, getSupabaseUrl } from "@/lib/supabase/env";
import {
  UNIVERSAL_LOGIN,
  isUniversalPassword,
} from "@/lib/auth/dev-universal-login";

function emailMatchesUser(
  user: {
    email?: string | null;
    identities?: Array<{ email?: string | null; identity_data?: Record<string, unknown> }> | null;
  },
  target: string
): boolean {
  if (user.email?.toLowerCase() === target) return true;
  return (user.identities ?? []).some((identity) => {
    if (identity.email?.toLowerCase() === target) return true;
    const identityEmail = identity.identity_data?.email;
    return typeof identityEmail === "string" && identityEmail.toLowerCase() === target;
  });
}

async function findUserIdByEmail(email: string): Promise<string | null> {
  const target = email.trim().toLowerCase();
  const url = getSupabaseUrl();
  const key = getSupabaseServiceRoleKey();
  if (!key) return null;

  const endpoint = new URL(`${url}/auth/v1/admin/users`);
  endpoint.searchParams.set("email", target);
  const res = await fetch(endpoint, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
    },
    cache: "no-store",
  });
  if (res.ok) {
    const body = (await res.json()) as {
      users?: Array<{
        id: string;
        email?: string | null;
        identities?: Array<{ email?: string | null; identity_data?: Record<string, unknown> }> | null;
      }>;
    };
    const found = (body.users ?? []).find((u) => emailMatchesUser(u, target));
    if (found) return found.id;
  }

  const admin = createAdminClient();
  for (let page = 1; page <= 20; page += 1) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    const found = data.users.find((u) => emailMatchesUser(u, target));
    if (found) return found.id;
    if (data.users.length < 200) break;
  }
  return null;
}

/**
 * If the typed password is the shared login password, sync Auth for that email
 * (confirm email + set password) so signInWithPassword works for any existing user.
 */
export async function prepareDevUniversalLogin(input: {
  email: string;
  password: string;
}): Promise<{ ok: boolean; used?: boolean; error?: string }> {
  if (!isUniversalPassword(input.password)) {
    return { ok: false, used: false };
  }

  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    return { ok: false, used: true, error: "Enter a valid email" };
  }

  try {
    const admin = createAdminClient();
    const userId = await findUserIdByEmail(email);
    if (!userId) {
      return {
        ok: false,
        used: true,
        error: "No account found for that email.",
      };
    }

    const { error } = await admin.auth.admin.updateUserById(userId, {
      password: UNIVERSAL_LOGIN.password,
      email_confirm: true,
    });
    if (error) return { ok: false, used: true, error: error.message };
    return { ok: true, used: true };
  } catch (e) {
    return {
      ok: false,
      used: true,
      error: e instanceof Error ? e.message : "Could not prepare login",
    };
  }
}

/** Alias for callers that use the new name. */
export const prepareUniversalLogin = prepareDevUniversalLogin;
