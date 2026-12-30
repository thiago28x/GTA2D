# Turbo Vice — Android App (Capacitor 9)

Capacitor Android shell for **Turbo Vice** (`online.turbovice.game`). See [`docs/android-apk-capacitor-plan.md`](../docs/android-apk-capacitor-plan.md) for the full roadmap and current status.

## Key Features Implemented (Play Store v1)

- **Per-page native orientation:** Portrait + `adjustResize` on landing, signup, lobby, and menus; automatic switch to `sensorLandscape` + immersive fullscreen + `FLAG_KEEP_SCREEN_ON` on `game.html`.
- **Local bundled web shell:** `scripts/build-mobile-web.mjs` bundles player-facing pages, minified `game3d/bundle/*`, and runtime assets into `mobile/www/` (~25 MB release AAB), excluding admin/authoring/store pages and streaming `assets/music/` from `https://turbovice.online`.
- **Platform feature flags (`shared/platform-runtime.js`):** Centralized `web` / `android` / `ios` switchboard (`casinoInterior`, `externalStore`, `webGoogleAuth` disabled on mobile apps for v1).
- **Native shell polish:** `#17142b` dark splash, hardware Back button handler (`turbovice:back` → history back → double-press exit toast), external links routed to system browser, and WebView debugging automatically enabled only on debug builds (`FLAG_DEBUGGABLE`).

## Prerequisites

- Node.js + npm + Bun
- JDK 21 (`JAVA_HOME`, or `%LOCALAPPDATA%\Programs\Temurin-21`)
- Android SDK (`ANDROID_HOME`, or `%LOCALAPPDATA%\Android\Sdk`) with `platform-tools`, `platforms;android-37.0`, and matching `build-tools`

## Common Commands (run inside `mobile/`)

```powershell
# Debug APK (remote live URL mode — quick dev testing)
npm run build:debug

# Debug APK (local bundled mode — matches Play Store build)
npm run build:debug:bundled

# Sideload & launch over USB (ADB)
npm run install:debug
npm run install:debug:bundled

# First-time Play App Signing upload keystore (gitignored — back up outside git!)
npm run keystore:init

# Signed Play Store release bundle (.aab)
# Remember to increment versionCode / versionName in android/app/build.gradle first!
npm run build:release
```

## Outputs

- Debug APK: `mobile/android/app/build/outputs/apk/debug/app-debug.apk`
- Signed Play Store AAB: `mobile/android/app/build/outputs/bundle/release/app-release.aab`
- Play Store 512×512 Icon: `mobile/play-store-icon-512.png`

## Remote Profiling (`chrome://inspect`)

1. Install a **debug** APK (`npm run build:debug` or `npm run build:debug:bundled`) with USB debugging enabled.
2. Open `chrome://inspect/#devices` in desktop Chrome and inspect `online.turbovice.game`.
*(Release `.aab` builds keep WebView debugging disabled.)*
