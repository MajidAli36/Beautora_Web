import { caAdmin } from "@/lib/customer-apps/admin";
import {
  ensureCustomerFromBooking,
  normalizeBookingPhone,
  phoneLookupVariants,
} from "@/lib/customers/ensure-from-booking";

export type StoreCustomerType = "INHOUSE" | "APP" | "LINKED";

export type StoreCustomerOption = {
  /** Always a salon CRM customers.id after resolve. Provisional search may use app:uuid. */
  id: string;
  first_name: string;
  last_name: string | null;
  phone: string | null;
  customerType: StoreCustomerType;
  appCustomerId?: string | null;
  userCode?: string | null;
  username?: string | null;
};

function appProvisionalId(appCustomerId: string) {
  return `app:${appCustomerId}`;
}

export function isAppProvisionalId(id: string) {
  return id.startsWith("app:");
}

export function parseAppProvisionalId(id: string): string | null {
  if (!isAppProvisionalId(id)) return null;
  return id.slice(4) || null;
}

function deriveType(input: {
  hasCrm: boolean;
  hasAppLink: boolean;
  origin?: string | null;
}): StoreCustomerType {
  if (input.hasCrm && input.hasAppLink) return "LINKED";
  if (!input.hasCrm && input.hasAppLink) return "APP";
  if (input.origin === "APP") return "APP";
  return "INHOUSE";
}

/**
 * Ensure an app customer has a salon CRM row and salon_customer_id link.
 * POS / sales always need customers.id.
 */
export async function ensureLinkedCrmForAppCustomer(input: {
  organizationId: string;
  appCustomerId: string;
}): Promise<StoreCustomerOption> {
  const admin = caAdmin();
  const { data: appRow, error } = await admin
    .from("customer_app_customers")
    .select(
      "id, first_name, last_name, phone, email, salon_customer_id, user_code, username, organization_id, is_active"
    )
    .eq("id", input.appCustomerId)
    .eq("organization_id", input.organizationId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!appRow || !appRow.is_active) {
    throw new Error("App customer not found for this store.");
  }

  if (appRow.salon_customer_id) {
    const { data: crm } = await admin
      .from("customers")
      .select("id, first_name, last_name, phone, customer_origin")
      .eq("id", appRow.salon_customer_id)
      .eq("organization_id", input.organizationId)
      .is("deleted_at", null)
      .maybeSingle();
    if (crm) {
      return {
        id: crm.id,
        first_name: crm.first_name,
        last_name: crm.last_name,
        phone: crm.phone,
        customerType: "LINKED",
        appCustomerId: appRow.id,
        userCode: appRow.user_code,
        username: appRow.username,
      };
    }
  }

  const ensured = await ensureCustomerFromBooking(admin, input.organizationId, {
    firstName: appRow.first_name || "Guest",
    lastName: appRow.last_name || "",
    phone: appRow.phone,
    email: appRow.email,
    notes: "Created from customer app member",
  });
  if ("error" in ensured) throw new Error(ensured.error);

  await admin
    .from("customers")
    .update({ customer_origin: "APP" })
    .eq("id", ensured.customerId)
    .eq("organization_id", input.organizationId);

  await admin
    .from("customer_app_customers")
    .update({ salon_customer_id: ensured.customerId })
    .eq("id", appRow.id);

  return {
    id: ensured.customerId,
    first_name: appRow.first_name || "Guest",
    last_name: appRow.last_name || null,
    phone: appRow.phone,
    customerType: "LINKED",
    appCustomerId: appRow.id,
    userCode: appRow.user_code,
    username: appRow.username,
  };
}

/** Resolve picker selection: CRM uuid or app:uuid provisional. */
export async function resolveStoreCustomerSelection(input: {
  organizationId: string;
  selectionId: string;
}): Promise<StoreCustomerOption | null> {
  const appId = parseAppProvisionalId(input.selectionId);
  if (appId) {
    return ensureLinkedCrmForAppCustomer({
      organizationId: input.organizationId,
      appCustomerId: appId,
    });
  }

  const admin = caAdmin();
  const { data: crm } = await admin
    .from("customers")
    .select("id, first_name, last_name, phone, customer_origin")
    .eq("id", input.selectionId)
    .eq("organization_id", input.organizationId)
    .is("deleted_at", null)
    .maybeSingle();
  if (!crm) return null;

  const { data: appLink } = await admin
    .from("customer_app_customers")
    .select("id, user_code, username")
    .eq("organization_id", input.organizationId)
    .eq("salon_customer_id", crm.id)
    .eq("is_active", true)
    .limit(1)
    .maybeSingle();

  return {
    id: crm.id,
    first_name: crm.first_name,
    last_name: crm.last_name,
    phone: crm.phone,
    customerType: deriveType({
      hasCrm: true,
      hasAppLink: Boolean(appLink),
      origin: crm.customer_origin,
    }),
    appCustomerId: appLink?.id ?? null,
    userCode: appLink?.user_code ?? null,
    username: appLink?.username ?? null,
  };
}

/**
 * Recent store customers for POS: in-house CRM + linked + unlinked app members.
 */
export async function listRecentStoreCustomers(
  organizationId: string,
  limit = 40
): Promise<StoreCustomerOption[]> {
  const admin = caAdmin();
  const half = Math.max(10, Math.floor(limit / 2));

  const [{ data: crmRows }, { data: appRows }] = await Promise.all([
    admin
      .from("customers")
      .select("id, first_name, last_name, phone, customer_origin, created_at")
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(limit),
    admin
      .from("customer_app_customers")
      .select(
        "id, first_name, last_name, phone, salon_customer_id, user_code, username, created_at"
      )
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(half),
  ]);

  const linkedByCrm = new Map<
    string,
    { id: string; user_code: string | null; username: string | null }
  >();
  for (const a of appRows ?? []) {
    if (a.salon_customer_id) {
      linkedByCrm.set(a.salon_customer_id, {
        id: a.id,
        user_code: a.user_code,
        username: a.username,
      });
    }
  }

  // Fill link map for CRM rows not in recent app slice
  const crmIds = (crmRows ?? []).map((c) => c.id);
  if (crmIds.length) {
    const { data: moreLinks } = await admin
      .from("customer_app_customers")
      .select("id, salon_customer_id, user_code, username")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .in("salon_customer_id", crmIds);
    for (const a of moreLinks ?? []) {
      if (a.salon_customer_id && !linkedByCrm.has(a.salon_customer_id)) {
        linkedByCrm.set(a.salon_customer_id, {
          id: a.id,
          user_code: a.user_code,
          username: a.username,
        });
      }
    }
  }

  const byKey = new Map<string, StoreCustomerOption>();

  for (const c of crmRows ?? []) {
    const link = linkedByCrm.get(c.id);
    byKey.set(c.id, {
      id: c.id,
      first_name: c.first_name,
      last_name: c.last_name,
      phone: c.phone,
      customerType: deriveType({
        hasCrm: true,
        hasAppLink: Boolean(link),
        origin: c.customer_origin,
      }),
      appCustomerId: link?.id ?? null,
      userCode: link?.user_code ?? null,
      username: link?.username ?? null,
    });
  }

  for (const a of appRows ?? []) {
    if (a.salon_customer_id && byKey.has(a.salon_customer_id)) continue;
    if (a.salon_customer_id) {
      // Linked but CRM not in recent slice — still expose via CRM id
      byKey.set(a.salon_customer_id, {
        id: a.salon_customer_id,
        first_name: a.first_name || "Guest",
        last_name: a.last_name || null,
        phone: a.phone,
        customerType: "LINKED",
        appCustomerId: a.id,
        userCode: a.user_code,
        username: a.username,
      });
      continue;
    }
    // Unlinked app-only — provisional id until selected in POS
    const key = appProvisionalId(a.id);
    byKey.set(key, {
      id: key,
      first_name: a.first_name || "Guest",
      last_name: a.last_name || null,
      phone: a.phone,
      customerType: "APP",
      appCustomerId: a.id,
      userCode: a.user_code,
      username: a.username,
    });
  }

  return [...byKey.values()].slice(0, limit);
}

/** Search CRM + app customers for POS typeahead. */
export async function searchStoreCustomers(
  organizationId: string,
  search: string,
  limit = 25
): Promise<StoreCustomerOption[]> {
  const q = search.trim();
  if (q.length < 1) return [];
  const admin = caAdmin();
  const safe = q.replace(/[%_]/g, " ").replace(/\s+/g, " ").trim();
  if (!safe) return [];

  const words = safe.split(" ").filter(Boolean);
  const byKey = new Map<string, StoreCustomerOption>();

  const mergeCrm = async (rows: {
    id: string;
    first_name: string;
    last_name: string | null;
    phone: string | null;
    customer_origin?: string | null;
  }[]) => {
    if (!rows.length) return;
    const ids = rows.map((r) => r.id);
    const { data: links } = await admin
      .from("customer_app_customers")
      .select("id, salon_customer_id, user_code, username")
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .in("salon_customer_id", ids);
    const linkMap = new Map(
      (links ?? [])
        .filter((l) => l.salon_customer_id)
        .map((l) => [l.salon_customer_id as string, l])
    );
    for (const c of rows) {
      const link = linkMap.get(c.id);
      byKey.set(c.id, {
        id: c.id,
        first_name: c.first_name,
        last_name: c.last_name,
        phone: c.phone,
        customerType: deriveType({
          hasCrm: true,
          hasAppLink: Boolean(link),
          origin: c.customer_origin,
        }),
        appCustomerId: link?.id ?? null,
        userCode: link?.user_code ?? null,
        username: link?.username ?? null,
      });
    }
  };

  const crmBase = () =>
    admin
      .from("customers")
      .select("id, first_name, last_name, phone, customer_origin")
      .eq("organization_id", organizationId)
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(limit);

  const crmSearches = [
    crmBase().ilike("first_name", `%${safe}%`),
    crmBase().ilike("last_name", `%${safe}%`),
    crmBase().ilike("phone", `%${safe}%`),
  ];
  if (words.length >= 2) {
    crmSearches.push(
      crmBase()
        .ilike("first_name", `%${words[0]}%`)
        .ilike("last_name", `%${words.slice(1).join(" ")}%`)
    );
  }
  const normalized = normalizeBookingPhone(q);
  if (normalized) {
    for (const variant of phoneLookupVariants(normalized)) {
      if (!variant) continue;
      crmSearches.push(crmBase().eq("phone", variant));
      crmSearches.push(crmBase().ilike("phone", `%${variant}%`));
    }
  }

  const crmResults = await Promise.all(crmSearches);
  for (const res of crmResults) {
    if (!res.error) {
      await mergeCrm((res.data ?? []) as never[]);
    }
  }

  const appBase = () =>
    admin
      .from("customer_app_customers")
      .select(
        "id, first_name, last_name, phone, salon_customer_id, user_code, username"
      )
      .eq("organization_id", organizationId)
      .eq("is_active", true)
      .order("created_at", { ascending: false })
      .limit(limit);

  const appSearches = [
    appBase().ilike("first_name", `%${safe}%`),
    appBase().ilike("last_name", `%${safe}%`),
    appBase().ilike("phone", `%${safe}%`),
    appBase().ilike("username", `%${safe}%`),
    appBase().ilike("user_code", `%${safe}%`),
  ];
  if (normalized) {
    for (const variant of phoneLookupVariants(normalized)) {
      if (!variant) continue;
      appSearches.push(appBase().eq("phone", variant));
      appSearches.push(appBase().ilike("phone", `%${variant}%`));
    }
  }

  const appResults = await Promise.all(appSearches);
  for (const res of appResults) {
    if (res.error) continue;
    for (const a of res.data ?? []) {
      if (a.salon_customer_id) {
        if (byKey.has(a.salon_customer_id)) {
          const prev = byKey.get(a.salon_customer_id)!;
          byKey.set(a.salon_customer_id, {
            ...prev,
            customerType: "LINKED",
            appCustomerId: a.id,
            userCode: a.user_code,
            username: a.username,
          });
        } else {
          byKey.set(a.salon_customer_id, {
            id: a.salon_customer_id,
            first_name: a.first_name || "Guest",
            last_name: a.last_name || null,
            phone: a.phone,
            customerType: "LINKED",
            appCustomerId: a.id,
            userCode: a.user_code,
            username: a.username,
          });
        }
        continue;
      }
      const key = appProvisionalId(a.id);
      if (!byKey.has(key)) {
        byKey.set(key, {
          id: key,
          first_name: a.first_name || "Guest",
          last_name: a.last_name || null,
          phone: a.phone,
          customerType: "APP",
          appCustomerId: a.id,
          userCode: a.user_code,
          username: a.username,
        });
      }
    }
  }

  return [...byKey.values()].slice(0, limit);
}
