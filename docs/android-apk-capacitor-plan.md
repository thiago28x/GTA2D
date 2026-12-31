# Android APK Plan (Capacitor)

Status: **Play Store Closed Testing — `versionCode 3` (`1.0.2`, `online.turbovice.game`)**  
Scope: **Android APK / Play Store first** (platform feature-flag switchboard already supports `web` | `android` | `ios` for future iOS).  
Stack: Bun + Express/HTTP + WebSockets + Vanilla ES Modules + Three.js backend/client (`vice-key-mmo` / Turbo Vice).  
Billing policy: **v1 Play Store release ships with zero IAPs** (Showroom/Payments/Stripe hidden on mobile); later **Stripe stays on Web**, **Google Play Billing** is added inside the Android store APK.

## Current Implementation Status (2026-12-30)

- **Phase 0 (Real-Phone Spike):** ✅ **PASSED on Samsung Galaxy A25.**
- **Phase 1 (Production Shell, CORS, Orientation, Platform Flags):** ✅ **DONE**
  - `server/config.js`: allows Capacitor's `https://localhost` origin in `corsOrigins` by default (`ALLOW_CAPACITOR_ORIGIN=false` opt-out).
  - `shared/platform-runtime.js`: `getPlatform()` (`web` | `android` | `ios`), `PLATFORM_FEATURES` switchboard (`casinoInterior`, `externalStore`, `webGoogleAuth` — all `true` on web, `false` on `android`/`ios`, overridable via `window.__GAME_CONFIG__.features`), `isInteriorEnterable()`.
  - `game3d/mobile-orientation.js` & `server/game-bundle.js`: skip CSS-rotated `#landscapeGame` iframe and fullscreen button on mobile apps; keep modulepreload enabled.
  - `mobile/android/.../AndroidManifest.xml` & `MainActivity.java`: portrait default + `windowSoftInputMode="adjustResize"` + `alwaysRetainTaskState="true"` for signup/lobby/menus; automatic switch to `sensorLandscape` + immersive fullscreen + `FLAG_KEEP_SCREEN_ON` when entering `game.html`.
  - `game3d/main.js`: Casino (`luckyTideCasino`) door marker and entry disabled on `android` and `ios` (`isInteriorEnterable`), while exterior stays visible and web is unchanged.
- **Phase 2 (Local Bundle & Daily Updates):** 🟡 **Bundling DONE / OTA PENDING**
  - ✅ `scripts/build-mobile-web.mjs`: builds player-facing pages + minified `game3d/bundle/*` into `mobile/www/` (excludes admin/authoring/`showroom.html`/`payments.html` and excludes 69.67 MB `assets/music/`, which streams from `https://turbovice.online` via `game3d/music-controller.js`).
  - ✅ `mobile/capacitor.config.ts` supports `CAPACITOR_MODE=bundled` (local `https://localhost`) and `CAPACITOR_MODE=remote` (live URL).
  - ⬜ **Next thread:** Self-hosted OTA live-update manifest & updater so daily JS/CSS updates don't require a Play Store upload.
- **Phase 3 (Auth & Native Polish):** 🟡 **Shell Polish DONE / Native Google Auth & Offline Banner PENDING**
  - ✅ Dark `#17142b` launch splash (`colors.xml`, `styles.xml`), hardware Back button handler (`turbovice:back` → `goBack()` → double-back exit toast), external links routed to system browser (blocking `showroom.html`/`payments.html`/Stripe URLs), `turbovice:app-state` pause/resume events.
  - ✅ Web Google Sign-In (`#googleAuthSection`) hidden on Android v1 (`webGoogleAuth: false`) to prevent broken WebView popup rejections.
  - ⬜ **Next thread:** Wire Android Credential Manager (`androidx.credentials` + `googleid`) in `MainActivity.java` + `shared/landing-page.js` behind a feature flag (activate after Play App Signing SHA-1 is added to Google Cloud Console) + offline/reconnect banner.
- **Phase 4 (Google Play Billing):** 🟡 **v1 Store Gating DONE / Backend & BillingClient PENDING**
  - ✅ All Showroom, Payments, and Stripe links/CTAs hidden on `android`/`ios` via `externalStore: false` (`shared/landing-page.js`, `lobby.js`, `game3d/collector-garage-ui.js`, `game3d/dockside-phone.js`, `game3d/waifu-app.js`).
  - ⬜ **Next thread:** Postgres migrations + `POST /api/shop/google-play/verify`, `POST /api/waifus/google-play/verify`, `POST /api/billing/google-play/rtdn` + mocked unit tests. *(Hold adding `com.android.vending.BILLING` permission to `AndroidManifest.xml` until ready to declare IAPs in Play Console.)*
- **Phase 5 (Android FCM Push):** 🟡 **Code & Local Firebase Config DONE / Live Device & Prod Rollout PENDING:** `030_waifu_push_fcm.sql` (`waifu_push_fcm_devices`), `POST /api/waifus/push/fcm-subscribe` & `fcm-unsubscribe`, FCM HTTP v1 dispatch + `UNREGISTERED` cleanup in `server/services/waifu-push.js`, `@capacitor/push-notifications` + contextual `POST_NOTIFICATIONS` permission + tap deep-linking in `game3d/waifu-app.js`, `dockside-phone.js`, `lobby.js`, and `MainActivity.java`. Firebase project `turbovice-54c7c` wired locally (`mobile/android/app/google-services.json`, `.secrets/turbovice-54c7c-firebase-adminsdk.json` via `WAIFU_FCM_SERVICE_ACCOUNT_FILE` — gitignored).
  - ⬜ **Pending:** Sideload & test real-device FCM registration/delivery (`npm run install:debug:bundled`), set `WAIFU_FCM_*` in production `.env`, and declare `POST_NOTIFICATIONS` in Play Console before uploading a new `.aab`.
- **Phase 6 (Hardening):** 🟡 **Diagnostics & Map Fallback DONE / Remaining Polish PENDING**
  - ✅ Fixed 38% bundled AAB boot failure caused by missing CORS headers on static Nginx `/data/island-maps/*.json`: added CORS-enabled `GET /api/region-map/:regionId` on Bun, automatic fallback to bundled local `mobile/www/data/island-maps/*.json` on CORS/404/schema mismatch (`shared/region-map-request.js`, `shared/island-map-schema.js`, `game3d/bootstrap.js`, `game3d/main.js`), and bundled `assets/music/sfx/` (`scripts/build-mobile-web.mjs`).
  - ✅ Added release-build client error telemetry (`shared/client-error-reporter.js`, `POST /api/client-errors`, `GET /admin/client-errors`, **Client errors** card in `admin.html` / `admin.js`, and on-screen diagnostic summary + **Retry** / **Back to lobby** buttons on `#loadingScreen.error`).
  - ⬜ **Remaining:** WebGL context-lost/restored recovery on app switch, Phone Gallery IndexedDB quota error handling, and `platform`/`appVersion` analytics metadata.
- **Phase 7 (Release & Play Store Compliance):** ✅ **v1 DONE (in Play Console Testing)**
  - ✅ Branded Turbo Vice adaptive icons + `mobile/play-store-icon-512.png`.
  - ✅ Public `privacy.html` (`https://turbovice.online/privacy.html`) + in-app & web account deletion (`POST /auth/delete-account`, Memory + PG, Lobby Delete account button).
  - ✅ Release upload keystore (`mobile/scripts/generate-upload-keystore.ps1`, gitignored `upload-keystore.jks` & `keystore.properties`), `mobile/scripts/build-release-aab.ps1` (`npm run build:release`), signed `app-release.aab` (`versionCode 2`, `1.0.1`, `24.93 MB`, WebView debugging disabled in release).
  - ✅ Reviewer demo account created & onboarded on live `https://turbovice.online` (`GoogleTest` / `googletest@turbovice.online`).
  - ✅ Tests: `bun test server/test/mobile-platform.test.js server/test/mobile-orientation.test.js` (11 pass, 0 fail).

> **Note on Closed Testing updates:** Uploading new `.aab` builds during the 14-day / 12-tester Closed Testing window does **not** reset the 14-day clock. Just keep `BILLING` and `POST_NOTIFICATIONS` permissions out of `AndroidManifest.xml` until Play Console declarations are updated for them.

---

## High-Level Architecture

- **Backend stays unchanged on your server:** Bun, Postgres, WebSockets, game rooms, static CDN, Stripe webhooks, and auth stay hosted online. Nothing from `server/` runs inside the APK.
- **Mobile app wraps the web client only:** Capacitor provides an Android shell (Android System WebView + native plugin bridge) for the game frontend.
- **Same player accounts & world:** Web and Android players share the exact same database, accounts, wallets, garages, missions, and multiplayer rooms.

```text
Web Browser / PWA ──HTTPS/WSS──► Bun Server (API + WS + Postgres) ◄──HTTPS/WSS── Android APK (Capacitor)
       │                                │                  │                             │
   Stripe Web                    Stripe Webhooks    Google Play API /              Google Play Billing
 (Checkout/Portal)                                    RTDN + FCM                   + Native Plugins
```

---

## Phase 0 — Real-Phone Performance Spike APK (GO / NO-GO Gate)

**Goal:** Get a real installable debug APK onto your actual Android phone as fast as possible with **zero** changes to backend business logic, billing, push, or daily deployment.

### Scope (intentionally minimal)
- Create a temporary/isolated Capacitor Android wrapper (e.g. `mobile/` folder, or separate scratch folder until approved) with:
  - `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`
  - `server.url` pointed directly at your live HTTPS staging/dev server (so you don't even have to solve asset bundling yet).
  - Landscape screen orientation set in `AndroidManifest.xml` (`android:screenOrientation="sensorLandscape"`).
- Enable Android WebView remote debugging (`setWebContentsDebuggingEnabled(true)` in debug builds) so you can inspect FPS, console errors, memory, and network from desktop Chrome (`chrome://inspect`).
- Build and sideload a debug APK via USB (`adb install`) or direct file transfer.

### Real-Phone Test Checklist
Test on your target phone (ideally also a lower-end/older Android phone if available):

1. **Performance & Thermals**
   - Cold boot time to playable world (compare side-by-side with Chrome on the same phone).
   - Average FPS and frame-time spikes while driving fast through Vice Key, near crowds/traffic, inside interiors, and on water.
   - 15–20 minute sustained play session: thermal throttling, battery drain, RAM usage, OOM kills.
   - Note Android System WebView version installed on the device.
2. **Rendering & Controls**
   - WebGL stability (context loss/restore after locking screen or switching apps).
   - Touch joystick, throttle/brake, handbrake, camera, and HUD responsiveness (compare vs. mobile Chrome).
   - Confirm how the current rotated iframe shell in `game3d/mobile-orientation.js` behaves when Android natively locks landscape (it should skip rotation cleanly, since height < width).
   - Pixel scale 1–3 visual crispness and aspect ratio / notch cutouts.
3. **Audio & Storage**
   - Web Audio engine/SFX/ambient playback after first tap and after app background/resume.
   - Phone Gallery IndexedDB persistence (take photos, force-close APK, reopen APK — verify photos survive).
4. **Networking & Auth**
   - WebSocket connection stability over Wi-Fi and cellular (switching networks, brief signal drop, reconnect).
   - Login flow (email/password vs. Google Sign-In — expect Google web popup to need Phase 3 native fix).
5. **Known WebView Delta**
   - Compare every metric directly against mobile Chrome on the *exact same phone and server build*.

### Go / No-Go Criteria
- **GO:** Playable frame rate on target phone, no frequent WebGL context loss/crashes, acceptable touch latency, audio works, WebSockets stay stable. → Proceed to Phases 1–7.
- **NO-GO / Investigate first:** Severe WebView-only slowdown, crashes/OOMs, or broken WebGL driver behavior that doesn't happen in Chrome. → Profile and fix root cause (or evaluate TWA fallback) *before* doing Phases 1–7.

### Phase 0 Real-Phone Result (Samsung Galaxy A25 — GO)
- **Performance / gameplay:** Runs fine on low-end Galaxy A25; in-game settings menu inside `game.html` works well in landscape.
- **Findings to fix in Phases 1–2:**
  1. **Signup & desktop-style landing/lobby menus are cramped in forced landscape** (the Android soft keyboard covers most of the screen when typing). **Fix in Phase 1:** unlock orientation on landing/lobby/signup/menu pages (portrait-friendly) and switch natively to `sensorLandscape` + immersive mode only when entering `game.html`.
  2. **App-switch reload / loading speed:** Switching away and back on a lower-RAM phone occasionally triggers a full WebView reload/loading screen. **Fix:** add `android:alwaysRetainTaskState="true"` + keep WebView state intact on focus changes (Phase 1), and bundle the JS/CSS/HTML shell locally inside the APK so reloads don't wait on network fetches (Phase 2).

---

## Phase 1 — Production Capacitor Shell & Repo Setup

Only start after Phase 0 passes.

### Repo Layout
- Add a dedicated `mobile/` workspace (keeps `package.json` and Bun server lean and avoids dragging Gradle/Android SDK concerns into server deploys):
  - `mobile/package.json` (Capacitor deps & build scripts)
  - `mobile/capacitor.config.ts`
  - `mobile/android/` (generated Android Studio project, committed after config stabilization)
  - `mobile/www/` (build output target populated by a copy/bundle script, gitignored)
- Add `.gitignore` entries for `mobile/android/app/build/`, `mobile/android/.gradle/`, `*.jks`, `*.keystore`, `keystore.properties`, and local Firebase config files with secrets.
- Record **Application ID** (e.g., `online.turbovice.game` — permanent once uploaded to Play Store).

### Server / Environment Wiring
- Read `server/config.js` and `server/http/util.js`:
  - Add Capacitor's Android origin (`https://localhost`) to `CORS_ORIGINS` so bundled APK API requests succeed.
  - Ensure WebSocket origin checks allow the Capacitor origin.
- Introduce a clean runtime config injected into the client (or read by client boot):
  - `apiBaseUrl`: `https://<your-api-domain>`
  - `wsBaseUrl`: `wss://<your-api-domain>`
  - `platform`: `"web"` | `"android"`
  - `appVersion` / `bundleVersion`
- On web, `apiBaseUrl` remains same-origin (`""`) so zero web behavior changes.

### Orientation & Fullscreen
- Lock native landscape in `AndroidManifest.xml` for the game activity (`sensorLandscape`). (index.html , landing.html , lobby.html, etc, are still portrait!)
- Update `game3d/mobile-orientation.js` so that when running inside Capacitor Android:
  - Skip the CSS-rotated `#landscapeGame` iframe wrapper and fullscreen prompt button (`setupLoadingFullscreen`), since the native app is already fullscreen and landscape.
  - Verify `game3d/page-entry.js` loads `bootstrap.js` directly inside the native WebView.
- Configure immersive sticky mode / hidden status & navigation bars + edge-to-edge safe areas (`viewport-fit=cover`).

---

## Phase 2 — Client Packaging & Daily Updates (Web + APK Coexistence)

Your requirement: **push web updates daily without forcing users to download a new APK every day.**

### Recommended Strategy: Bundled Shell + OTA Live Updates
1. **Static Client Build Script** (e.g., `scripts/build-mobile-web.mjs`):
   - Reuse `server/game-bundle.js` (`Bun.build`) to produce `page-entry.js`, `bootstrap.js`, `main.js`, `solo.js`, and `chunk-*.js`.
   - Include only player-facing pages & runtime assets (`game.html`, `lobby.html`, `setup.html`, `showroom.html`, `index.html`, required CSS, brand icons, core UI).
   - **Exclude** authoring/admin/web-checkout pages (`admin.html`, `map-editor.html`, `mission-dashboard.html`, `missions.html`, `translations.html`, `items.html`, `payments.html`, dev tools, raw docs/tests).
   - Rewrite root-relative `/api/*` and WS paths to use `apiBaseUrl` / `wsBaseUrl` when `platform === "android"`.
2. **Asset Size Split (APK vs. CDN):**
   - Keep the bundled APK/AAB well under Google Play size limits.
   - Bundle the JS/CSS/HTML shell + small critical UI assets locally for fast cold start.
   - Keep heavy/frequently-updated 3D models, textures, and map data served from your HTTPS CDN with immutable/versioned cache headers (let the WebView HTTP cache / Service Worker handle repeat loads).
3. **OTA Live Update Pipeline (Daily Updates):**
   - Integrate a Capacitor live-update plugin (e.g., **Capgo** self-hosted or managed, or a minimal custom updater backed by your CDN).
   - Flow:
     1. You deploy the daily web update as usual.
     2. CI/script packages the updated web bundle, hashes & signs it, and uploads it with a manifest version.
     3. On launch (or background resume), the APK checks the manifest, downloads the delta/bundle if newer, verifies hash/signature, and applies it on next launch (or prompts a quick reload if required).
     4. Automatic rollback to the last working bundle if the new bundle fails to boot before calling `appReady()`.
   - **Only rebuild/upload a new APK/AAB when:** native plugins, permissions, Android SDK targets, icons/splash, or the Capacitor runtime itself change.
4. **Mixed-Version Compatibility:**
   - Keep the server tolerant of slightly older client bundles during rollout windows (continue existing practice from `TODO-SYNC.md` where unknown catalog IDs do not abort world sync).
   - Use `/version` or `PROTOCOL_VERSION` mismatch to trigger a forced "Update required" reload / OTA fetch when breaking protocol changes happen.

---

## Phase 3 — Auth, Navigation & Native Shell Polish

### Authentication
- Current server auth (`server/http/auth-routes.js`) already uses `Authorization: Bearer <token>`, which works well in Capacitor (no fragile third-party cookies required).
- Store session tokens reliably using `@capacitor/preferences` (or Android Keystore-backed secure storage plugin) as the primary backing store, synced into the existing client auth module.
- **Google Sign-In on Android (TODO for v1.1 after Play App Signing):**
  - For Play Store v1, the web Google Identity Services button (`#googleAuthSection`) is hidden on Capacitor Android so reviewers never hit a broken WebView popup (Email/Password signup & login work cleanly).
  - Once v1 is uploaded and enrolled in **Play App Signing**, copy the Play App Signing **SHA-1** (and upload keystore SHA-1) into Google Cloud Console as an Android OAuth 2.0 Client ID for `online.turbovice.game`.
  - Wire Android **Credential Manager** (`androidx.credentials` + `com.google.android.libraries.identity.googleid:googleid`) in `MainActivity.java` + `shared/landing-page.js` passing the existing Web `GOOGLE_CLIENT_ID` as `serverClientId`, and post the returned ID token straight to the existing `POST /auth/google` endpoint.

### Native Lifecycle & UX Plugins
- `@capacitor/app`:
  - Handle Android hardware **Back button** cleanly (close open modal/phone app first → exit interior/menu → confirm before exiting game).
  - Handle `appStateChange` (pause/mute Web Audio when backgrounded, resume cleanly, refresh wallet/session state on foreground).
  - Deep link handling (optional, e.g., opening a notification straight to a companion chat).
- `@capacitor/status-bar` & splash screen (`@capacitor/splash-screen`): brand splash matching `#17142b` / `#2bb5b8` loading background so there's no white flash on cold boot.
- `@capacitor-community/keep-awake`: keep screen from dimming/sleeping while actively driving or playing.
- `@capacitor/browser`: open external links (Discord, support, privacy policy, terms) in Android Custom Tabs instead of trapping players inside the game WebView.
- `@capacitor/network`: detect offline/online transitions cleanly and show a clear reconnect state.
- `@capacitor/haptics` (optional, later): subtle feedback for UI taps / impacts.

---

## Phase 4 — Dual Billing: Stripe (Web) + Google Play Billing (Android)

**Rule:** Never display Stripe Checkout URLs or redirect users to external web payment pages for digital goods inside the Play Store APK.

### Platform Gating (Client)
- Add a single helper (e.g. `isPlayBillingPlatform()`): returns `true` only inside the Android Capacitor build.
- On **Web**: keep existing Stripe flows (`payments.html`, `server/services/heat-payments.js`, `server/services/waifu-billing.js`) 100% unchanged.
- On **Android APK**:
  - Replace checkout button actions with native Google Play Billing calls.
  - Hide `payments.html` links and Stripe customer-portal links; for subscription management, link to Google Play's native subscription management URL (`https://play.google.com/store/account/subscriptions`).
  - Fetch localized prices directly from Google Play (`queryProductDetails`) rather than hardcoding USD strings.

### Products to Register in Google Play Console
1. **Heat Packs (One-time consumable products)** — mirror `packs` in `server/services/heat-payments.js`:
   - `heat_200` → 200 Heat ($1.99 tier)
   - `heat_500` → 500 Heat ($4.99 tier)
   - `heat_1200` → 1,200 Heat ($9.99 tier)
   - `heat_2800` → 2,800 Heat ($19.99 tier)
2. **Companion Subscription (Auto-renewing subscription)** — mirror `turbovice_waifu` in `server/services/waifu-billing.js`:
   - `waifu_monthly` (monthly base plan, matching the current $3.99/mo tier)

### Backend Verification & Unified Ledger
Never trust client-side purchase success alone — **always verify `purchaseToken` server-side** using a Google Cloud Service Account + **Google Play Developer API (`androidpublisher`)**.

- **Schema additions (restart-safe SQL migrations):**
  - Add `provider` (`'stripe' | 'google_play'`), `external_token` (unique index), and `package_name` columns (or a companion `google_play_purchases` table linked to `payment_orders`) so Heat ledger idempotency stays rock-solid.
  - Add `billing_provider` (`'stripe' | 'google_play'`), `play_purchase_token`, and `play_order_id` to `waifu_accounts`.
- **Heat Pack Flow:**
  1. APK invokes native Google Play purchase flow with `obfuscatedAccountId` set to a server-derived opaque hash of `player_id`.
  2. APK sends `{ productId, purchaseToken }` to new `POST /api/shop/google-play/verify`.
  3. Server verifies the purchase with Google Play Developer API (`purchases.products.get`), checks state === purchased, checks `productId` matches an active pack, checks `purchaseToken` has never been granted before (DB unique constraint + `FOR UPDATE` transaction).
  4. Server inserts order row, mints Heat via existing `postHeat`, calls **consume** on Google Play (server-side or confirmed by client after server ack).
  5. Return updated wallet balance. Retry-safe: duplicate submissions return the existing receipt without double-minting.
- **Companion Subscription Flow:**
  1. Respect the existing consent & earned-contact gates (`WAIFU_CONSENT_REQUIRED`, `WAIFU_CONTACT_LOCKED`).
  2. Reject starting a Google Play subscription if the player already has an active **Stripe** subscription (and vice versa) — prevent accidental double billing.
  3. APK sends `{ productId, purchaseToken }` to `POST /api/waifus/google-play/verify`.
  4. Server verifies via `purchases.subscriptionsv2.get`, updates `waifu_accounts` (`paid_until`, `billing_status`, `billing_provider='google_play'`), and **acknowledges** the subscription within Google's 3-day window.
- **Server-to-Server Webhooks (RTDN):**
  - Configure Google Play **Real-time Developer Notifications (RTDN)** via Google Cloud Pub/Sub pushing to `POST /api/billing/google-play/rtdn` (verify Pub/Sub JWT signature).
  - Handle renewals, cancellations, grace periods, on-hold, revocations, and refunds — keep `waifu_accounts.paid_until` and `billing_status` in sync even when the player doesn't open the app.
  - Add a periodic **Voided Purchases API** check (daily job) to flag/reverse refunded Heat orders cleanly.

### Cross-Platform Balance / Subscription Rules
- Heat bought on Android is stored in the same server wallet and usable everywhere.
- Subscriptions bought on Android unlock companion access everywhere (web + Android).
- Managing/canceling happens on the platform where it was originally bought (Stripe Portal for Stripe subs; Play Store for Play subs).

### Capacitor Billing Plugin Choice
- Pick a maintained Google Play Billing v7+ Capacitor plugin (e.g., `@capgo/native-purchases`, `cordova-plugin-purchase`, or a small focused native Kotlin Capacitor plugin wrapping `com.android.billingclient:billing-ktx` directly so you have full control and zero subscription fee).

---

## Phase 5 — Native Push Notifications (Android FCM)

Current `server/services/waifu-push.js` uses `web-push` (VAPID endpoints in `waifu_push_devices`), which works for browsers/PWAs but **not** inside a Capacitor Android WebView.

- **Keep existing Web Push untouched** for web/PWA users.
- **Firebase Cloud Messaging (FCM) — Implemented in codebase:**
  - Installed `@capacitor/push-notifications` (`^9.0.3`) in `mobile/`, added `POST_NOTIFICATIONS` permission in `mobile/android/app/src/main/AndroidManifest.xml`, and set `PushNotifications.presentationOptions: []` in `mobile/capacitor.config.ts` so foreground updates go through the in-game phone UI without duplicate native alerts.
  - Updated `mobile/android/app/src/main/java/online/turbovice/game/MainActivity.java` to create the `turbovice_waifu` (`VISIBILITY_PRIVATE`) notification channel on Android 8+ and pass tapped notification `npc` payloads (`consumePendingWaifuNpc()` / `turbovice:waifu-open`) through `lobby.js` and `game3d/dockside-phone.js`.
  - Updated `game3d/waifu-app.js` and `shared/platform-runtime.js` to request notification permission **contextually** when the player clicks **Enable device notifications** in Waifu settings (never cold on launch), handle background token rotation, unregister on **Turn off device notifications** / **Remove every notification device**, and clean up tokens on logout (`lobby.js`, `shared/landing-page.js`).
  - **Firebase project & pending rollout tasks:** Firebase project `turbovice-54c7c` is created and wired locally (`mobile/android/app/google-services.json` + `.secrets/turbovice-54c7c-firebase-adminsdk.json` via `WAIFU_FCM_SERVICE_ACCOUNT_FILE`, both gitignored; `:app:processDebugGoogleServices` verified). **Pending:** (1) sideload & test live FCM registration/delivery on a real Android phone, (2) add `WAIFU_FCM_*` credentials to production server `.env`, and (3) declare `POST_NOTIFICATIONS` in Play Console before uploading a new `.aab`.
- **Backend changes — Implemented:**
  - `server/db/migrations/030_waifu_push_fcm.sql`: adds `waifu_push_fcm_devices` (`token`, `player_id`, `platform`, `updated_at`) with `ON DELETE CASCADE`, 5-device-per-player cap, and owner-only conflict updates.
  - `server/http/waifu-routes.js` & `server/services/waifu-chat.js`: adds `POST /api/waifus/push/fcm-subscribe` and `POST /api/waifus/push/fcm-unsubscribe`, exposes `fcmPushReady` on `GET /api/waifus/status`, blocks impersonation sessions, includes FCM devices in `deviceCount`, and clears FCM tokens on consent withdrawal.
  - `server/services/waifu-push.js`: adds `waifuFcmConfig()` (`WAIFU_FCM_SERVICE_ACCOUNT_JSON`, `WAIFU_FCM_SERVICE_ACCOUNT_FILE`, or `WAIFU_FCM_PROJECT_ID` / `WAIFU_FCM_CLIENT_EMAIL` / `WAIFU_FCM_PRIVATE_KEY`) and updates `notify()` to dispatch both Web Push and **FCM HTTP v1** (RS256 service account JWT + cached OAuth2 token, `visibility: "PRIVATE"`, generic lockscreen copy), automatically deleting `UNREGISTERED` / `NOT_FOUND` tokens while preserving consent, mute, quiet hours, `active_until`, and `isInGame(player)` suppression.
  - Mocked deterministic tests added in `server/test/waifu-fcm-push.test.js` and `server/test/mobile-platform.test.js`.

---

## Phase 6 — Storage, Assets & Performance Hardening

- **Phone Gallery (IndexedDB):** Verify WebView storage quota and eviction policy under low device storage; handle quota errors gracefully.
- **Graphics & Memory:**
  - Keep pixel scale 1–3 independent of graphics presets (per project rules).
  - Test WebGL context-lost / context-restored handlers after switching apps or locking the screen.
  - Confirm `device-profile.js` / `graphics-quality.js` detect Android WebView GPU limits sensibly.
- **Network Resilience:**
  - Graceful reconnect banner/retry on WebSocket drop when switching between Wi-Fi and cellular.
- **Analytics & Attribution:**
  - Pass `platform: "android"` and `appVersion` in auth/analytics metadata so you can compare web vs. Android retention, crashes, load time, and revenue cleanly.

---

## Phase 7 — Release Engineering, Play Store Compliance & Rollout

### Signing & Build Artifact
- Generate a dedicated release upload **keystore** (back it up securely outside git — losing it without Play App Signing breaks updates).
- Enroll in **Play App Signing**.
- Build **AAB** (`./gradlew bundleRelease`) for Google Play uploads; build **APK** for direct sideloading/QA.
- Target the current Google Play required API level (`targetSdkVersion`).

### How to Build & Upload a New Play Store `.aab` Release
1. **Bump the version** in `mobile/android/app/build.gradle`:
   - Increment `versionCode` by `+1` (must be strictly higher than the last uploaded build in Play Console, e.g. `2` → `3`).
   - Update `versionName` (e.g. `"1.0.1"` → `"1.0.2"`). `build-release-aab.ps1` automatically forwards `versionName` into `MOBILE_APP_VERSION` (`window.__GAME_CONFIG__.appVersion`).
2. **Verify prerequisites on your machine** (already configured on this PC):
   - `mobile/android/keystore.properties` + `mobile/android/upload-keystore.jks` exist (gitignored — created once with `npm run keystore:init`).
   - `mobile/android/app/google-services.json` is in place (gitignored) if building with Firebase FCM push.
   - JDK 21 (`JAVA_HOME` or `%LOCALAPPDATA%\Programs\Temurin-21`) and Android SDK (`ANDROID_HOME` or `%LOCALAPPDATA%\Android\Sdk`).
3. **Build the signed `.aab`** from PowerShell inside `mobile/`:
   ```powershell
   cd mobile
   npm run build:release
   ```
   This runs `bun ../scripts/build-mobile-web.mjs` (bundles player-facing HTML/CSS/JS + minified `game3d/bundle/*` into `mobile/www/`, strips `/vN/` prefixes, excludes `assets/music/` tracks), syncs Capacitor (`npx cap sync android`), and compiles + signs the release bundle with `./gradlew.bat bundleRelease` (R8 minification enabled, WebView debugging disabled).
4. **Grab the output file:**
   - `mobile/android/app/build/outputs/bundle/release/app-release.aab`
5. **Upload to Google Play Console:**
   - Go to **Testing → Closed testing → Create new release** and upload `app-release.aab`.
   - Uploading a new `.aab` during Closed Testing does **not** reset the 14-day / 12-tester clock.
   - **Optional quick USB test before uploading:** run `npm run install:debug:bundled` inside `mobile/` with your phone connected via USB to test the exact bundled client first.

### Play Store Compliance Checklist
- **Privacy Policy URL** (publicly accessible HTTPS page).
- **Data Safety Form** (declare email/auth, identifiers, chat/AI content sent to OpenRouter if enabled, purchase history, device push tokens, crash/analytics data).
- **In-app Account Deletion:** Google Play requires apps that support account creation to offer an in-app **and** web path to request/delete the account.
- **Content Rating (IARC)** & accurate disclosure for mature/romantic/casino mini-game themes.
- **No external web checkout references** for digital goods inside the Android build.
- **Clear "AI companion" / age disclosures** if the companion feature is enabled in the Play build.

### Rollout Stages
1. **Phase 0 Spike APK** (sideloaded on your phone — performance gate).
2. **Internal Testing track** (up to 100 testers; test Google Play Billing with License Testing accounts, Google Sign-In, FCM push, and OTA updates).
3. **Closed Testing track** (gather real device diversity across Android versions/chipsets; note Google Play's tester requirement if using a personal developer account).
4. **Production staged rollout** (10% → 25% → 50% → 100%), monitoring crashes/ANRs in Play Console + server error logs.

### Daily Workflow After Launch
| Change type | Action required |
| --- | --- |
| Map edits, missions, balance, UI, JS fixes, server fixes | Deploy web/server as usual + publish OTA web bundle (no APK rebuild) |
| New Capacitor plugin, Android permission, SDK bump, icon/splash | Increment `versionCode`, build new AAB, upload to Play Store |
| New Heat pack or subscription tier | Create product in Play Console + Stripe + deploy server catalog |

---

## Testing Strategy

- Keep all existing server tests passing unchanged.
- Add focused deterministic tests (mocking Google Play API & FCM, no live calls):
  - `POST /api/shop/google-play/verify`: valid mint, duplicate `purchaseToken` idempotency, wrong `productId`, refunded/canceled state rejected, player mismatch rejected.
  - `POST /api/waifus/google-play/verify` & RTDN handler: activation, renewal, grace period, cancellation, revocation, cross-provider conflict (`stripe` active blocks `google_play` checkout and vice versa).
  - FCM dispatch: sends only when opted in and not in-game, deletes `UNREGISTERED` tokens, enforces 5-device cap.
- Real-device matrix before Production:
  - 1 low/mid-tier Android phone (RAM/GPU stress test)
  - 1 modern Android phone (notch/cutout, high refresh rate, Android 14/15/16)

---

## Decisions to Confirm *After* Phase 0 Passes

1. **OTA updater choice:** Capgo (managed vs. self-hosted) or a minimal custom signed-manifest updater on your CDN?
2. **Billing plugin choice:** `@capgo/native-purchases` / `cordova-plugin-purchase` vs. a small custom Kotlin Capacitor plugin for Play Billing v7+?
3. **Google Play Developer account type:** Personal vs. Organization (affects closed-testing requirements before production).
4. **Play Store feature gating:** Ship companion chat/subscription & casino mini-games enabled on day one in Play Store, or gate specific features for initial review?
5. **Local asset budget:** Exact split between assets bundled inside the AAB vs. streamed from CDN.





