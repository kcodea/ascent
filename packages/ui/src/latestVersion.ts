/**
 * RANKED NEEDS THE NEWEST VERSION (R-RANKED-LATEST-01, owner 2026-12-15: "we need to make sure players are playing on
 * the newest version. can we have it so they cannot play ranked if they are on an older version? any current games can
 * continue until complete, but after that all ranked shoudl be unavailable until updated").
 *
 * The running game asks the public release feed which version is newest, on every platform (the PC app, the phone
 * apps, a browser), when the home screen opens, when the window comes back into view, and on a timer. The PC app's own
 * update check runs only at launch, so a game left open for days would otherwise never learn of a release.
 *
 * WHAT IT LOCKS: starting a new Ranked or Ranked Duos game (PartyHome's START). Nothing else: a game already under way
 * finishes and is rated as usual, and every unranked mode stays open.
 *
 * IT FAILS OPEN: no answer, a refused request or an unreadable one never locks anything. Once a newer version has been
 * seen it stays known for the session, so losing the connection afterwards does not unlock Ranked.
 *
 * A release only appears on the feed once it is published, which is the moment the update can be downloaded, so a
 * player is never locked out with nothing to update to.
 */
import { isDesktop } from './desktop';
import { isMobileShell } from './mobileShell';

/** The newest PUBLISHED release (drafts and pre-releases are never "latest"). Open to any origin, no sign-in. */
export const LATEST_RELEASE_URL = 'https://api.github.com/repos/kcodea/ascent/releases/latest';
/** How often a running game re-asks. The feed allows 60 requests an hour for each network address. */
export const CHECK_EVERY_MS = 10 * 60_000;
/** The shortest gap between two asks, so a flurry of focus changes costs one request. */
export const CHECK_MIN_GAP_MS = 2 * 60_000;

/** "v0.2.33" or "0.2.33" as numbers, or null. */
export function parseVersion(v: unknown): [number, number, number] | null {
  if (typeof v !== 'string') return null;
  const m = /^v?(\d+)\.(\d+)\.(\d+)$/.exec(v.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True when `candidate` is a strictly newer version than `current`. Anything unreadable is never newer. */
export function isNewerVersion(candidate: unknown, current: unknown): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) { if (a[i]! !== b[i]!) return a[i]! > b[i]!; }
  return false;
}

/** The version named by the feed's answer, without the leading "v", or null. */
export function versionOfRelease(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const r = body as { tag_name?: unknown; draft?: unknown; prerelease?: unknown };
  if (r.draft === true || r.prerelease === true) return null;
  const p = parseVersion(r.tag_name);
  return p ? p.join('.') : null;
}

export type Platform = 'desktop' | 'phone' | 'browser';

/** The line under START when Ranked is locked: what is out and how to get it on this platform. */
export function rankedLockLine(newest: string, platform: Platform): string {
  const how = platform === 'desktop' ? 'Restart ASCENT to update' : platform === 'phone' ? 'Update the game' : 'Reload the page to update';
  return `Version ${newest} is out. ${how}, then Ranked opens again.`;
}

let newest: string | null = null;
let lastAsk = 0;
let asking = false;
const listeners = new Set<() => void>();

const running = (): string => __APP_VERSION__;
const platform = (): Platform => (isDesktop() ? 'desktop' : isMobileShell() ? 'phone' : 'browser');

/** The newer version this game has learned of, or null when it is current (or does not know). */
export function newerRelease(): string | null {
  return newest && isNewerVersion(newest, running()) ? newest : null;
}

/** Why a NEW Ranked game cannot start, or null when it can. */
export function rankedLockReason(): string | null {
  const v = newerRelease();
  return v ? rankedLockLine(v, platform()) : null;
}

export function onLatestVersion(cb: () => void): () => void {
  listeners.add(cb);
  return () => { listeners.delete(cb); };
}

/** A development server runs whatever is checked out, which is not a release: it never asks and never locks. */
const off = (): boolean => { try { return !!import.meta.env.DEV; } catch { return false; } };

/**
 * Ask the feed (at most once per CHECK_MIN_GAP_MS unless `force`). Never throws; a failed ask changes nothing.
 * `fetcher` and `now` are for tests.
 */
export async function checkLatestVersion(force = false, fetcher: typeof fetch = fetch, now: () => number = Date.now): Promise<void> {
  if (off() || asking) return;
  const t = now();
  if (!force && lastAsk && t - lastAsk < CHECK_MIN_GAP_MS) return;
  lastAsk = t;
  asking = true;
  try {
    const res = await fetcher(LATEST_RELEASE_URL, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!res.ok) return;
    const v = versionOfRelease(await res.json());
    // Only ever moves forward: an older or unreadable answer never forgets a newer version already seen.
    if (v && (!newest || isNewerVersion(v, newest))) {
      newest = v;
      for (const cb of [...listeners]) { try { cb(); } catch { /* a listener never breaks the check */ } }
    }
  } catch { /* offline, blocked or rate-limited: fail open */ } finally { asking = false; }
}

/** Start watching while a screen that can start Ranked is open. Returns the stop function. */
export function watchLatestVersion(): () => void {
  if (off()) return () => {};
  void checkLatestVersion();
  const timer = window.setInterval(() => { void checkLatestVersion(); }, CHECK_EVERY_MS);
  const onVisible = (): void => { if (document.visibilityState === 'visible') void checkLatestVersion(); };
  document.addEventListener('visibilitychange', onVisible);
  return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
}

/** Tests only. */
export function resetLatestVersionForTest(v: string | null = null): void {
  newest = v; lastAsk = 0; asking = false; listeners.clear();
}
