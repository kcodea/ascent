import type { CapacitorConfig } from '@capacitor/cli';

/**
 * SPIKE (plan Phase 1). The shell embeds the production web build and serves it from a fixed origin:
 *
 *   iOS      app://ascent      the SAME origin as the desktop app (R-DESKTOP-ORIGIN-01), so every server allow-list
 *                              already accepts it
 *   Android  https://ascent    Android cannot use a custom scheme safely (WebView 117+), so it needs one new
 *                              allow-list entry on the Versus Worker, the hub and Supabase
 *
 * The origin is PERMANENT once published: storage (saves, sign-in) is keyed by it. The spike exists to prove it works
 * before that happens.
 */
const config: CapacitorConfig = {
  appId: 'com.kcodea.ascent',
  appName: 'ASCENT',
  webDir: '../web/dist',
  server: {
    iosScheme: 'app',
    androidScheme: 'https',
    hostname: 'ascent',
  },
  ios: { contentInset: 'never', backgroundColor: '#000000' },
  android: { backgroundColor: '#000000' },
};

export default config;
