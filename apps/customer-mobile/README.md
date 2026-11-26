# Hair and Care — Customer Mobile

Expo / React Native app for **Hair & Care Salon** only.  
Starts at **Register / Log in**; returning users with a saved session open the **app home** directly.

## Screens

| Screen | What it does |
|--------|----------------|
| **Register** | Full name, phone (+ country code), email, 6-digit PIN → theme |
| **Login** | Phone or email + 6-digit PIN (server session token) |
| **Home** | Brand hero, virtual card, notifications, next visit, deals/reels |
| **Shop** | Deals + products from App catalog |
| **Rewards** | Virtual card + QR, points rules, history, leaderboard |
| **More** | Profile, Appearance, Notifications, bookings, Log out |
| **Reels** | Full-screen vertical feed from App reels |
| **Book** | Online appointments via Customer API |

## Setup

```bash
cd apps/customer-mobile
cp .env.example .env
```

Env files (separate by mode):

| File | Used when | API |
|------|-----------|-----|
| `.env.development` | `npx expo start` | `http://localhost:3000` |
| `.env.production` | EAS build / `expo export` | `http://158.220.118.8` |

| Variable | Meaning |
|----------|---------|
| `EXPO_PUBLIC_API_URL` | Beautora Next.js origin (no trailing slash). |
| `EXPO_PUBLIC_APP_SLUG` | Locked Customer App slug (`hair-care` for Hair & Care). |

```bash
npm install
npx expo start --clear
```

## Before opening the app

1. Salon publishes the Customer App in Beautora (`/customer-app` → Publish)  
2. Point `EXPO_PUBLIC_API_URL` at your running Beautora server  
3. Open the mobile app → Register or Log in  

## Notes

- Restart Expo with `--clear` after changing `.env`.  
- Publish status must be **published** or the app cannot sync catalog data.
