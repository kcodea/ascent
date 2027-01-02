import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  CHECK_EVERY_MS, FEED_OVERRIDE_KEY, applyMobileUpdate, checkMobileUpdate, downloadMobileUpdate, formatPackSize, mobileUpdate, mobileUpdateLine, newerVersion,
  onMobileUpdate, resetMobileUpdateForTest, updateDecision, updateFeedUrls, validPhonePack, type PhonePack,
} from './mobileUpdate';
import { feedUrls, formatSize, validPhoneJson } from '../../../apps/mobile/src/phonePack';

/**
 * UPDATES INSIDE THE PHONE APP (R-MOBILE-UPDATE-01, owner 2026-12-15: "ok start on the update notice"). Pins:
 *  - only a LATER version for THIS app is offered; a later game for a newer app says "update in the store";
 *  - the download is asked for, never started by the check, and carries the feed's checksum to the shell;
 *  - a finished download is set for the next start and nothing restarts until the player taps;
 *  - outside the app nothing is asked and nothing is shown; offline says nothing;
 *  - the bar only mounts on the main screen.
 */
const SHA = 'b'.repeat(64);
const pack = (over: Partial<PhonePack> = {}): PhonePack => ({ version: '0.3.2', runtime: 1, file: 'ASCENT-phone.zip', size: 283_514_980, sha256: SHA, ...over });
const g = globalThis as { Capacitor?: unknown; localStorage?: unknown };
const here = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

interface Fake { calls: Array<[string, string, unknown]>; feed: unknown; feedStatus: number; current: string; builtin: string; downloadFails: boolean; events: Array<(ev: unknown) => void> }
function shell(over: Partial<Fake> = {}): Fake {
  const f: Fake = { calls: [], feed: pack(), feedStatus: 200, current: '0.3.1', builtin: '1.0.0', downloadFails: false, events: [], ...over };
  const rec = (plugin: string, method: string, fn: (a: any) => unknown) => (a: unknown) => { f.calls.push([plugin, method, a]); return Promise.resolve().then(() => fn(a)); };
  g.Capacitor = {
    isNativePlatform: () => true,
    getPlatform: () => 'android',
    Plugins: {
      CapacitorHttp: { request: rec('CapacitorHttp', 'request', () => ({ status: f.feedStatus, data: f.feed })) },
      CapacitorUpdater: {
        current: rec('CapacitorUpdater', 'current', () => ({ bundle: { id: 'cur', version: f.current }, native: '1.0' })),
        getBuiltinVersion: rec('CapacitorUpdater', 'getBuiltinVersion', () => ({ version: f.builtin })),
        download: rec('CapacitorUpdater', 'download', (a) => { if (f.downloadFails) throw new Error('checksum'); return { id: 'new-id', version: a.version }; }),
        next: rec('CapacitorUpdater', 'next', () => ({})),
        set: rec('CapacitorUpdater', 'set', () => ({})),
        addListener: (_name: string, cb: (ev: unknown) => void) => { f.events.push(cb); return Promise.resolve({ remove: () => {} }); },
      },
    },
  };
  return f;
}
const called = (f: Fake, method: string) => f.calls.filter((c) => c[1] === method);

beforeEach(() => { resetMobileUpdateForTest(); });
afterEach(() => { delete g.Capacitor; delete g.localStorage; vi.useRealTimers(); });

describe('the rules', () => {
  it('compares releases by major.minor.patch', () => {
    expect(newerVersion('0.3.2', '0.3.1')).toBe(true);
    expect(newerVersion('0.10.0', '0.9.9')).toBe(true);
    expect(newerVersion('1.0.0', '0.99.99')).toBe(true);
    expect(newerVersion('0.3.1', '0.3.1')).toBe(false);
    expect(newerVersion('0.3.0', '0.3.1')).toBe(false);
    expect(newerVersion('junk', '0.3.1')).toBe(false);
  });

  it('offers only a later version made for this app', () => {
    expect(updateDecision(pack(), '0.3.1', 1)).toBe('available');
    expect(updateDecision(pack(), '0.3.2', 1)).toBe('current'); // the same version is never reinstalled
    expect(updateDecision(pack({ version: '0.3.0' }), '0.3.1', 1)).toBe('current'); // never a downgrade
    expect(updateDecision(pack({ runtime: 2 }), '0.3.1', 1)).toBe('store');
    expect(updateDecision(pack({ runtime: 1 }), '0.3.1', 2)).toBe('current'); // a pack for an older app is ignored
    expect(updateDecision(null, '0.3.1', 1)).toBe('off');
    expect(updateDecision(pack(), null, 1)).toBe('off');
    expect(updateDecision(pack(), '0.3.1', null)).toBe('off');
  });

  it('agrees with the shell on what a phone manifest is, where it lives and how a size reads', () => {
    for (const v of [pack(), { ...pack(), file: 'ASCENT-pack.zip' }, { ...pack(), sha256: 'B'.repeat(64) }, { ...pack(), runtime: 0 }, { ...pack(), size: 0 }, { ...pack(), version: 'v1' }, null, [], 'x']) {
      expect(validPhonePack(v), JSON.stringify(v)).toEqual(validPhoneJson(v));
    }
    for (const o of [undefined, null, '', 'http://10.0.2.2:8080/', 'file:///x', 'javascript:1']) {
      expect(updateFeedUrls(o).manifest, String(o)).toBe(feedUrls(o).manifest);
      expect(updateFeedUrls(o).zip(pack()), String(o)).toBe(feedUrls(o).zip(pack() as never));
    }
    for (const n of [1, 283_514_980, 1.5 * 1024 ** 3]) expect(formatPackSize(n)).toBe(formatSize(n));
  });

  it('says what each state is, and only three of them have a button', () => {
    const s = (state: string, percent = 0) => mobileUpdateLine({ state: state as never, version: '0.3.2', size: 283_514_980, percent });
    expect(s('available')).toEqual({ head: 'Update v0.3.2 is out', detail: '270 MB download', button: 'Download', tap: 'download' });
    expect(s('downloading', 42.6)).toEqual({ head: 'Downloading update v0.3.2', detail: '43%', button: null, tap: null });
    expect(s('ready')).toEqual({ head: 'Update v0.3.2 is ready', detail: 'Restarts the game to use it', button: 'Update now', tap: 'restart' });
    expect(s('failed')).toMatchObject({ button: 'Try again', tap: 'download' });
    expect(s('store')).toMatchObject({ head: 'A newer ASCENT (v0.3.2) is out', button: null, tap: null });
    expect(s('current').head).toBe('');
    expect(s('off').head).toBe('');
  });
});

describe('outside the app', () => {
  it('asks nothing and does nothing', async () => {
    expect(await checkMobileUpdate(true)).toMatchObject({ state: 'off' });
    expect(await downloadMobileUpdate()).toMatchObject({ state: 'off' });
    expect(() => applyMobileUpdate()).not.toThrow();
    const f = shell();
    (g.Capacitor as { isNativePlatform: () => boolean }).isNativePlatform = () => false;
    await checkMobileUpdate(true);
    expect(f.calls).toEqual([]);
  });
});

describe('inside the app', () => {
  it('finds a newer pack, but does not download until asked', async () => {
    const f = shell();
    const seen: string[] = [];
    onMobileUpdate((s) => seen.push(s.state));
    expect(await checkMobileUpdate()).toEqual({ state: 'available', version: '0.3.2', size: 283_514_980, percent: 0 });
    expect(called(f, 'request')[0]![2]).toMatchObject({ url: 'https://github.com/kcodea/ascent/releases/latest/download/phone.json', method: 'GET' });
    expect(called(f, 'download')).toEqual([]);
    expect(seen).toEqual(['available']);
  });

  it('downloads with the feed\'s checksum from that version\'s own release, sets it for the next start, and restarts only on a tap', async () => {
    const f = shell();
    await checkMobileUpdate();
    const done = downloadMobileUpdate();
    expect(mobileUpdate().state).toBe('downloading');
    await Promise.resolve(); await Promise.resolve();
    f.events[0]?.({ type: 'download', data: { percent: 37 } });
    expect(mobileUpdate().percent).toBe(37);
    expect(await done).toMatchObject({ state: 'ready', version: '0.3.2', percent: 100 });
    expect(called(f, 'download')[0]![2]).toEqual({ url: 'https://github.com/kcodea/ascent/releases/download/v0.3.2/ASCENT-phone.zip', version: '0.3.2', checksum: SHA });
    expect(called(f, 'next')[0]![2]).toEqual({ id: 'new-id' });
    expect(called(f, 'set')).toEqual([]); // nothing restarts by itself
    applyMobileUpdate();
    expect(called(f, 'set')[0]![2]).toEqual({ id: 'new-id' });
  });

  it('a failed download says so and can be tried again', async () => {
    const f = shell({ downloadFails: true });
    await checkMobileUpdate();
    expect(await downloadMobileUpdate()).toMatchObject({ state: 'failed', version: '0.3.2' });
    expect(called(f, 'next')).toEqual([]);
    applyMobileUpdate();
    expect(called(f, 'set')).toEqual([]);
    f.downloadFails = false;
    expect(await downloadMobileUpdate()).toMatchObject({ state: 'ready' });
  });

  it('a newer game for a newer app points at the store and cannot be downloaded', async () => {
    const f = shell({ feed: pack({ runtime: 2 }) });
    expect(await checkMobileUpdate()).toMatchObject({ state: 'store', version: '0.3.2' });
    expect(await downloadMobileUpdate()).toMatchObject({ state: 'store' });
    expect(called(f, 'download')).toEqual([]);
  });

  it('reads the app\'s runtime from its built-in version, so a store update is noticed', async () => {
    shell({ builtin: '2.0.0', feed: pack({ runtime: 2 }) });
    expect(await checkMobileUpdate()).toMatchObject({ state: 'available' });
  });

  it('says nothing when up to date, offline, or the feed is not a phone manifest', async () => {
    shell({ current: '0.3.2' });
    expect(mobileUpdateLine(await checkMobileUpdate()).head).toBe('');
    resetMobileUpdateForTest();
    shell({ feedStatus: 404 });
    expect(await checkMobileUpdate()).toMatchObject({ state: 'off' });
    resetMobileUpdateForTest();
    shell({ feed: '<html>Not Found</html>' });
    expect(await checkMobileUpdate()).toMatchObject({ state: 'off' });
  });

  it('asks the feed at most once per interval, and never while downloading or ready', async () => {
    vi.useFakeTimers({ now: 1_000_000 });
    const f = shell({ current: '0.3.2' });
    await checkMobileUpdate();
    await checkMobileUpdate();
    expect(called(f, 'request')).toHaveLength(1);
    vi.setSystemTime(1_000_000 + CHECK_EVERY_MS + 1);
    f.current = '0.3.1';
    expect(await checkMobileUpdate()).toMatchObject({ state: 'available' });
    expect(called(f, 'request')).toHaveLength(2);
    await downloadMobileUpdate();
    vi.setSystemTime(1_000_000 + 3 * CHECK_EVERY_MS);
    expect(await checkMobileUpdate(true)).toMatchObject({ state: 'ready' });
    expect(called(f, 'request')).toHaveLength(2);
  });

  it('a test build\'s feed override is used only when it is http(s)', async () => {
    const store = new Map<string, string>([[FEED_OVERRIDE_KEY, 'http://10.0.2.2:8080']]);
    g.localStorage = { getItem: (k: string) => store.get(k) ?? null };
    const f = shell();
    await checkMobileUpdate();
    expect(called(f, 'request')[0]![2]).toMatchObject({ url: 'http://10.0.2.2:8080/phone.json' });
    await downloadMobileUpdate();
    expect(called(f, 'download')[0]![2]).toMatchObject({ url: 'http://10.0.2.2:8080/ASCENT-phone.zip' });
  });
});

describe('where it shows', () => {
  it('the bar is mounted on the main screen only, and asks nothing outside the app', () => {
    const home = here('./partyHome/PartyHome.tsx');
    expect(home).toContain('<MobileUpdateNotice />');
    const notice = here('./MobileUpdateNotice.tsx');
    expect(notice).toContain('if (!isMobileShell()) return undefined;');
    expect(notice).not.toMatch(/\stitle=/);
  });

  it('R-MOBILE-UPDATE-BIG-01: a row of the Play screen under START, full width, never a floating layer', () => {
    expect(here('./partyHome/PartyHome.tsx')).toMatch(/\{actions\}\s+(\{\/\*.*\*\/\}\s+)?<MobileUpdateNotice \/>\s+<\/main>/);
    const css = here('./mobileUpdateNotice.css');
    expect(css).toMatch(/\.ph-stage > \.mupd \{ grid-area: 2 \/ 1 \/ 3 \/ 3; \}/);
    expect(css).not.toMatch(/position: (fixed|sticky)|z-index|cursor:/);
    // The bar's row comes out of the room START is levelled in, or START would sit off the card's foot.
    expect(here('./partyHome/shell/sideNav.css')).toContain('var(--ph-updrow, 0px)');
  });

  it('the update module imports no native library, so the game bundle stays free of one', () => {
    const src = here('./mobileUpdate.ts');
    expect([...src.matchAll(/^import .* from '([^']+)';$/gm)].map((m) => m[1])).toEqual(['./mobileShell']);
  });
});
