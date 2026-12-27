/**
 * MOBILE_RUNTIME: the version of the NATIVE shell (R-MOBILE-SHELL-01), the phone twin of the desktop `RUNTIME`
 * (apps/desktop/runtime.cjs). The game itself updates over the air and never touches this number.
 *
 * Bump it whenever a store build becomes necessary: a Capacitor or plugin version, the native projects, or the app
 * config changes (runtime.test.ts fails until you do, and tells you the new lock values). Each phone pack names the
 * runtime it needs; an app on another runtime is told to update in the store and never installs that pack.
 *
 * 2 (2026-12-19): a two-swipe exit, and the GameScreen plugin that keeps the screen on during a game (R-MOBILE-PLAYING-01);
 * CrashNotes on the iPhone (R-MOBILE-CRASH-NOTES-01).
 *
 * 3 (2026-12-25): CrashNotes also reads WebKit's own reason for closing the page, and the unpacked size of compressed memory.
 */
export const MOBILE_RUNTIME = 3;
