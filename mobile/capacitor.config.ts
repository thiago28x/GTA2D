import type { CapacitorConfig } from '@capacitor/cli';

// Mode selection:
// - "remote" (default until production deploys https://localhost CORS): loads live HTTPS server directly.
// - "bundled" (Phase 2): loads local mobile/www bundle from https://localhost for fast cold boots & resumes.
const mode = (process.env.CAPACITOR_MODE || 'remote').trim().toLowerCase();
const isBundled = mode === 'bundled';

const serverUrl = (process.env.CAPACITOR_SERVER_URL || 'https://turbovice.online').trim().replace(/\/+$/, '');
const isCleartext = serverUrl.startsWith('http://');
const serverHost = (() => {
  try {
    return new URL(serverUrl).hostname;
  } catch {
    return 'turbovice.online';
  }
})();

const config: CapacitorConfig = {
  appId: 'online.turbovice.game',
  appName: 'Turbo Vice',
  webDir: 'www',
  backgroundColor: '#17142b',
  server: isBundled
    ? {
        androidScheme: 'https',
        allowNavigation: Array.from(
          new Set([serverHost, 'turbovice.online', '*.turbovice.online']),
        ),
      }
    : {
        url: serverUrl,
        cleartext: isCleartext,
        allowNavigation: Array.from(
          new Set([serverHost, 'turbovice.online', '*.turbovice.online']),
        ),
      },
  android: {
    // MainActivity enables WebView debugging automatically on debug builds via FLAG_DEBUGGABLE,
    // keeping Play Store release AABs locked down.
    webContentsDebuggingEnabled: false,
    allowMixedContent: !isBundled && isCleartext,
    backgroundColor: '#17142b',
  },
  plugins: {
    PushNotifications: {
      // In-game alerts are suppressed by server active_until/isInGame and handled by the phone UI.
      presentationOptions: [],
    },
  },
};

export default config;
