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
 *  - `setShellPlaying()`: tells the shell a game is on screen (R-MOBILE-PLAYING-01). The screen then
 *    stays on; in the menus it dims and locks as usual. A shell from before runtime 2 has no such plugin: nothing happens.
 *  - `readShellCrashNotes()`: what the iPhone app noted about the phone's memory and heat, for a crash report
 *    (R-MOBILE-CRASH-NOTES-01). Null everywhere else.
 */
interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
  getPlatform?: () => string;
  Plugins?: Record<string, { notifyAppReady?: () => Promise<unknown>; setPlaying?: (o: { playing: boolean }) => Promise<unknown>; crashNotes?: () => Promise<{ notes?: string }> } | undefined>;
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

/** One run of the app, as it noted it (apps/mobile/ios/App/App/CrashNotes.swift). Times: `launchedAt` and `t` are ms
 *  since 1970; a row is [seconds since launch, free MB, in use MB, compressed MB, heat 0-3, compressed MB unpacked (runtime 3)],
 *  for the whole phone. iOS judges a process by its unpacked size. */
export interface ShellRun { launchedAt: number; events: { t: number; k: string }[]; recent: number[][]; minutes: number[][] }
/** `why` (runtime 3): what WebKit logged about processes it lost in the three minutes before, oldest first. */
export interface ShellCrashNotes { current: ShellRun; previous?: ShellRun; why?: { ago: number; text: string }[] }

const isRun = (v: unknown): v is ShellRun => {
  const r = v as Partial<ShellRun> | null | undefined;
  return !!r && typeof r.launchedAt === 'number' && Array.isArray(r.events) && Array.isArray(r.recent) && Array.isArray(r.minutes);
};

/** Never rejects and never hangs: null in a browser, on Android, on an older app, on nonsense, or after `timeoutMs`.
 *  The wait is long because the app reads its log to answer; nothing on screen waits for it. */
export async function readShellCrashNotes(timeoutMs = 30_000): Promise<ShellCrashNotes | null> {
  if (!isMobileShell()) return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const ask = capacitor()?.Plugins?.GameScreen?.crashNotes?.();
    if (!ask) return null;
    const got = await Promise.race([ask, new Promise<null>((r) => { timer = setTimeout(() => r(null), timeoutMs); })]);
    const v = got?.notes ? (JSON.parse(got.notes) as Partial<ShellCrashNotes>) : null;
    if (!v || !isRun(v.current)) return null;
    return { current: v.current, ...(isRun(v.previous) ? { previous: v.previous } : {}), ...(Array.isArray(v.why) && v.why.length > 0 ? { why: v.why } : {}) };
  } catch { return null; } finally { if (timer !== undefined) clearTimeout(timer); }
}
