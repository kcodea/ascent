/**
 * THE BOOT PAGE (R-MOBILE-SHELL-01): the only web page built into the store app. It holds no game. It asks the
 * release feed what the latest phone pack is, downloads it with the player's go-ahead, and hands the web view to it.
 * After that the app starts straight in the game; this page is only seen again on a fresh install or when a pack
 * failed to start and the shell rolled it back.
 *
 * The rules are in phonePack.ts (tested); this file is the screen and the two native calls:
 *   CapacitorHttp     reads phone.json natively (GitHub's download host sends no CORS headers, so `fetch` cannot)
 *   CapacitorUpdater  downloads the zip, checks its SHA-256, unpacks it and switches the web view to it
 *
 * Every state is logged with the `[ascent-boot]` prefix: the emulator test in CI reads the device log.
 */
import { CapacitorHttp } from '@capacitor/core';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { MOBILE_RUNTIME } from '../mobileRuntime';
import { bootDecision, failureDetail, feedUrls, formatSize, nextTries, parseTries, tooManyTries, validPhoneJson, type PhonePack } from './phonePack';

const TRIES_KEY = 'ascent.boot.tries';
/** Read by the running game's update check (packages/ui/src/mobileUpdate.ts FEED_OVERRIDE_KEY). TEST builds only. */
const FEED_KEY = 'ascent.shell.feed';
const urls = feedUrls(import.meta.env.VITE_PHONE_FEED);
/** Test builds only (the CI emulator has nobody to tap Download). A store build always asks. */
const AUTOSTART = import.meta.env.VITE_BOOT_AUTOSTART === '1';

const $ = (id: string): HTMLElement => document.getElementById(id)!;
const log = (msg: string): void => { console.log(`[ascent-boot] ${msg}`); };

function show(status: string, opts: { detail?: string; action?: { label: string; run: () => void }; percent?: number | null } = {}): void {
  $('status').textContent = status;
  $('detail').textContent = opts.detail ?? '';
  const btn = $('action') as HTMLButtonElement;
  btn.hidden = !opts.action;
  if (opts.action) { btn.textContent = opts.action.label; btn.onclick = opts.action.run; }
  const bar = $('bar');
  bar.hidden = opts.percent == null;
  if (opts.percent != null) {
    const p = Math.max(0, Math.min(100, Math.round(opts.percent)));
    bar.setAttribute('aria-valuenow', String(p));
    ($('fill') as HTMLElement).style.transform = `scaleX(${p / 100})`;
  }
}

const readTries = () => { try { return parseTries(localStorage.getItem(TRIES_KEY)); } catch { return null; } };
const writeTries = (version: string): void => { try { localStorage.setItem(TRIES_KEY, JSON.stringify(nextTries(readTries(), version))); } catch { /* storage blocked: the limit is lost, not the install */ } };

async function readManifest(): Promise<PhonePack | null> {
  try {
    const res = await CapacitorHttp.get({ url: urls.manifest, responseType: 'json', connectTimeout: 15_000, readTimeout: 15_000, headers: { 'Cache-Control': 'no-cache' } });
    if (res.status !== 200) { log(`manifest http ${res.status}`); return null; }
    const body: unknown = typeof res.data === 'string' ? JSON.parse(res.data) : res.data;
    return validPhoneJson(body);
  } catch (e) {
    log(`manifest error ${e instanceof Error ? e.message : String(e)}`);
    return null;
  }
}

async function install(pack: PhonePack): Promise<void> {
  log(`download start ${pack.version}`);
  show('Downloading the game', { detail: formatSize(pack.size), percent: 0 });
  try {
    // A copy from an earlier run that is still good is used as it is; a failed one is cleared first.
    const have = (await CapacitorUpdater.list()).bundles.filter((b) => b.version === pack.version);
    let bundle = have.find((b) => b.status === 'success' || b.status === 'pending');
    for (const b of have) if (b !== bundle) await CapacitorUpdater.delete({ id: b.id }).catch(() => {});
    bundle ??= await CapacitorUpdater.download({ url: urls.zip(pack), version: pack.version, checksum: pack.sha256 });
    log(`download done ${pack.version}`);
    show('Starting the game', { percent: 100 });
    writeTries(pack.version);
    await CapacitorUpdater.set({ id: bundle.id }); // the web view reloads into the pack here
  } catch (e) {
    const message = e instanceof Error ? e.message : String((e as { message?: unknown } | null)?.message ?? e);
    log(`download failed ${message}`);
    show('The download did not finish', { detail: failureDetail(message), action: { label: 'Try again', run: () => { void install(pack); } } });
  }
}

async function check(): Promise<void> {
  log('checking');
  show('Checking for the game');
  const pack = await readManifest();
  const decision = bootDecision(pack, MOBILE_RUNTIME);
  log(`decision ${decision}${pack ? ` ${pack.version} runtime ${pack.runtime}` : ''}`);
  if (decision === 'offline' || !pack) {
    show('No connection', { detail: 'ASCENT downloads the game the first time it opens. Connect to the internet and try again.', action: { label: 'Try again', run: () => { void check(); } } });
    return;
  }
  if (decision === 'store') {
    show('Update ASCENT', { detail: 'This version of the app is too old for the current game. Update ASCENT in the store.' });
    return;
  }
  if (decision === 'early') {
    show('Almost ready', { detail: 'The game for this version of the app is not published yet. Try again soon.', action: { label: 'Try again', run: () => { void check(); } } });
    return;
  }
  if (tooManyTries(readTries(), pack.version)) {
    log(`held ${pack.version}`);
    show('The game did not start', { detail: `Version ${pack.version} was downloaded but did not start on this device.`, action: { label: 'Download again', run: () => { try { localStorage.removeItem(TRIES_KEY); } catch { /* ignore */ } void install(pack); } } });
    return;
  }
  if (AUTOSTART) { void install(pack); return; }
  show('Download the game', { detail: `${formatSize(pack.size)}. Wi-Fi is recommended.`, action: { label: 'Download', run: () => { void install(pack); } } });
}

void CapacitorUpdater.addListener('updaterEvent', (ev) => {
  if (ev.type === 'download') show('Downloading the game', { detail: `${Math.round(ev.data.percent)}%`, percent: ev.data.percent });
});
// The boot page itself always "started": never let the shell think the built-in page failed.
void CapacitorUpdater.notifyAppReady().catch(() => {});
// The pack shares this page's origin, so a test build hands its feed on; a store build clears any stale one.
try {
  if (import.meta.env.VITE_PHONE_FEED) localStorage.setItem(FEED_KEY, import.meta.env.VITE_PHONE_FEED);
  else localStorage.removeItem(FEED_KEY);
} catch { /* storage blocked */ }
log(`boot runtime ${MOBILE_RUNTIME}`);
void check();
