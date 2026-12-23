import { afterEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { confirmShellBoot, isMobileShell, mobileShellPlatform, readShellCrashNotes, setShellPlaying } from './mobileShell';
import { detectLiteArt } from './phoneArt';
import { HUB_PAGE_ORIGINS } from './friends/dm/hubUrl';

/**
 * THE GAME INSIDE THE PHONE APP SHELL (R-MOBILE-SHELL-01, owner 2026-12-15 on the iOS + Android apps: "Yes, start it").
 * Pins:
 *  - the shell is detected only from the bridge it injects, and never in a browser, the desktop app or a test;
 *  - the game tells the shell it started, first thing, and that call can never throw;
 *  - in the shell the game is always on the phone art path (the pack ships no full-size art), whatever the device
 *    reports and whatever override is stored;
 *  - the app signs in with the code, not an emailed link to its own (unreachable) address;
 *  - the Android app's page origin is on the allow-lists, and the two app origins match the shell's config.
 */
const here = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
const g = globalThis as { Capacitor?: unknown };
afterEach(() => { delete g.Capacitor; });

describe('detecting the shell', () => {
  it('is false with no bridge, with a web-only bridge, and with a bridge that throws', () => {
    expect(isMobileShell()).toBe(false);
    expect(mobileShellPlatform()).toBeNull();
    g.Capacitor = { isNativePlatform: () => false, getPlatform: () => 'web' };
    expect(isMobileShell()).toBe(false);
    g.Capacitor = { isNativePlatform: () => { throw new Error('x'); } };
    expect(isMobileShell()).toBe(false);
    g.Capacitor = {};
    expect(isMobileShell()).toBe(false);
  });

  it('is true inside the app, and names the platform', () => {
    g.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android' };
    expect(isMobileShell()).toBe(true);
    expect(mobileShellPlatform()).toBe('android');
    g.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'ios' };
    expect(mobileShellPlatform()).toBe('ios');
    g.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'electron' };
    expect(mobileShellPlatform()).toBeNull();
  });
});

describe('telling the shell a game is on screen (R-MOBILE-PLAYING-01)', () => {
  it('passes on and off inside the app, does nothing outside it, and survives an older app without the plugin', () => {
    const setPlaying = vi.fn(() => Promise.reject(new Error('x')));
    g.Capacitor = { isNativePlatform: () => false, Plugins: { GameScreen: { setPlaying } } };
    setShellPlaying(true);
    expect(setPlaying).not.toHaveBeenCalled();
    g.Capacitor = { isNativePlatform: () => true, Plugins: { GameScreen: { setPlaying } } };
    setShellPlaying(true);
    setShellPlaying(false);
    expect(setPlaying.mock.calls).toEqual([[{ playing: true }], [{ playing: false }]]);
    g.Capacitor = { isNativePlatform: () => true, Plugins: {} };
    expect(() => setShellPlaying(true)).not.toThrow();
  });

  it('a game is on only past the menus and hero select, with the in-game menu closed', () => {
    const src = here('./Game.tsx');
    expect(src).toContain('const playing = !preRun && !heroPicking && !gameMenuOpen;');
    expect(src).toContain('useEffect(() => { setShellPlaying(playing); }, [playing]);');
  });
});

describe('the app\'s notes for a crash report (R-MOBILE-CRASH-NOTES-01)', () => {
  const run = { launchedAt: 1000, events: [{ t: 1000, k: 'launch' }], recent: [[5, 900, 3000, 700, 0]], minutes: [] };
  const shell = (crashNotes: unknown): void => { g.Capacitor = { isNativePlatform: () => true, Plugins: { GameScreen: { crashNotes } } }; };

  it('reads this run and the one before', async () => {
    shell(() => Promise.resolve({ notes: JSON.stringify({ current: run, previous: run }) }));
    expect(await readShellCrashNotes()).toEqual({ current: run, previous: run });
    shell(() => Promise.resolve({ notes: JSON.stringify({ current: run, previous: null }) }));
    expect(await readShellCrashNotes()).toEqual({ current: run });
  });

  it('is null in a browser, on an app without it, on an error, on nonsense and when nothing answers', async () => {
    expect(await readShellCrashNotes()).toBeNull();
    g.Capacitor = { isNativePlatform: () => true, Plugins: { GameScreen: {} } };
    expect(await readShellCrashNotes()).toBeNull();
    for (const bad of [
      () => Promise.reject(new Error('x')), () => { throw new Error('x'); }, () => Promise.resolve({}),
      () => Promise.resolve({ notes: '{' }), () => Promise.resolve({ notes: '{"current":{}}' }), () => new Promise(() => {}),
    ]) { shell(bad); expect(await readShellCrashNotes(20)).toBeNull(); }
  });
});

describe('telling the shell the pack started', () => {
  it('calls the updater once per call inside the app, and does nothing outside it', () => {
    const notifyAppReady = vi.fn(() => Promise.resolve({}));
    confirmShellBoot();
    g.Capacitor = { isNativePlatform: () => false, Plugins: { CapacitorUpdater: { notifyAppReady } } };
    confirmShellBoot();
    expect(notifyAppReady).not.toHaveBeenCalled();
    g.Capacitor = { isNativePlatform: () => true, Plugins: { CapacitorUpdater: { notifyAppReady } } };
    confirmShellBoot();
    expect(notifyAppReady).toHaveBeenCalledTimes(1);
  });

  it('never throws: a missing plugin, a rejecting call and a throwing call are all swallowed', async () => {
    g.Capacitor = { isNativePlatform: () => true };
    expect(() => confirmShellBoot()).not.toThrow();
    g.Capacitor = { isNativePlatform: () => true, Plugins: { CapacitorUpdater: { notifyAppReady: () => Promise.reject(new Error('no')) } } };
    expect(() => confirmShellBoot()).not.toThrow();
    g.Capacitor = { isNativePlatform: () => true, Plugins: { CapacitorUpdater: { notifyAppReady: () => { throw new Error('no'); } } } };
    expect(() => confirmShellBoot()).not.toThrow();
    await Promise.resolve();
  });

  it('is the first thing the game does after error reporting, before the stage and the loading gate', () => {
    const main = here('../../../apps/web/src/main.tsx');
    const at = main.indexOf('\nconfirmShellBoot();');
    expect(at).toBeGreaterThan(main.indexOf('\ninstallErrorReporting();'));
    expect(at).toBeLessThan(main.indexOf('\ninstallStage();'));
  });
});

describe('the app is always on the phone path', () => {
  const desktopLike = { ua: 'Mozilla/5.0 (Linux; Android 14)', maxTouchPoints: 0, coarse: false, shortSide: 1080 };
  it('whatever the device reports (an emulator reports a mouse and a big screen)', () => {
    expect(detectLiteArt(desktopLike)).toEqual({ lite: false, reason: null });
    expect(detectLiteArt({ ...desktopLike, shell: true })).toEqual({ lite: true, reason: 'app' });
  });
  it('even with a stored "full" override, since the pack has no full-size art to load', () => {
    expect(detectLiteArt({ ...desktopLike, shell: true, override: 'full' })).toEqual({ lite: true, reason: 'app' });
    expect(detectLiteArt({ ...desktopLike, override: 'full' })).toEqual({ lite: false, reason: 'override' });
  });
  it('and the phone performance gate counts the app as a touch device', () => {
    expect(here('./deviceClass.ts')).toContain('classifyPhone(isTouchDevice() || isMobileShell(), ');
  });
});

describe('sign-in and servers', () => {
  it('the app signs in with the code, never an emailed link to its own address', () => {
    expect(here('./remoteBoards.ts')).toContain("const emailRedirectTo = /^https?:\\/\\//.test(origin) && !isMobileShell() ? origin : undefined;");
  });

  it('both app origins are accepted by the friends server list, and match the shell config', () => {
    expect(HUB_PAGE_ORIGINS).toContain('app://ascent'); // iOS, the same as the desktop app
    expect(HUB_PAGE_ORIGINS).toContain('https://ascent'); // Android
    const cfg = here('../../../apps/mobile/capacitor.config.ts');
    expect(cfg).toContain("iosScheme: 'app'");
    expect(cfg).toContain("androidScheme: 'https'");
    expect(cfg).toContain("hostname: 'ascent'");
    for (const toml of ['wrangler.toml', 'hub.wrangler.toml']) expect(here(`../../../workers/versus/${toml}`), toml).toMatch(/^ALLOWED_ORIGINS = "[^"]*,https:\/\/ascent,[^"]*"$/m);
  });
});
