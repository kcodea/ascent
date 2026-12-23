import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { isFullscreen, setFullscreen } = require('./fullscreen.cjs');
const { gameWindowOptions } = require('./gameWindowOptions.cjs');
const mac = JSON.parse(readFileSync(new URL('./electron-builder.mac-test.json', import.meta.url), 'utf8'));
const win = JSON.parse(readFileSync(new URL('./electron-builder.json', import.meta.url), 'utf8'));

describe('the Mac test build', () => {
  it('can never update itself into the released Windows pack', () => {
    expect(mac.publish).toBeNull();
  });
  it('is ad-hoc signed, without the hardened runtime that would reject Electron’s framework', () => {
    expect(mac.mac.identity).toBe('-');
    expect(mac.mac.hardenedRuntime).toBe(false);
  });
  it('ships the same game and shell as the Windows app', () => {
    expect(mac.extraResources).toEqual(win.extraResources);
    expect(mac.directories.app).toBe(win.directories.app);
    expect(mac.appId).toBe(win.appId);
  });
});

describe('fullscreen per platform', () => {
  const fake = () => {
    const calls: string[] = [];
    return {
      calls,
      isFullScreen: () => { calls.push('native?'); return false; },
      isSimpleFullScreen: () => { calls.push('simple?'); return false; },
      setFullScreen: (v: boolean) => { calls.push(`native ${v}`); },
      setSimpleFullScreen: (v: boolean) => { calls.push(`simple ${v}`); },
    };
  };
  it('is simple fullscreen on macOS and native fullscreen on Windows', () => {
    for (const [platform, kind] of [['darwin', 'simple'], ['win32', 'native']] as const) {
      const w = fake();
      isFullscreen(w, platform);
      setFullscreen(w, true, platform);
      expect(w.calls).toEqual([`${kind}?`, `${kind} true`]);
    }
  });
  it('creates the game window fullscreen on Windows only', () => {
    expect(gameWindowOptions({ dirname: '.', fullscreen: true, platform: 'win32' }).fullscreen).toBe(true);
    expect(gameWindowOptions({ dirname: '.', fullscreen: true, platform: 'darwin' }).fullscreen).toBe(false);
  });
});
