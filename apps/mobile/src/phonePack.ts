/**
 * THE PHONE PACK, the pure rules (R-MOBILE-SHELL-01). No DOM and no Capacitor here, so every rule is unit-tested.
 *
 * The store app holds no game. Each release publishes two files next to the desktop pack:
 *
 *   phone.json         { version, runtime, file, size, sha256 }   the small "what is latest" answer
 *   ASCENT-phone.zip   the phone build of the game, index.html at the zip's root
 *
 * `phone.json` mirrors the desktop `pack.json` (apps/desktop/packs.cjs) so one release feeds both. `runtime` is the
 * shell version the pack needs (mobileRuntime.ts): a pack for another runtime is never installed, the player is told
 * to update the app in the store instead.
 */
export const PHONE_PACK_FILE = 'ASCENT-phone.zip';
export const PHONE_MANIFEST_FILE = 'phone.json';

/** Where "latest" is read from, and where a version's zip lives: the same GitHub release the desktop app uses. */
export const DEFAULT_FEED = 'https://github.com/kcodea/ascent/releases/latest/download';
export const RELEASE_DOWNLOADS = 'https://github.com/kcodea/ascent/releases/download';

/** Bigger than any real pack (the game is about 300 MB); a manifest claiming more is refused. */
export const MAX_PACK_BYTES = 2 * 1024 * 1024 * 1024;

export interface PhonePack {
  version: string;
  runtime: number;
  file: typeof PHONE_PACK_FILE;
  size: number;
  /** Lowercase hex SHA-256 of the zip: the shell refuses a download that does not match. */
  sha256: string;
}

const SEMVER = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

/** Strict: anything not exactly a phone manifest is null, so a web error page or a wrong file never installs. */
export function validPhoneJson(v: unknown): PhonePack | null {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  if (typeof o.version !== 'string' || !SEMVER.test(o.version)) return null;
  if (typeof o.runtime !== 'number' || !Number.isInteger(o.runtime) || o.runtime < 1) return null;
  if (o.file !== PHONE_PACK_FILE) return null;
  if (typeof o.size !== 'number' || !Number.isInteger(o.size) || o.size < 1 || o.size > MAX_PACK_BYTES) return null;
  if (typeof o.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(o.sha256)) return null;
  return { version: o.version, runtime: o.runtime, file: PHONE_PACK_FILE, size: o.size, sha256: o.sha256 };
}

export interface FeedUrls { manifest: string; zip: (pack: PhonePack) => string }

/**
 * The two addresses. With no override: "latest" from the feed, the zip from that version's own release (so a pack
 * published while the download is running cannot swap the file under it). An override (a test server) serves both
 * from one folder; it must be http(s), anything else falls back to the real feed.
 */
export function feedUrls(override?: string | null): FeedUrls {
  const o = (override ?? '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^\s/]+/.test(o)) return { manifest: `${o}/${PHONE_MANIFEST_FILE}`, zip: (p) => `${o}/${p.file}` };
  return { manifest: `${DEFAULT_FEED}/${PHONE_MANIFEST_FILE}`, zip: (p) => `${RELEASE_DOWNLOADS}/v${p.version}/${p.file}` };
}

/**
 * What the shell does with the answer from the feed:
 *  - `offline`   no usable manifest (no network, or the feed is not a phone manifest)
 *  - `store`     the pack needs a NEWER shell: update the app in the store
 *  - `early`     the pack is for an OLDER shell: this app is ahead of the published game, wait
 *  - `download`  same runtime: download and run it
 */
export type BootDecision = 'offline' | 'store' | 'early' | 'download';
export function bootDecision(pack: PhonePack | null, runtime: number): BootDecision {
  if (!pack) return 'offline';
  if (pack.runtime > runtime) return 'store';
  if (pack.runtime < runtime) return 'early';
  return 'download';
}

/**
 * The line under "The download did not finish". Only a network failure is blamed on the connection; anything else
 * shows the updater's own reason, so a player (and we) can tell them apart. The plugin's message starts with the
 * download address, which is dropped.
 */
export function failureDetail(message: string): string {
  const reason = message.replace(/^Failed to download from: \S+(?: - )?/, '').trim();
  if (/insufficient|disk space/i.test(reason)) return 'There is not enough free space on this device. Free up about 1 GB and try again.';
  if (!reason || /timed out|timeout|offline|connection|network|resolve host/i.test(reason)) return 'Check your connection and try again.';
  return `Try again. If it keeps happening, send us this: ${reason.slice(0, 200)}`;
}

/** "291 MB" / "1.2 GB": whole megabytes are precise enough for a download prompt. */
export function formatSize(bytes: number): string {
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(1)} GB`;
  return `${Math.max(1, Math.round(mb))} MB`;
}

/**
 * A pack that downloads fine but never starts is rolled back by the shell, which lands the player back on the boot
 * page. Without a limit that would download the same broken pack forever. Counted per version.
 */
export const MAX_AUTO_TRIES = 2;
export interface Tries { version: string; n: number }
export function parseTries(raw: string | null | undefined): Tries | null {
  try {
    const v = JSON.parse(raw ?? 'null') as Tries | null;
    return v && typeof v.version === 'string' && Number.isInteger(v.n) && v.n >= 0 ? { version: v.version, n: v.n } : null;
  } catch { return null; }
}
export const triesFor = (prev: Tries | null, version: string): number => (prev && prev.version === version ? prev.n : 0);
export const nextTries = (prev: Tries | null, version: string): Tries => ({ version, n: triesFor(prev, version) + 1 });
/** True once this version has been installed `MAX_AUTO_TRIES` times and still came back: stop and let the player decide. */
export const tooManyTries = (prev: Tries | null, version: string): boolean => triesFor(prev, version) >= MAX_AUTO_TRIES;
