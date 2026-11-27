# Client demo — how to share Hair & Care app

You need **two things live**:

1. **Beautora API** (Next.js) on a public HTTPS URL  
2. **Customer app** `hair-care` **Published** on that same production database  

Then pick how the client opens the mobile UI.

---

## Production URLs (locked in builds)

| Piece | URL |
|-------|-----|
| Beautora API / website | `http://158.220.118.8` |
| Customer app slug | `hair-care` |

`.env.production` + `eas.json` bake **`EXPO_PUBLIC_API_URL=http://158.220.118.8`** into every production/preview build.  
Local `npx expo start` still uses `.env.development` → localhost.

When Contabo has HTTPS on the domain, change both files to `https://www.beautora.app`.

---

## Option A — Fastest demo (web link, no install)

Best for “open this URL on phone/laptop”.

1. Build with production API baked in:

```bash
cd apps/customer-mobile
npm run build:web:prod
```

Output: `apps/customer-mobile/dist/` (API URL already inside the JS).

2. Upload `dist/` to Vercel / Netlify / Cloudflare Pages / any static host, **or** put it under Nginx on Contabo (e.g. `http://158.220.118.8/app/`).

3. Send the client that hosted link (not localhost).

Notes:
- Works in mobile browser.
- Not a Play Store / App Store install — fine for demos.

---

## Option B — Android download link (APK)

Best for “install the real app on Android”.

### One-time setup

```bash
cd apps/customer-mobile
npm i -g eas-cli
npx eas login
npx eas build:configure
```

In [expo.dev](https://expo.dev) create/link project **hair-and-care-customer**.

Set production API for the build (EAS secrets or env when building):

API URL is already in `eas.json` (`preview` / `production` → `http://158.220.118.8`).  
Optional EAS secret (overrides file if set):

```bash
npx eas secret:create --name EXPO_PUBLIC_API_URL --value http://158.220.118.8 --scope project
```

### Build preview APK

Repo root has `.easignore` so EAS does **not** upload `device_agent`, `.next`, or the Next.js app (keeps the archive small).

```bash
cd apps/customer-mobile
npm run build:apk
```

If the archive is still huge, cancel and confirm you’re in `apps/customer-mobile` and that `.easignore` exists at the **repo root** (`SaaS_Salon/.easignore`).

When it finishes, Expo gives you a **download URL**.  
Send that link to the client → they install the APK (may need “Install unknown apps”).

---

## Option C — iOS (TestFlight)

Needs an **Apple Developer** account (~$99/year).

```bash
npx eas build -p ios --profile preview
npx eas submit -p ios
```

Then invite the client’s Apple ID in TestFlight.

---

## Option D — App Stores (later)

- Android: `eas build -p android --profile production` → Play Console internal testing / production  
- iOS: production build → App Store Connect  

Use this after the demo, not for a same-day client check.

---

## Checklist before you send any link

- [ ] Contabo Beautora online (`http://158.220.118.8` — switch to HTTPS domain later)
- [ ] CORS allows your web demo origin (already set for Customer API)
- [ ] In production admin → `/customer-app` → **Publish live** for Hair & Care
- [ ] Mobile `.env.production` / `eas.json` point at that origin (no trailing slash)
- [ ] Mobile `EXPO_PUBLIC_APP_SLUG=hair-care`
- [ ] Test register / login / book / reels yourself first

---

## What to tell the client

**Web demo**  
“Open this link on your phone: …”

**Android APK**  
“Open this link on Android, download, allow install from browser, then open Hair and Care.”

**Do not** send `localhost` or `192.168.x.x` links — those only work on your PC/network.
