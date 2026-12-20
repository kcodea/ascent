/**
 * MOBILE_RUNTIME: the version of the NATIVE shell (R-MOBILE-SHELL-01), the phone twin of the desktop `RUNTIME`
 * (apps/desktop/runtime.cjs). The game itself updates over the air and never touches this number.
 *
 * Bump it whenever a store build becomes necessary: a Capacitor or plugin version, the native projects, or the app
 * config changes (runtime.test.ts fails until you do, and tells you the new lock values). Each phone pack names the
 * runtime it needs; an app on another runtime is told to update in the store and never installs that pack.
 *
 * 2 (2026-12-19): the GameScreen plugin, a two-swipe exit and a screen that stays on during a game (R-MOBILE-PLAYING-01).
 */
export const MOBILE_RUNTIME = 2;
