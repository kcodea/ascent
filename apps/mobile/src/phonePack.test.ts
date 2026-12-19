import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  type PhonePack, DEFAULT_FEED, MAX_AUTO_TRIES, MAX_PACK_BYTES, PHONE_PACK_FILE, bootDecision, feedUrls, formatSize, nextTries, parseTries, tooManyTries, triesFor, validPhoneJson, failureDetail,
} from './phonePack';

/**
 * THE PHONE PACK RULES (R-MOBILE-SHELL-01): what counts as a phone manifest, where it is read from, what the shell
 * does with it, and when it stops retrying a pack that will not start.
 */
const SHA = 'a'.repeat(64);
const good: PhonePack = { version: '0.3.1', runtime: 1, file: PHONE_PACK_FILE, size: 305_000_000, sha256: SHA };

describe('the phone manifest', () => {
  it('accepts exactly the five fields, and returns only those', () => {
    expect(validPhoneJson(good)).toEqual(good);
    expect(validPhoneJson({ ...good, extra: 'x', url: 'https://evil.example/x.zip' })).toEqual(good);
    expect(validPhoneJson({ ...good, version: '1.2.3-beta.1' })?.version).toBe('1.2.3-beta.1');
  });

  it('refuses anything else, so an error page or the desktop manifest never installs', () => {
    for (const bad of [
      null, 'x', [], {}, { ...good, version: '1.2' }, { ...good, version: 'v1.2.3' }, { ...good, runtime: 0 }, { ...good, runtime: 1.5 }, { ...good, runtime: '1' },
      { ...good, file: 'ASCENT-pack.zip' }, { ...good, file: '../x.zip' }, { ...good, size: 0 }, { ...good, size: MAX_PACK_BYTES + 1 }, { ...good, size: 1.5 },
      { ...good, sha256: 'A'.repeat(64) }, { ...good, sha256: 'a'.repeat(63) }, { ...good, sha256: undefined },
    ]) expect(validPhoneJson(bad), JSON.stringify(bad)).toBeNull();
  });
});

describe('where it is read from', () => {
  it('latest from the release feed, the zip from that version\'s own release', () => {
    const u = feedUrls();
    expect(u.manifest).toBe(`${DEFAULT_FEED}/phone.json`);
    expect(u.manifest).toBe('https://github.com/kcodea/ascent/releases/latest/download/phone.json');
    expect(u.zip(good)).toBe('https://github.com/kcodea/ascent/releases/download/v0.3.1/ASCENT-phone.zip');
  });

  it('a test server serves both from one folder; anything that is not http(s) is ignored', () => {
    const u = feedUrls('http://10.0.2.2:8080/feed/');
    expect(u.manifest).toBe('http://10.0.2.2:8080/feed/phone.json');
    expect(u.zip(good)).toBe('http://10.0.2.2:8080/feed/ASCENT-phone.zip');
    for (const bad of ['', '  ', null, undefined, 'file:///x', 'javascript:alert(1)', 'ftp://x/y', 'https://']) expect(feedUrls(bad).manifest, String(bad)).toBe(`${DEFAULT_FEED}/phone.json`);
  });
});

describe('what the shell does', () => {
  it('downloads only a pack for its own runtime', () => {
    expect(bootDecision(null, 1)).toBe('offline');
    expect(bootDecision(good, 1)).toBe('download');
    expect(bootDecision({ ...good, runtime: 2 }, 1)).toBe('store');
    expect(bootDecision({ ...good, runtime: 1 }, 2)).toBe('early');
  });

  it('shows the size in whole megabytes', () => {
    expect(formatSize(305_000_000)).toBe('291 MB');
    expect(formatSize(1)).toBe('1 MB');
    expect(formatSize(1.5 * 1024 * 1024 * 1024)).toBe('1.5 GB');
  });
});

describe('a pack that will not start is not downloaded forever', () => {
  it('counts installs per version and stops at the limit', () => {
    let t = parseTries(null);
    expect(tooManyTries(t, '0.3.1')).toBe(false);
    for (let i = 0; i < MAX_AUTO_TRIES; i++) t = nextTries(t, '0.3.1');
    expect(triesFor(t, '0.3.1')).toBe(MAX_AUTO_TRIES);
    expect(tooManyTries(t, '0.3.1')).toBe(true);
    expect(tooManyTries(t, '0.3.2')).toBe(false); // a new version starts fresh
    expect(nextTries(t, '0.3.2')).toEqual({ version: '0.3.2', n: 1 });
  });

  it('reads the stored count defensively', () => {
    expect(parseTries('{"version":"0.3.1","n":2}')).toEqual({ version: '0.3.1', n: 2 });
    for (const bad of ['', 'x', '{}', '{"version":1,"n":1}', '{"version":"a","n":-1}', '{"version":"a","n":1.5}']) expect(parseTries(bad), bad).toBeNull();
  });
});

describe('the boot page', () => {
  const boot = readFileSync(fileURLToPath(new URL('./boot.ts', import.meta.url)), 'utf8');
  const html = readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');

  it('hands the checksum to the download, and counts the install before switching to the pack', () => {
    expect(boot).toContain('checksum: pack.sha256');
    expect(boot.indexOf('writeTries(pack.version)')).toBeLessThan(boot.indexOf('CapacitorUpdater.set({ id: bundle.id })'));
  });

  it('asks before a large download unless it is the CI test build', () => {
    expect(boot).toContain("const AUTOSTART = import.meta.env.VITE_BOOT_AUTOSTART === '1';");
    expect(boot).toMatch(/if \(AUTOSTART\) \{ void install\(pack\); return; \}\s+show\('Download the game'/);
  });

  it('loads nothing from another site and uses no rendered title', () => {
    expect(html).not.toMatch(/https?:\/\//);
    expect(html).not.toMatch(/\stitle=/);
  });
});

describe('a failed download says why', () => {
  const from = 'Failed to download from: https://github.com/kcodea/ascent/releases/download/v0.2.34/ASCENT-phone.zip - ';
  it('blames the connection only for a network failure', () => {
    expect(failureDetail(from + 'The network connection was lost.')).toBe('Check your connection and try again.');
    expect(failureDetail('')).toBe('Check your connection and try again.');
  });
  it('names the reason for anything else, without the download address', () => {
    const d = failureDetail(from + 'Bundle version 0.2.34 is below native version 1.0.0 (builtinMinimum)');
    expect(d).toContain('Bundle version 0.2.34 is below native version 1.0.0');
    expect(d).not.toContain('https://');
    expect(d).not.toContain('connection');
  });
  it('asks for free space when that is the problem', () => {
    expect(failureDetail(from + 'Insufficient disk space for download')).toMatch(/free space/);
  });
});

describe('the emulator test stands in for the real game', () => {
  it('uses game versions below the app\'s own number, like the real ones', () => {
    const feed = readFileSync(fileURLToPath(new URL('../test/fakeFeed.mjs', import.meta.url)), 'utf8');
    expect(feed).toMatch(/versionArg = '0\.\d+\.\d+'/);
  });
});
