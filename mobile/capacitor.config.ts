import type { CapacitorConfig } from '@capacitor/cli';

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
  server: {
    url: serverUrl,
    cleartext: isCleartext,
    allowNavigation: Array.from(
      new Set([serverHost, 'turbovice.online', '*.turbovice.online']),
    ),
  },
  android: {
    // Phase 0 spike: allow chrome://inspect WebView profiling on debug builds.
    webContentsDebuggingEnabled: true,
    allowMixedContent: isCleartext,
    backgroundColor: '#17142b',
  },
};

export default config;
