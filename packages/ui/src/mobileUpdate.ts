/**
 * UPDATES INSIDE THE PHONE APP (R-MOBILE-UPDATE-01): the running game asks the release feed whether a newer phone
 * pack exists, downloads it when the player says so, and switches to it on a restart. The phone twin of the desktop
 * update check (desktop.ts + updateCheck.ts); the notice that shows it is MobileUpdateNotice.tsx.
 *
 *   current      this is the latest game
 *   available    a newer pack for THIS app: the player can download it (it asks first: a pack is about 270 MB)
 *   downloading  with a percent
 *   ready        downloaded; it is used at the next start of the app, or at once when the player taps
 *   store        the newer game needs a newer APP: only the store can deliver that
 *   failed       the download did not finish; tapping tries again
 *   off          not in the app, or nothing could be read (offline): say nothing
 *
 * Like mobileShell.ts this imports nothing: it reads the bridge the shell injects (`globalThis.Capacitor`), so the
 * game bundle carries no native library, and the emulator test can bundle this one file into a stand-in pack.
 * Never mid-game: nothing here restarts the app by itself. `applyMobileUpdate()` is only called from the main screen.
 */
import { isMobileShell } from './mobileShell';

export const PHONE_PACK_FILE = 'ASCENT-phone.zip';
const DEFAULT_FEED = 'https://github.com/kcodea/ascent/releases/latest/download';
const RELEASE_DOWNLOADS = 'https://github.com/kcodea/ascent/releases/download';
/** Written by the shell's boot page for a TEST build only (apps/mobile/src/boot.ts); a store build never sets it. */
export const FEED_OVERRIDE_KEY = 'ascent.shell.feed';
/** The feed is asked at most this often (returning to the app or the main screen asks again after it). */
export const CHECK_EVERY_MS = 15 * 60 * 1000;

export interface PhonePack { version: string; runtime: number; file: string; size: number; sha256: string }
export type MobileUpdateStateName = 'off' | 'current' | 'available' | 'downloading' | 'ready' | 'store' | 'failed';
export interface MobileUpdate { state: MobileUpdateStateName; version: string | null; size: number; percent: number }
const OFF: MobileUpdate = { state: 'off', version: null, size: 0, percent: 0 };

const SEMVER = /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/;

/** The same rules as the shell's validPhoneJson (apps/mobile/src/phonePack.ts); mobileUpdate.test.ts keeps them in step. */
export function validPhonePack(v: unknown): PhonePack | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.version !== 'string' || !SEMVER.test(o.version)) return null;
  if (typeof o.runtime !== 'number' || !Number.isInteger(o.runtime) || o.runtime < 1) return null;
  if (o.file !== PHONE_PACK_FILE) return null;
  if (typeof o.size !== 'number' || !Number.isInteger(o.size) || o.size < 1 || o.size > 2 * 1024 * 1024 * 1024) return null;
  if (typeof o.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(o.sha256)) return null;
  return { version: o.version, runtime: o.runtime, file: PHONE_PACK_FILE, size: o.size, sha256: o.sha256 };
}

/** True when `a` is a later release than `b` (major.minor.patch; a pre-release tag does not count). */
export function newerVersion(a: string, b: string): boolean {
  const pa = SEMVER.exec(a);
  const pb = SEMVER.exec(b);
  if (!pa || !pb) return false;
  for (let i = 1; i <= 3; i++) {
    const d = Number(pa[i]) - Number(pb[i]);
    if (d !== 0) return d > 0;
  }
  return false;
}

/**
 * What a feed answer means for this app. Only a LATER version counts (never a downgrade, never a reinstall of the same
 * one). A later game made for a newer app is 'store'; one made for an older app than this is ignored ('current').
 */
export function updateDecision(pack: PhonePack | null, currentVersion: string | null, shellRuntime: number | null): 'off' | 'current' | 'available' | 'store' {
  if (!pack || !currentVersion || !shellRuntime) return 'off';
  if (!newerVersion(pack.version, currentVersion)) return 'current';
  if (pack.runtime > shellRuntime) return 'store';
  if (pack.runtime < shellRuntime) return 'current';
  return 'available';
}

/** "270 MB" / "1.2 GB". */
export function formatPackSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.max(1, Math.round(mb))} MB`;
}

/** The two addresses: latest from the feed, the zip from that version's own release. A test override serves both from one folder. */
export function updateFeedUrls(override?: string | null): { manifest: string; zip: (p: PhonePack) => string } {
  const o = (override ?? '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^\s/]+/.test(o)) return { manifest: `${o}/phone.json`, zip: (p) => `${o}/${p.file}` };
  return { manifest: `${DEFAULT_FEED}/phone.json`, zip: (p) => `${RELEASE_DOWNLOADS}/v${p.version}/${p.file}` };
}

// ── the bridge ───────────────────────────────────────────────────────────────────────────────────────────────────
type Call = (args?: Record<string, unknown>) => Promise<any>;
interface CapacitorLike {
  Plugins?: Record<string, Record<string, unknown> | undefined>;
  nativePromise?: (plugin: string, method: string, args?: unknown) => Promise<unknown>;
}
const cap = (): CapacitorLike | undefined => (globalThis as { Capacitor?: CapacitorLike }).Capacitor;

/** Call a native plugin method by name. Rejects (never throws synchronously) when the bridge or the method is missing. */
function native(plugin: string, method: string, args?: Record<string, unknown>): Promise<any> {
  try {
    const c = cap();
    const fn = c?.Plugins?.[plugin]?.[method] as Call | undefined;
    if (typeof fn === 'function') return Promise.resolve(fn.call(c!.Plugins![plugin], args));
    if (typeof c?.nativePromise === 'function') return Promise.resolve(c.nativePromise(plugin, method, args));
    return Promise.reject(new Error(`no ${plugin}.${method}`));
  } catch (e) {
    return Promise.reject(e instanceof Error ? e : new Error(String(e)));
  }
}

function feedOverride(): string | null {
  try { return globalThis.localStorage?.getItem(FEED_OVERRIDE_KEY) ?? null; } catch { return null; }
}

/** The version of the game that is running (the active pack), or null. */
async function runningVersion(): Promise<string | null> {
  const cur = await native('CapacitorUpdater', 'current');
  const v = cur?.bundle?.version;
  return typeof v === 'string' && SEMVER.test(v) ? v : null;
}

/** The shell's runtime number: the app's built-in version is "<runtime>.0.0" (apps/mobile/capacitor.config.ts). */
async function shellRuntime(): Promise<number | null> {
  const b = await native('CapacitorUpdater', 'getBuiltinVersion');
  const n = Number(SEMVER.exec(String(b?.version ?? ''))?.[1]);
  return Number.isInteger(n) && n >= 1 ? n : null;
}

async function readFeed(): Promise<PhonePack | null> {
  const res = await native('CapacitorHttp', 'request', { url: updateFeedUrls(feedOverride()).manifest, method: 'GET', responseType: 'json', connectTimeout: 15_000, readTimeout: 15_000, headers: { 'Cache-Control': 'no-cache' } });
  if (res?.status !== 200) return null;
  const body: unknown = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
  return validPhonePack(body);
}

// ── state ────────────────────────────────────────────────────────────────────────────────────────────────────────
let now: MobileUpdate = OFF;
let found: PhonePack | null = null;
let readyId: string | null = null;
let lastCheck = 0;
let checking: Promise<MobileUpdate> | null = null;
let listening = false;
const subs = new Set<(s: MobileUpdate) => void>();

function publish(next: MobileUpdate): MobileUpdate {
  now = next;
  for (const cb of subs) { try { cb(next); } catch { /* a listener never breaks the update */ } }
  return next;
}

export const mobileUpdate = (): MobileUpdate => now;
export function onMobileUpdate(cb: (s: MobileUpdate) => void): () => void {
  subs.add(cb);
  return () => { subs.delete(cb); };
}

/**
 * Ask the feed (at most once per CHECK_EVERY_MS unless `force`). Never rejects; outside the app it answers 'off' and
 * touches nothing. A download in progress or a downloaded update is never disturbed by a re-check.
 */
export function checkMobileUpdate(force = false): Promise<MobileUpdate> {
  if (!isMobileShell()) return Promise.resolve(OFF);
  if (now.state === 'downloading' || now.state === 'ready') return Promise.resolve(now);
  if (checking) return checking;
  const t = Date.now();
  if (!force && lastCheck && t - lastCheck < CHECK_EVERY_MS) return Promise.resolve(now);
  lastCheck = t;
  checking = (async () => {
    try {
      const [pack, version, runtime] = await Promise.all([readFeed(), runningVersion(), shellRuntime()]);
      const d = updateDecision(pack, version, runtime);
      found = d === 'available' ? pack : null;
      // An offline or unreadable answer keeps what we already knew (an "available" found earlier stays offered).
      if (d === 'off') return now;
      return publish({ state: d, version: d === 'current' ? null : pack!.version, size: d === 'available' ? pack!.size : 0, percent: 0 });
    } catch {
      return now;
    } finally {
      checking = null;
    }
  })();
  return checking;
}

function listen(): void {
  if (listening) return;
  listening = true;
  try {
    const add = cap()?.Plugins?.CapacitorUpdater?.addListener as ((name: string, cb: (ev: any) => void) => unknown) | undefined;
    if (typeof add === 'function') {
      void add.call(cap()!.Plugins!.CapacitorUpdater, 'updaterEvent', (ev: any) => {
        if (ev?.type === 'download' && now.state === 'downloading') publish({ ...now, percent: Math.max(0, Math.min(100, Number(ev.data?.percent) || 0)) });
      });
    }
  } catch { /* progress is a nicety */ }
}

/**
 * Download the update that was found. The checksum from the feed is handed to the shell, which refuses a mismatch.
 * When it finishes the pack is set to be used at the NEXT start of the app; nothing restarts now. Never rejects.
 */
export async function downloadMobileUpdate(): Promise<MobileUpdate> {
  if (!isMobileShell() || !found || now.state === 'downloading' || now.state === 'ready') return now;
  const pack = found;
  publish({ state: 'downloading', version: pack.version, size: pack.size, percent: 0 });
  listen();
  try {
    const bundle = await native('CapacitorUpdater', 'download', { url: updateFeedUrls(feedOverride()).zip(pack), version: pack.version, checksum: pack.sha256 });
    if (typeof bundle?.id !== 'string') throw new Error('no bundle id');
    await native('CapacitorUpdater', 'next', { id: bundle.id });
    readyId = bundle.id;
    return publish({ state: 'ready', version: pack.version, size: pack.size, percent: 100 });
  } catch {
    return publish({ state: 'failed', version: pack.version, size: pack.size, percent: 0 });
  }
}

/** Restart into the downloaded update now. Only call from the main screen. No-op unless an update is ready. */
export function applyMobileUpdate(): void {
  if (!isMobileShell() || now.state !== 'ready' || !readyId) return;
  void native('CapacitorUpdater', 'set', { id: readyId }).catch(() => {});
}

/** What the notice says for a state: a headline, a smaller line under it, and the big button's word (null = nothing to tap). Pure. */
export interface MobileUpdateLine { head: string; detail: string; button: string | null; tap: 'download' | 'restart' | null }
export function mobileUpdateLine(s: MobileUpdate): MobileUpdateLine {
  const v = `v${s.version}`;
  switch (s.state) {
    case 'available': return { head: `Update ${v} is out`, detail: `${formatPackSize(s.size)} download`, button: 'Download', tap: 'download' };
    case 'downloading': return { head: `Downloading update ${v}`, detail: `${Math.round(s.percent)}%`, button: null, tap: null };
    case 'ready': return { head: `Update ${v} is ready`, detail: 'Restarts the game to use it', button: 'Update now', tap: 'restart' };
    case 'failed': return { head: `Update ${v} did not finish`, detail: 'The download stopped', button: 'Try again', tap: 'download' };
    case 'store': return { head: `A newer ASCENT (${v}) is out`, detail: 'First update the ASCENT app in the store or TestFlight', button: null, tap: null };
    default: return { head: '', detail: '', button: null, tap: null };
  }
}

/** Test seam: forget everything. */
export function resetMobileUpdateForTest(): void {
  now = OFF; found = null; readyId = null; lastCheck = 0; checking = null; listening = false; subs.clear();
}
