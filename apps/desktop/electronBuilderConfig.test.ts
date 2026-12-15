import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const cfg = JSON.parse(readFileSync(new URL('./electron-builder.json', import.meta.url), 'utf8'));

describe('electron-builder.json (the CI installer contract)', () => {
  it('names the app and its install identity', () => {
    expect(cfg.productName).toBe('ASCENT');
    expect(cfg.appId).toBe('com.kcodea.ascent');
  });
  it('builds a per-user NSIS wizard that lets the player choose the install folder, with a stable file name', () => {
    expect(cfg.win.target).toEqual(expect.arrayContaining(['nsis']));
    expect(cfg.nsis.artifactName).toBe('ASCENT-Setup.${ext}');
    expect(cfg.nsis.oneClick).toBe(false);
    expect(cfg.nsis.allowToChangeInstallationDirectory).toBe(true);
    expect(cfg.nsis.perMachine).toBe(false);
  });
  it('updates from the permanent latest-release URL', () => {
    expect(cfg.publish).toEqual({ provider: 'generic', url: 'https://github.com/kcodea/ascent/releases/latest/download' });
  });
  it('includes installer.nsh, whose uninstaller removes the two game packs folders and the app, and nothing else', () => {
    expect(cfg.nsis.include).toBe('installer.nsh');
    const nsh = readFileSync(new URL('./installer.nsh', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const macro = /^!macro customUnInstall\n([\s\S]*?)^!macroend$/m.exec(nsh);
    expect(macro, 'a customUnInstall macro').not.toBeNull();
    const body = macro![1]!.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith(';') && !l.startsWith('#'));
    // per-user install (perMachine false): $LOCALAPPDATA is the player's own, one of the two folders packs.cjs packsDir() names;
    // the other is inside the install folder, and must go BEFORE electron-builder moves that folder's files to temp.
    // The uninstaller also runs during an installer update; packs are stale then, and nothing else may be removed.
    // Then ASCENT.exe itself, retried: Windows can hold it for a moment and electron-builder deletes only once.
    expect(body).toEqual([
      'RMDir /r "$LOCALAPPDATA\\ASCENT\\packs"',
      'RMDir /r "$INSTDIR\\packs"',
      '${IfNot} ${isUpdated}',
      'Push $R9',
      '${For} $R9 1 60',
      'Delete "$INSTDIR\\${APP_EXECUTABLE_FILENAME}"',
      '${IfNot} ${FileExists} "$INSTDIR\\${APP_EXECUTABLE_FILENAME}"',
      '${ExitFor}',
      '${EndIf}',
      'Sleep 500',
      '${Next}',
      'Pop $R9',
      '${EndIf}',
    ]);
    // the wizard stays per-user with no "just me / all users" page, so $LOCALAPPDATA above is always the player's own
    const mode = /^!macro customInstallMode\n([\s\S]*?)^!macroend$/m.exec(nsh);
    expect(mode, 'a customInstallMode macro').not.toBeNull();
    expect(mode![1]!.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith(';'))).toEqual(['StrCpy $isForceCurrentInstall "1"']);
    // the only two macros: no other install / uninstall hook
    expect(nsh.match(/^!macro /gm)).toHaveLength(2);
  });
  it('ships the game build as resources/dist and the bundled shell from build/', () => {
    expect(cfg.extraResources).toEqual([{ from: '../web/dist', to: 'dist' }]);
    expect(cfg.directories.app).toBe('build');
    expect(cfg.asar).toBe(true);
  });
});
