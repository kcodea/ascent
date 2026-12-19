import type { CapacitorConfig } from '@capacitor/cli';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Read, not imported: the Capacitor CLI compiles this one file and cannot follow an import to another .ts file.
const MOBILE_RUNTIME = Number(/^export const MOBILE_RUNTIME = (\d+);$/m.exec(readFileSync(join(__dirname, 'mobileRuntime.ts'), 'utf8'))?.[1]);
if (!Number.isInteger(MOBILE_RUNTIME) || MOBILE_RUNTIME < 1) throw new Error('capacitor.config.ts: could not read MOBILE_RUNTIME');

/**
 * THE iOS + ANDROID APP SHELL (R-MOBILE-SHELL-01). A change here is a NATIVE change: bump MOBILE_RUNTIME
 * (mobileRuntime.ts; runtime.test.ts fails until you do).
 *
 * The shell's built-in web folder (`www`) is only the boot page (src/boot.ts). The game is a phone pack the shell
 * downloads and then serves from the same origin:
 *
 *   iOS      app://ascent      the SAME origin as the desktop app (R-DESKTOP-ORIGIN-01), already on every allow-list
 *   Android  https://ascent    Android cannot use a custom scheme (WebView 117+); listed in both Worker allow-lists
 *                              and HUB_PAGE_ORIGINS
 *
 * THE ORIGIN IS PERMANENT once an app is published: saves and the sign-in session are stored under it, so changing
 * it signs every player out and loses their local save.
 */
/** CI emulator build only (.github/workflows/mobile.yml): its stand-in feed is plain http on the build machine. */
const TEST_BUILD = process.env.ASCENT_SHELL_TEST === '1';

const config: CapacitorConfig = {
  appId: 'com.kcodea.ascent',
  appName: 'ASCENT',
  webDir: 'www',
  server: {
    iosScheme: 'app',
    androidScheme: 'https',
    hostname: 'ascent',
  },
  ios: { contentInset: 'never', backgroundColor: '#070d1c' },
  android: { backgroundColor: '#070d1c' },
  plugins: {
    CapacitorUpdater: {
      // Self-hosted and manual: the boot page (and later the game) decides what to download and when. Nothing is
      // sent to the plugin vendor: no update checks, no channels, no statistics.
      autoUpdate: false,
      // The app's built-in version IS its runtime number. The running game reads it (getBuiltinVersion) to tell a
      // newer game it can install from one that needs a newer app (packages/ui/src/mobileUpdate.ts).
      version: `${MOBILE_RUNTIME}.0.0`,
      // That number is NOT a game version, so the plugin's rule "refuse a pack older than the app" (on by default)
      // must be off: it refused every real game (0.2.34 is below 1.0.0) before downloading a byte (2026-12-15).
      builtinMinimum: false,
      // Every download is https. Only the CI test build, which is never published, may use http.
      httpsOnly: !TEST_BUILD,
      updateUrl: '',
      channelUrl: '',
      statsUrl: '',
      // The game says "I started" first thing in apps/web/src/main.tsx. A pack that has not said so after this long
      // is rolled back. Generous, because a cold phone parses a large bundle before that line runs.
      appReadyTimeout: 30_000,
      autoDeleteFailed: true,
      autoDeletePrevious: true,
      // A store update must NOT throw the downloaded game away (about 300 MB): the pack keeps running, and the
      // runtime number decides whether it still fits (src/phonePack.ts).
      resetWhenUpdate: false,
    },
  },
};

export default config;
