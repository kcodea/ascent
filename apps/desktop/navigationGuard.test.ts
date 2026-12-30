import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { isSafeExternalUrl, isGameUrl, guardGameWindow } = require('./navigationGuard.cjs') as {
  isSafeExternalUrl: (u: unknown) => boolean;
  isGameUrl: (u: unknown) => boolean;
  guardGameWindow: (wc: unknown, open: (u: string) => unknown, log?: (s: string) => void) => void;
};

describe('the game window never leaves the bundle (R-DESKTOP-NAV-01)', () => {
  it('only a plain https link may open in the system browser', () => {
    expect(isSafeExternalUrl('https://store.steampowered.com/app/1')).toBe(true);
    for (const bad of ['http://example.com', 'file:///C:/Windows/System32/calc.exe', 'ms-msdt:/id PCWDiagnostic', 'search-ms:query=x',
      'javascript:alert(1)', 'app://ascent/index.html', 'steam://run/1', 'mailto:a@b.c', 'https://user:pw@example.com', 'not a url', '', null, 42]) {
      expect(isSafeExternalUrl(bad), String(bad)).toBe(false);
    }
  });

  it('only app://ascent counts as the game', () => {
    expect(isGameUrl('app://ascent/index.html')).toBe(true);
    expect(isGameUrl('app://ascent/#/collection')).toBe(true);
    for (const bad of ['app://other/index.html', 'https://ascent/index.html', 'https://evil.example/app://ascent', 'file:///x', null]) {
      expect(isGameUrl(bad), String(bad)).toBe(false);
    }
  });

  it('wired: a bad link is denied and never opened; a navigation off the bundle is cancelled', () => {
    const handlers: Record<string, (e: { preventDefault: () => void }, url: string) => void> = {};
    let openHandler: ((d: { url: string }) => { action: string }) | null = null;
    const wc = {
      setWindowOpenHandler: (fn: (d: { url: string }) => { action: string }) => { openHandler = fn; },
      on: (ev: string, fn: (e: { preventDefault: () => void }, url: string) => void) => { handlers[ev] = fn; },
    };
    const opened: string[] = [];
    guardGameWindow(wc, (u) => { opened.push(u); });
    expect(openHandler!({ url: 'file:///C:/x.exe' })).toEqual({ action: 'deny' });
    expect(openHandler!({ url: 'https://example.com/a' })).toEqual({ action: 'deny' });
    expect(opened).toEqual(['https://example.com/a']);
    for (const ev of ['will-navigate', 'will-redirect']) {
      let stopped = 0;
      handlers[ev]!({ preventDefault: () => { stopped++; } }, 'https://evil.example/');
      handlers[ev]!({ preventDefault: () => { stopped++; } }, 'app://ascent/index.html');
      expect(stopped, ev).toBe(1);
    }
  });

  it('main.cjs opens external links only through the guard', () => {
    const main = readFileSync(join(__dirname, 'main.cjs'), 'utf8');
    const calls = main.split('\n').filter((l) => l.includes('shell.openExternal('));
    expect(calls.length).toBe(2);
    expect(calls[0]).toContain('guardGameWindow(win.webContents');
    // The launcher's parchment (R-LAUNCHER-12): the shell's own address, through the same check.
    expect(calls[1]).toContain('if (isSafeExternalUrl(url)) void shell.openExternal(url)');
  });
});
