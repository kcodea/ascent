/**
 * THE PHONE APP SHELL (apps/mobile, R-MOBILE-SHELL-01; owner 2026-12-15: "Yes, start it", on the iOS + Android apps).
 *
 * The store apps are a thin Capacitor shell that holds no game: it downloads the phone pack and runs it in a web view
 * (apps/mobile/README.md). This module is the game's whole knowledge of that shell. It reads the bridge the shell
 * injects (`window.Capacitor`) and imports nothing, so the game takes no dependency on Capacitor and every call is a
 * no-op in a browser and in the desktop app.
 *
 *  - `isMobileShell()`: the one question other modules ask. In the shell the game is ALWAYS on the phone path: the
 *    pack ships no full-size art, so `phoneArt.ts` must not ask for it, and a tester's emulator that reports a mouse
 *    pointer is still a phone (`deviceClass.ts`).
 *  - `confirmShellBoot()`: tells the shell this pack started. A downloaded pack that never says so within the shell's
 *    timeout is rolled back to the one before it, so this is called first thing in `apps/web/src/main.tsx`, long
 *    before the loading gate.
 *  - `setShellPlaying()`: tells the shell a game is on screen (R-MOBILE-PLAYING-01). An iPhone then needs two swipes up
 *    to leave the app, and the screen stays on. A shell from before runtime 2 has no such plugin: nothing happens.
 */
interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, { notifyAppReady?: () => Promise<unknown>; setPlaying?: (o: { playing: boolean }) => Promise<unknown> } | undefined>;
}

const capacitor = (): CapacitorGlobal | undefined => {
  try { return (globalThis as { Capacitor?: CapacitorGlobal }).Capacitor; } catch { return undefined; }
};

/** Is the game running inside the iOS or Android app shell? False in every browser, the desktop app and tests. */
export function isMobileShell(): boolean {
  try { return capacitor()?.isNativePlatform?.() === true; } catch { return false; }
}

/** Which store app, or null outside the shell. */
export function mobileShellPlatform(): 'ios' | 'android' | null {
  if (!isMobileShell()) return null;
  try {
    const p = capacitor()?.getPlatform?.();
    return p === 'ios' || p === 'android' ? p : null;
  } catch { return null; }
}

/** Tell the shell this pack booted, so it is kept. Safe to call anywhere, any number of times. */
export function confirmShellBoot(): void {
  if (!isMobileShell()) return;
  try { void capacitor()?.Plugins?.CapacitorUpdater?.notifyAppReady?.()?.catch(() => {}); } catch { /* a shell without the updater: nothing to confirm */ }
}

/** Tell the shell whether a game is on screen. Say it for `false` too: the shell outlives a page reload. */
export function setShellPlaying(playing: boolean): void {
  if (!isMobileShell()) return;
  try { void capacitor()?.Plugins?.GameScreen?.setPlaying?.({ playing })?.catch(() => {}); } catch { /* an older shell */ }
}
