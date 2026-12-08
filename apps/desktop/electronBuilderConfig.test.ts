import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const cfg = JSON.parse(readFileSync(new URL('./electron-builder.json', import.meta.url), 'utf8'));

describe('electron-builder.json (the CI installer contract)', () => {
  it('names the app and its install identity', () => {
    expect(cfg.productName).toBe('ASCENT');
    expect(cfg.appId).toBe('com.kcodea.ascent');
  });
  it('builds a per-user one-click NSIS installer with a stable file name', () => {
    expect(cfg.win.target).toEqual(expect.arrayContaining(['nsis']));
    expect(cfg.nsis.artifactName).toBe('ASCENT-Setup.${ext}');
    expect(cfg.nsis.oneClick).toBe(true);
    expect(cfg.nsis.perMachine).toBe(false);
  });
  it('updates from the permanent latest-release URL', () => {
    expect(cfg.publish).toEqual({ provider: 'generic', url: 'https://github.com/kcodea/ascent/releases/latest/download' });
  });
  it('includes installer.nsh, whose uninstaller removes the game packs folder and nothing else', () => {
    expect(cfg.nsis.include).toBe('installer.nsh');
    const nsh = readFileSync(new URL('./installer.nsh', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const macro = /^!macro customUnInstall\n([\s\S]*?)^!macroend$/m.exec(nsh);
    expect(macro, 'a customUnInstall macro').not.toBeNull();
    const body = macro![1]!.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith(';') && !l.startsWith('#'));
    // per-user install (perMachine false): $LOCALAPPDATA is the player's own, the folder packs.cjs packsDir() names.
    // The uninstaller also runs during an installer update; packs are stale then, and nothing else may be removed.
    expect(body).toEqual(['RMDir /r "$LOCALAPPDATA\\ASCENT\\packs"']);
    // the only macro: no other install / uninstall hook
    expect(nsh.match(/^!macro /gm)).toHaveLength(1);
  });
  it('ships the game build as resources/dist and the bundled shell from build/', () => {
    expect(cfg.extraResources).toEqual([{ from: '../web/dist', to: 'dist' }]);
    expect(cfg.directories.app).toBe('build');
    expect(cfg.asar).toBe(true);
  });
});
