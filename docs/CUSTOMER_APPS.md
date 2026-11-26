# Customer App Management — next-level guide

## Roles

| Role | Who in Beautora | What they do |
|------|-----------------|--------------|
| **Super Admin** | Platform admin email (`/platform`) | Enable / configure / publish / suspend / deactivate customer apps for any salon |
| **Client Admin** | Salon **OWNER** or **ADMIN** | Edit permitted settings on `/customer-app`, publish when ready |
| **Customer** | Mobile app + web `/a/[slug]` | Book/browse via Customer API (published apps only) |

Salon staff (cashier, etc.) do not manage the customer app.

## Lifecycle

```text
Super Admin enables → setup_required (draft)
  → checklist complete → Publish → published
  → Suspend → suspended (API 403, history kept)
  → Deactivate → deactivated
```

Mobile and Customer API only serve **`published`** config.

## Website surfaces

| URL | Audience |
|-----|----------|
| `/platform/customer-apps` | Super Admin list |
| `/platform/customer-apps/[id]` | Super Admin detail |
| `/customer-app` | Salon owner/admin |
| `/a/[slug]` | Web preview / light customer UI |
| `/api/customer/v1/*` | Mobile + integrations |

## Mobile (live API only — one app for all stores)

Folder: `apps/customer-mobile` (Expo React Native). Demo/static mode is removed — all screens call `/api/customer/v1/*`.

1. Apply customer-app + loyalty + auth + identity migrations in Supabase.
2. Super Admin enables apps at `/platform/customer-apps` — **slug is auto-set from the store and locked**.
3. Publish, then configure products, reels, deals, points under salon `/customer-app`.
4. In `apps/customer-mobile/.env` set only:
   - `EXPO_PUBLIC_API_URL=…` (Beautora origin / LAN IP)
5. `cd apps/customer-mobile && npm i && npx expo start --clear`
6. Mobile opens **Choose your salon** (`GET /api/customer/v1/stores`) — no env slug required.

Slug is the fixed public API identity (`?app=` / `x-beautora-app-slug`), derived from the organization at enable time. Not editable in admin.

## Live catalog + in-app notifications

When salon staff add/publish **products**, **deals**, **reels**, **points rules**, **point types**, or **leaderboard** settings:

1. Features are enabled on the published config (no full republish required)
2. A published inbox row is created under Notifications (`customer_app_notifications`)
3. Published API cache is invalidated
4. Mobile re-syncs on open / every ~45s / pull-to-refresh via `syncCustomerAppBundle()`

Push (FCM/APNs) is not wired yet — alerts appear in the app Notifications inbox + Home bell.

## Booking sync

`POST /api/customer/v1/bookings` calls existing `createOnlineBooking` → same `appointments` row visible in salon Appointments / POS.

## Virtual Card on POS

When Super Admin enables the Customer App for a store **and** salon publishes it with **loyalty enabled** (App → Points & rules):

1. POS shows a **Virtual Card** panel (next to customer picker).
2. Receptionist selects a CRM customer with phone → **balance**, redeemable value, rules, and recent ledger load.
3. Live previews: points this cart will **earn**, and discount from the redeem amount entered.
4. **Redeem points** → snaps to whole currency units (remainder kept), caps to open cart value, deducts ledger + applies checkout discount (`redeem_points_per_currency`).
5. **Add / adjust points** → manual grant (same ledger as App dashboard). New cards get **welcome bonus** once when configured.
6. **QR token** from the mobile Virtual Card can be pasted for desk redeem (single-use nonce).
7. After a completed sale, points are **auto-awarded** from the same rules (`points_per_currency` + booking/product bonuses).

Shared math: `lib/customer-apps/loyalty-math.ts` · actions: `lib/actions/pos-loyalty.ts` · UI: `components/features/pos/pos-virtual-card.tsx`

Customers may register in the **mobile app** or in-house (POS CRM customer + phone). Phone remains a lookup key; each registered member also gets:

| Field | Example | Purpose |
|-------|---------|---------|
| **User ID** (`user_code`) | `HC-4K7M2N` | Short human-style unique ID (shown on card) |
| **Username** | `ayesha.khan` / `ayesha.khan2` | Unique handle when names collide |
| **Card number** | `6281 4829 0176 6428` | Unique 16-digit loyalty card (SHOW/HIDE on card) |

Migration: `20261125120000_customer_app_identity.sql` · generator: `lib/customer-apps/customer-identity.ts`

## Customer types (store level)

| Type | Where managed | Where visible |
|------|---------------|---------------|
| **In-house** | SaaS → Customers | SaaS Customers + POS |
| **App** | Mobile registration / Customer App → App customers | App dashboard + POS (as App) |
| **Linked** | Same person in both tables (`salon_customer_id`) | SaaS + App dashboard + POS |

POS loads a **unified store list** (CRM + app members). Selecting an App-only member creates/links the CRM row so checkout still uses `customers.id`.

Migration: `20261125130000_customer_origin_type.sql` · logic: `lib/customers/store-customers.ts`

## Salon owner dashboard (`/customer-app`)

Tabs: **Branding** · **Points rules** · **Leaderboard** · **Products in app** · **Reels**

Set earn/redeem rules here first — POS and mobile both read the same `customer_app_loyalty_rules` + ledger.

Extra APIs: `/api/customer/v1/loyalty`, `/leaderboard`, `/reels`, `/products`, `/auth/*`

Also run migrations: `20261017140000_customer_app_loyalty_reels.sql`, `20261124120000_customer_app_auth_pin.sql`

## Still to build (next iterations)

- SMS / email OTP for phone & email verification + secure PIN recovery
- In-feed video player (expo-av)

