# Turbo Vice — Android Phase 0 Spike (Capacitor)

Minimal Capacitor Android wrapper for the **Phase 0 real-phone performance gate** described in [`docs/android-apk-capacitor-plan.md`](../docs/android-apk-capacitor-plan.md).

- Wraps the live HTTPS web app (`https://turbovice.online` by default) directly in Android System WebView with zero backend/billing/push changes.
- Locks landscape orientation (`android:screenOrientation="sensorLandscape"`) and enables immersive fullscreen + keep-screen-on.
- Enables Android WebView remote debugging (`WebView.setWebContentsDebuggingEnabled(true)`) on debug builds for `chrome://inspect` profiling.

## Prerequisites

- Node.js + npm
- JDK 21 (`JAVA_HOME`, or installed in `%LOCALAPPDATA%\Programs\Temurin-21`)
- Android SDK (`ANDROID_HOME`, or installed in `%LOCALAPPDATA%\Android\Sdk`) with `platform-tools`, `platforms;android-37.0`, and matching `build-tools`

## Build Debug APK

```powershell
cd mobile
npm install
npm run build:debug
```

Output APK:
`mobile/android/app/build/outputs/apk/debug/app-debug.apk`

### Point at a different staging / local dev URL

```powershell
cd mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-debug-apk.ps1 -ServerUrl "https://staging.example.com"
```

(If you pass an `http://` LAN URL for local testing, `capacitor.config.ts` automatically enables `cleartext: true` for that build.)

## Sideload on a Real Android Phone

### Option A — USB + ADB

1. On the phone, enable **Developer options** and **USB debugging**, then connect via USB.
2. Run:

```powershell
cd mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/build-debug-apk.ps1 -Install -Launch
```

### Option B — Direct file transfer

Copy `mobile/android/app/build/outputs/apk/debug/app-debug.apk` to your phone (USB file transfer, Google Drive, Telegram, etc.) and tap it to install (allow "Install unknown apps" for your file manager/browser).

## Remote Profiling (`chrome://inspect`)

1. Connect the phone over USB with **USB debugging** enabled and open **Turbo Vice**.
2. On your desktop Chrome, open `chrome://inspect/#devices`.
3. Click **inspect** under `online.turbovice.game` (`WebView`) to check console logs, FPS/Performance traces, memory heap snapshots, WebSocket frames, and WebView version.

## Phase 0 Go / No-Go Checklist

Run the checklist in [`docs/android-apk-capacitor-plan.md`](../docs/android-apk-capacitor-plan.md) directly against mobile Chrome on the same phone and server build:

- Cold boot time, average FPS, frame spikes, 15–20 min thermals/RAM/OOM
- WebGL context loss/restore after screen lock / app switch
- Touch controls & landscape orientation behavior
- Web Audio playback after first tap and background/resume
- Phone Gallery IndexedDB persistence across force-close & reopen
- WebSocket reconnect on Wi-Fi/cellular switches
