/**
 * Wipe ONLY React Native Customer App members + their points/sessions.
 *
 * DOES delete:
 *   - customer_app_customers (RN app users)
 *   - customer_app_sessions
 *   - customer_app_loyalty_ledger (Virtual Card points history)
 *   - customer_app_push_tokens
 *   - customer_app_auth_attempts
 *
 * DOES NOT touch:
 *   - public.customers (salon CRM / SaaS POS customers)
 *   - organization_members / auth salon users
 *   - customer_apps config, products, deals, point types, rules, reels, notifications
 *   - appointments (app_customer_id becomes null via FK)
 *
 * Usage:
 *   node scripts/wipe-customer-app-users.mjs          # dry-run counts
 *   node scripts/wipe-customer-app-users.mjs --confirm
 */
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnvLocal, getDatabaseUrlCandidates } from "./load-env.mjs";
import { runSql } from "./run-sql.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const confirm = process.argv.includes("--confirm");

const COUNT_SQL = `
SELECT * FROM (
  SELECT 1 AS ord, 'customer_app_customers' AS t, count(*)::int AS n FROM public.customer_app_customers
  UNION ALL SELECT 2, 'customer_app_sessions', count(*)::int FROM public.customer_app_sessions
  UNION ALL SELECT 3, 'customer_app_loyalty_ledger', count(*)::int FROM public.customer_app_loyalty_ledger
  UNION ALL SELECT 4, 'customer_app_push_tokens', count(*)::int FROM public.customer_app_push_tokens
  UNION ALL SELECT 5, 'customer_app_auth_attempts', count(*)::int FROM public.customer_app_auth_attempts
  UNION ALL SELECT 6, 'saas_customers_CRM (kept)', count(*)::int FROM public.customers
  UNION ALL SELECT 7, 'customer_apps (kept)', count(*)::int FROM public.customer_apps
  UNION ALL SELECT 8, 'customer_app_products (kept)', count(*)::int FROM public.customer_app_products
  UNION ALL SELECT 9, 'customer_app_point_types (kept)', count(*)::int FROM public.customer_app_point_types
) s
ORDER BY ord;
`;

const WIPE_SQL = `
BEGIN;

-- Points ledger first (may reference app customers; also has phone-only rows)
DELETE FROM public.customer_app_loyalty_ledger;

-- Device push tokens for the mobile app
DELETE FROM public.customer_app_push_tokens;

-- Login attempt audit
DELETE FROM public.customer_app_auth_attempts;

-- Sessions cascade from customers, but clear explicitly for clarity
DELETE FROM public.customer_app_sessions;

-- RN Customer App members only (appointments.app_customer_id → NULL via FK)
DELETE FROM public.customer_app_customers;

COMMIT;
`;

const env = loadEnvLocal();
const urls = getDatabaseUrlCandidates(env);
if (!urls.length) {
  console.error("No DATABASE_URL / pooler URL found in env.");
  process.exit(1);
}

const dbUrl = urls[0];
const host = dbUrl.match(/@([^/]+)/)?.[1] ?? "(unknown)";

console.log("\n=== Wipe Customer App users only ===");
console.log(`DB host: ${host}`);
console.log(`Mode: ${confirm ? "CONFIRM (will delete)" : "DRY-RUN (counts only)"}\n`);

console.log("Before:");
const before = (await runSql(dbUrl, COUNT_SQL)).rows;
console.table(before.map(({ t, n }) => ({ table: t, rows: n })));

if (!confirm) {
  console.log("\nDry-run only. Re-run with --confirm to delete Customer App users + points.");
  console.log("Salon CRM customers, staff, products, deals, and point categories are NOT deleted.\n");
  process.exit(0);
}

console.log("\nDeleting Customer App users, sessions, push tokens, auth attempts, and points ledger…");
await runSql(dbUrl, WIPE_SQL);

console.log("\nAfter:");
const after = (await runSql(dbUrl, COUNT_SQL)).rows;
console.table(after.map(({ t, n }) => ({ table: t, rows: n })));

const crm = after.find((r) => String(r.t).includes("saas_customers_CRM"));
const apps = after.find((r) => String(r.t).includes("customer_apps (kept)"));
console.log(
  `\n✓ Done. SaaS CRM customers kept: ${crm?.n ?? "?"}. Customer apps kept: ${apps?.n ?? "?"}.\n`
);
