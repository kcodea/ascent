// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * RANKED NEEDS THE NEWEST VERSION (R-RANKED-LATEST-01, owner 2026-12-15: "can we have it so they cannot play ranked if
 * they are on an older version? any current games can continue until complete, but after that all ranked shoudl be
 * unavailable until updated").
 */
const g = globalThis as unknown as { __APP_VERSION__: string };
const answer = (body: unknown, ok = true): typeof fetch => (async () => ({ ok, json: async () => body })) as unknown as typeof fetch;

let lv: typeof import('./latestVersion');
beforeEach(async () => {
  g.__APP_VERSION__ = '0.2.33';
  vi.stubEnv('DEV', false);
  lv = await import('./latestVersion');
  lv.resetLatestVersionForTest();
});
afterEach(() => { vi.unstubAllEnvs(); });

describe('reading versions', () => {
  it('compares versions as numbers and never calls an unreadable one newer', () => {
    expect(lv.isNewerVersion('v0.2.34', '0.2.33')).toBe(true);
    expect(lv.isNewerVersion('0.10.0', '0.9.9')).toBe(true);
    expect(lv.isNewerVersion('0.2.33', '0.2.33')).toBe(false);
    expect(lv.isNewerVersion('0.2.32', '0.2.33')).toBe(false);
    expect(lv.isNewerVersion('latest', '0.2.33')).toBe(false);
    expect(lv.isNewerVersion('0.2.34', 'dev')).toBe(false);
  });

  it('takes the version from a published release only', () => {
    expect(lv.versionOfRelease({ tag_name: 'v0.2.34' })).toBe('0.2.34');
    expect(lv.versionOfRelease({ tag_name: 'v0.2.34', draft: true })).toBeNull();
    expect(lv.versionOfRelease({ tag_name: 'v0.2.34', prerelease: true })).toBeNull();
    expect(lv.versionOfRelease({ message: 'API rate limit exceeded' })).toBeNull();
    expect(lv.versionOfRelease(null)).toBeNull();
  });
});

describe('the lock', () => {
  it('is open until a newer version is seen, then names it and how to update', async () => {
    expect(lv.rankedLockReason()).toBeNull();
    await lv.checkLatestVersion(true, answer({ tag_name: 'v0.2.33' }));
    expect(lv.rankedLockReason()).toBeNull();
    await lv.checkLatestVersion(true, answer({ tag_name: 'v0.2.34' }));
    expect(lv.rankedLockReason()).toBe('Version 0.2.34 is out. Reload the page to update, then Ranked opens again.');
    expect(lv.rankedLockLine('0.2.34', 'desktop')).toContain('Restart ASCENT to update');
    expect(lv.rankedLockLine('0.2.34', 'phone')).toContain('Update the game');
  });

  it('fails open: a refused, broken or failed ask locks nothing', async () => {
    await lv.checkLatestVersion(true, answer({ message: 'rate limited' }, false));
    await lv.checkLatestVersion(true, answer('not json at all'));
    await lv.checkLatestVersion(true, (async () => { throw new Error('offline'); }) as unknown as typeof fetch);
    expect(lv.rankedLockReason()).toBeNull();
  });

  it('once a newer version is seen, a later failure or an older answer does not unlock', async () => {
    await lv.checkLatestVersion(true, answer({ tag_name: 'v0.2.35' }));
    await lv.checkLatestVersion(true, (async () => { throw new Error('offline'); }) as unknown as typeof fetch);
    await lv.checkLatestVersion(true, answer({ tag_name: 'v0.2.33' }));
    expect(lv.newerRelease()).toBe('0.2.35');
  });

  it('tells listeners when the newest version changes, and asks at most once per gap', async () => {
    const heard = vi.fn();
    lv.onLatestVersion(heard);
    const f = vi.fn(answer({ tag_name: 'v0.2.34' }));
    let t = 1_000_000;
    await lv.checkLatestVersion(false, f, () => t);
    await lv.checkLatestVersion(false, f, () => t + 1000);
    expect(f).toHaveBeenCalledTimes(1);
    expect(heard).toHaveBeenCalledTimes(1);
    t += lv.CHECK_MIN_GAP_MS + 1;
    await lv.checkLatestVersion(false, f, () => t);
    expect(f).toHaveBeenCalledTimes(2);
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it('a development server never asks and never locks', async () => {
    vi.stubEnv('DEV', true);
    const f = vi.fn(answer({ tag_name: 'v9.9.9' }));
    await lv.checkLatestVersion(true, f);
    expect(f).not.toHaveBeenCalled();
    expect(lv.rankedLockReason()).toBeNull();
  });
});

describe('where the lock is applied', () => {
  const read = (rel: string): string => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

  it('locks only a NEW Ranked or Ranked Duos start, and leaves a Duos game under way alone', () => {
    const home = read('./partyHome/PartyHome.tsx');
    expect(home).toContain("if (rankedLock && (mode.id === 'ranked' || (mode.id === 'duos' && !inGame))) { startOk = false;");
    expect(home).toContain('useEffect(() => watchLatestVersion(), []);');
    // No other mode is named by the lock.
    const line = home.split('\n').find((l) => l.includes('if (rankedLock &&'))!;
    for (const m of ['practice', 'unranked', 'gauntlet', 'versus', 'group', 'vduos', 'learn']) expect(line).not.toContain(`'${m}'`);
  });

  it('the title refuses a ranked start too', () => {
    expect(read('./Title.tsx')).toContain('if (rankedLockReason()) return;');
  });

  it('nothing in the store or the rating upload reads the lock: a game under way finishes and is rated', () => {
    expect(read('./store.ts')).not.toContain('latestVersion');
  });
});
