/**
 * Desktop-shell bridge — the UI's only knowledge that Electron might be hosting it.
 *
 * The Electron preload (`apps/desktop/preload.cjs`) exposes a tiny frozen object on `window.ascentDesktop`.
 * The WEB build has no such object, so its presence IS the feature flag: nothing here sniffs the user agent
 * for "Electron" (which lies, and would also match anything embedding Chromium).
 *
 * Everything degrades to a no-op in the browser, so callers never need to branch — except when deciding
 * whether to SHOW desktop-only UI, which is what `isDesktop()` is for.
 */

/** Where the shell's launch update check stands (updater.cjs `getUpdateStatus`). */
export interface UpdateStatus {
  state: 'off' | 'checking' | 'current' | 'downloading' | 'ready' | 'error';
  version: string | null;
  percent: number;
}
const NO_STATUS: UpdateStatus = { state: 'off', version: null, percent: 0 };
const STATES: ReadonlySet<string> = new Set(['off', 'checking', 'current', 'downloading', 'ready', 'error']);

/** One launcher news tile as the game reports it (the shell cleans every field). */
export interface LauncherNews {
  /** Which tile: the latest gameplay note (top) or the latest cosmetics note (bottom left). */
  kind: 'gameplay' | 'cosmetics';
  date: string; // YYYY-MM-DD
  tag: string;
  text: string;
  category: 'Balance' | 'Systems';
  picture: string | null;
}

/** One day of the patch notes, as a news tile opens them: every change of that day, in the Patch Notes panel's order. */
export interface LauncherNoteDay {
  date: string; // YYYY-MM-DD
  changes: { category: 'Balance' | 'Systems'; text: string; details: string[] }[];
}

/** One friend shown by name on the launcher: their name, what they are doing, and their picture (a path in the shipped files). */
export interface LauncherFriend {
  name: string;
  doing: string;
  status: 'online' | 'in_game' | 'offline';
  picture: string | null;
}

/** The launcher's friends tile: not signed in, or the first friends by name plus how many there are, are online, and are in a game. */
export type LauncherFriends =
  | { state: 'signedOut' }
  | { state: 'ok'; friends: number; online: number; playing: number; top: LauncherFriend[] };

/** The shell's enter message: the solid light colour and how long the light takes to recede. */
export interface LauncherEnter {
  light: string;
  recedeMs: number;
  reducedFadeMs: number;
}

interface DesktopBridge {
  isDesktop: true;
  quit: () => void;
  toggleFullscreen: () => void;
  /** Fires with the version once an update has finished downloading. Returns the unsubscribe. */
  onUpdateReady?: (cb: (version: string) => void) => () => void;
  /** The update already downloaded this session (its version), or null. Older shells lack it. */
  getUpdateReady?: () => Promise<string | null>;
  /** Where this launch's update check stands. Older shells lack it. */
  getUpdateStatus?: () => Promise<{ state: string; version: string | null; percent: number }>;
  /** Relaunch to install the downloaded update. Older shells lack it. */
  installUpdate?: () => void;
  /** The crash reports the shell recorded (a renderer / GPU process gone, a main-process exception), handed over once
   *  and then forgotten by the shell (R-CRASH-REPORT-DESKTOP-01). Older shells lack it. */
  takeCrashReports?: () => Promise<unknown[]>;
  /** How the launch before this one ended (crashReports.cjs trackExit). Absent on a shell older than R-CRASH-QUIT-01. */
  takeLastExit?: () => Promise<unknown>;
  // -- The desktop launcher (apps/desktop/launcher). Present only on a launcher-capable shell. --
  /** True when this window is held invisible behind the launcher. */
  launcher?: boolean;
  /** Boot loading progress: items done of total. */
  reportLoadProgress?: (done: number, total: number) => void;
  /** The gate is open and the warm-up is done. */
  reportLoaded?: (resumable: boolean) => void;
  /** News entries for the launcher's tiles. */
  reportNews?: (entries: LauncherNews[]) => void;
  /** The full patch notes a news tile opens, newest day first. */
  reportNotes?: (days: LauncherNoteDay[]) => void;
  /** The friends tile's numbers. */
  reportFriends?: (friends: LauncherFriends) => void;
  /** The shell's "cover yourself with the light now". Returns the unsubscribe. */
  onEnter?: (cb: (p: LauncherEnter) => void) => () => void;
  /** The page is covered by the solid light. */
  lightOn?: () => void;
  /** The shell revealed this window and closed the launcher: recede the light. Returns the unsubscribe. */
  onRecede?: (cb: () => void) => () => void;
  /** The light is gone: the player is in. */
  reportEntered?: () => void;
}

const bridge = (): DesktopBridge | undefined =>
  (globalThis as { ascentDesktop?: DesktopBridge }).ascentDesktop;

/** True only when running inside the Electron shell — gate desktop-only controls on this. */
export function isDesktop(): boolean {
  return bridge()?.isDesktop === true;
}

/** Close the game. No-op in the browser (a web page cannot close itself unless it opened itself). */
export function quitGame(): void {
  bridge()?.quit();
}

/** Toggle borderless fullscreen. No-op in the browser — F11 is the browser's own there. */
export function toggleFullscreen(): void {
  bridge()?.toggleFullscreen();
}

/** Be told when the shell has finished downloading an update (it installs at the next launch). No-op in the browser;
 *  the returned function unsubscribes. */
export function onUpdateReady(cb: (version: string) => void): () => void {
  return bridge()?.onUpdateReady?.(cb) ?? (() => {});
}

/** Ask the shell for an update it has already downloaded this session (null when none, in the browser, or on a shell
 *  too old to answer). The push above fires once and is lost if nothing is listening yet, so a notice asks as well. */
export function getUpdateReady(): Promise<string | null> {
  const ask = bridge()?.getUpdateReady;
  if (!ask) return Promise.resolve(null);
  return Promise.resolve(ask()).then((v) => (v ? String(v) : null), () => null);
}

/** Where the shell's launch update check stands ('off' in the browser, on an older shell, or on any failure). */
export function getUpdateStatus(): Promise<UpdateStatus> {
  const ask = bridge()?.getUpdateStatus;
  if (!ask) return Promise.resolve(NO_STATUS);
  return Promise.resolve(ask()).then(
    (s) => (s && STATES.has(s.state) ? { state: s.state as UpdateStatus['state'], version: s.version ? String(s.version) : null, percent: Number(s.percent) || 0 } : NO_STATUS),
    () => NO_STATUS,
  );
}

/** True when this shell can restart to install a downloaded update (older shells cannot: they install next launch). */
export function canInstallUpdate(): boolean {
  return typeof bridge()?.installUpdate === 'function';
}

/** Restart the app to install the downloaded update. No-op in the browser and on an older shell. */
export function installUpdate(): void {
  bridge()?.installUpdate?.();
}

/** The shell's recorded crash reports, handed over ONCE (the shell deletes its file as it answers): [] in the browser,
 *  on an older shell, or on any failure. errorReport.ts validates every field before it sends one. */
export function takeDesktopCrashReports(): Promise<unknown[]> {
  const take = bridge()?.takeCrashReports;
  if (!take) return Promise.resolve([]);
  try {
    return Promise.resolve(take()).then((v) => (Array.isArray(v) ? v.slice(0, 20) : []), () => []);
  } catch { return Promise.resolve([]); }
}

/** How the desktop shell saw the launch BEFORE this one end. `clean`: the app really quit (or the system ended the
 *  session); otherwise the whole app died. */
export interface DesktopLastExit { startedAt: number; clean: boolean; endedAt: number | null }

/** The shell's record of the last launch's end, handed over ONCE per launch: null in the browser, on an older shell,
 *  when the shell has no record, on a second page load in the same launch, or on any failure. */
export function takeDesktopLastExit(): Promise<DesktopLastExit | null> {
  const take = bridge()?.takeLastExit;
  if (!take) return Promise.resolve(null);
  try {
    return Promise.resolve(take()).then((v) => {
      const r = v as Partial<DesktopLastExit> | null;
      if (!r || typeof r !== 'object' || typeof r.startedAt !== 'number' || !Number.isFinite(r.startedAt)) return null;
      return { startedAt: r.startedAt, clean: r.clean === true, endedAt: typeof r.endedAt === 'number' && Number.isFinite(r.endedAt) ? r.endedAt : null };
    }, () => null);
  } catch { return Promise.resolve(null); }
}

// -- The desktop launcher hand-off (apps/desktop/preload.cjs). Every call is a no-op without a launcher-capable bridge. --

/** True only when this window is held behind the desktop launcher. Read on every call, never at import. */
export function behindLauncher(): boolean {
  return bridge()?.launcher === true;
}

/** Report boot loading progress (items done of total) to the launcher. */
export function reportLoadProgress(done: number, total: number): void {
  bridge()?.reportLoadProgress?.(done, total);
}

/** Tell the launcher the gate is open and the warm-up is done. `resumable`: a match is waiting to be resumed. */
export function reportLoaded(resumable: boolean): void {
  bridge()?.reportLoaded?.(resumable);
}

/** Hand the launcher its news entries. */
export function reportLauncherNews(entries: LauncherNews[]): void {
  bridge()?.reportNews?.(entries);
}

/** Hand the launcher the full patch notes its news tiles open. */
export function reportLauncherNotes(days: LauncherNoteDay[]): void {
  bridge()?.reportNotes?.(days);
}

/** Hand the launcher its friends numbers. */
export function reportLauncherFriends(friends: LauncherFriends): void {
  bridge()?.reportFriends?.(friends);
}

/** Be told when the shell wants this window covered with the solid light. Returns the unsubscribe. */
export function onLauncherEnter(cb: (p: LauncherEnter) => void): () => void {
  return bridge()?.onEnter?.(cb) ?? (() => {});
}

/** Tell the shell this window is covered by the light. */
export function launcherLightOn(): void {
  bridge()?.lightOn?.();
}

/** Be told when the shell has revealed this window and the light should recede. Returns the unsubscribe. */
export function onLauncherRecede(cb: () => void): () => void {
  return bridge()?.onRecede?.(cb) ?? (() => {});
}

/** Tell the shell the light is gone and the player is in. */
export function reportEntered(): void {
  bridge()?.reportEntered?.();
}
