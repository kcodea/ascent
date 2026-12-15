import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const req = createRequire(import.meta.url);
const packs = req('./packs.cjs') as {
  MAX_STARTS: number;
  packsDir: (env: Record<string, string | undefined>, o?: { fs?: unknown; installDir?: string | null }) => string | null;
  validPackJson: (x: unknown) => boolean;
  readCurrent: (fs: unknown, dir: string) => string | null;
  clearCurrent: (fs: unknown, dir: string) => void;
  completePack: (o: Record<string, unknown>) => boolean;
  usablePack: (o: Record<string, unknown>) => { version: string; root: string } | null;
  countStart: (fs: unknown, dir: string, version: string) => number | null;
  clearStarts: (fs: unknown, dir: string) => void;
  packConfirmed: (fs: unknown, root: string) => boolean;
  retirePack: (o: Record<string, unknown>) => void;
  retireConfirmedPack: (o: Record<string, unknown>) => void;
};
const { writeCurrent } = req('./packShell.cjs') as { writeCurrent: (fs: unknown, dir: string, version: string) => void };
const { isNewer } = req('./semver.cjs') as { isNewer: (a: string, b: string) => boolean };
const { packsDir, validPackJson, readCurrent, clearCurrent, completePack, usablePack, countStart, clearStarts, packConfirmed, retirePack, retireConfirmedPack } = packs;

const good = {
  version: '1.5.0',
  runtime: 1,
  file: 'ASCENT-pack.zip',
  size: 10,
  sha512: 'abc=',
  files: [{ path: 'dist/index.html', size: 1, sha256: 'ab' }],
};

let d: string;
let userData: string;
beforeEach(() => {
  d = fs.mkdtempSync(path.join(os.tmpdir(), 'packs-'));
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'ud-'));
});
afterEach(() => {
  fs.rmSync(d, { recursive: true, force: true });
  fs.rmSync(userData, { recursive: true, force: true });
});

/** Lay out a complete, usable pack for `version`. */
function lay(version: string, over: Record<string, unknown> = {}) {
  fs.mkdirSync(path.join(d, version), { recursive: true });
  fs.writeFileSync(path.join(d, version, 'pack.json'), JSON.stringify({ ...good, version, ...over }));
  fs.writeFileSync(path.join(d, version, 'pack-ok.json'), '{}');
  writeCurrent(fs, d, version);
}
const usable = (builtInVersion = '1.4.0', runtime = 1) => usablePack({ fs, dir: d, builtInVersion, runtime, isNewer });

describe('packsDir', () => {
  it('prefers ASCENT_PACKS_DIR, then LOCALAPPDATA\\ASCENT\\packs, else null', () => {
    expect(packsDir({ ASCENT_PACKS_DIR: 'X:\\p' })).toBe('X:\\p');
    expect(packsDir({ LOCALAPPDATA: 'C:\\L' })).toBe(path.join('C:\\L', 'ASCENT', 'packs'));
    expect(packsDir({})).toBeNull();
  });

  describe('with an install folder (R-DESKTOP-PACKS-DIR-01)', () => {
    let root: string;
    let env: Record<string, string>;
    let fallback: string;
    beforeEach(() => {
      root = fs.mkdtempSync(path.join(os.tmpdir(), 'packsdir-'));
      env = { LOCALAPPDATA: path.join(root, 'Local') };
      fallback = path.join(root, 'Local', 'ASCENT', 'packs');
    });
    afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

    it('a folder the player chose holds its own packs', () => {
      const installDir = path.join(root, 'My Games', 'ASCENT');
      fs.mkdirSync(installDir, { recursive: true });
      expect(packsDir(env, { fs, installDir })).toBe(path.join(installDir, 'packs'));
      expect(fs.readdirSync(path.join(installDir, 'packs'))).toEqual([]); // the write check leaves nothing behind
    });
    it('the default install location keeps the old folder, and nothing is written beside the app', () => {
      const installDir = path.join(root, 'Local', 'Programs', 'ASCENT');
      fs.mkdirSync(installDir, { recursive: true });
      expect(packsDir(env, { fs, installDir })).toBe(fallback);
      expect(fs.readdirSync(installDir)).toEqual([]);
    });
    it('a sibling whose name only starts like LOCALAPPDATA is not the default location', () => {
      const installDir = path.join(root, 'Local Games');
      fs.mkdirSync(installDir, { recursive: true });
      expect(packsDir(env, { fs, installDir })).toBe(path.join(installDir, 'packs'));
    });
    it('a folder that cannot be written falls back to the old folder', () => {
      const deny = () => { throw Object.assign(new Error('no'), { code: 'EPERM' }); };
      const installDir = path.join(root, 'Locked');
      fs.mkdirSync(installDir);
      expect(packsDir(env, { fs: { ...fs, mkdirSync: deny }, installDir })).toBe(fallback);
      expect(packsDir(env, { fs: { ...fs, writeFileSync: deny }, installDir })).toBe(fallback);
    });
    it('a folder already holding the current pack is used without a write check', () => {
      const installDir = path.join(root, 'G');
      fs.mkdirSync(path.join(installDir, 'packs'), { recursive: true });
      fs.writeFileSync(path.join(installDir, 'packs', 'current.json'), '{"version":"1.5.0"}');
      const deny = () => { throw new Error('a momentary lock'); };
      expect(packsDir(env, { fs: { ...fs, writeFileSync: deny }, installDir })).toBe(path.join(installDir, 'packs'));
    });
    it('ASCENT_PACKS_DIR still wins', () => {
      expect(packsDir({ ...env, ASCENT_PACKS_DIR: 'X:\\p' }, { fs, installDir: path.join(root, 'G') })).toBe('X:\\p');
    });
  });
});

describe('validPackJson', () => {
  it('rejects escaping paths', () => {
    for (const p of ['../x', 'a/../../x', '/abs', 'C:/x', 'a\\b']) {
      expect(validPackJson({ ...good, files: [{ path: p, size: 1, sha256: 'ab' }] })).toBe(false);
    }
    expect(validPackJson(good)).toBe(true);
  });
  it('rejects a wrong shape', () => {
    expect(validPackJson(null)).toBe(false);
    expect(validPackJson({ ...good, version: 'nope' })).toBe(false);
    expect(validPackJson({ ...good, runtime: '1' })).toBe(false);
    expect(validPackJson({ ...good, file: 'other.zip' })).toBe(false);
    expect(validPackJson({ ...good, size: -1 })).toBe(false);
    expect(validPackJson({ ...good, sha512: 5 })).toBe(false);
    expect(validPackJson({ ...good, files: 'x' })).toBe(false);
    expect(validPackJson({ ...good, files: [{ path: 'a', size: 'x', sha256: 'ab' }] })).toBe(false);
  });
});

describe('current.json', () => {
  it('round-trips, and a missing or garbage file reads as null', () => {
    expect(readCurrent(fs, d)).toBeNull();
    writeCurrent(fs, d, '1.5.0');
    expect(readCurrent(fs, d)).toBe('1.5.0');
    fs.writeFileSync(path.join(d, 'current.json'), '{not json');
    expect(readCurrent(fs, d)).toBeNull();
    writeCurrent(fs, d, '1.5.0');
    clearCurrent(fs, d);
    expect(readCurrent(fs, d)).toBeNull();
    clearCurrent(fs, d); // already gone: no throw
  });
  it('a version that is not exactly canonical reads as null (whitespace, a leading v)', () => {
    for (const v of [' 1.5.0', '1.5.0 ', 'v1.5.0', '1.5.0\n']) {
      fs.writeFileSync(path.join(d, 'current.json'), JSON.stringify({ version: v }));
      expect(readCurrent(fs, d), JSON.stringify(v)).toBeNull();
    }
  });
});

describe('usablePack', () => {
  it('needs current.json, pack-ok.json, a valid matching pack.json, matching runtime, and a version newer than built-in', () => {
    expect(usable()).toBeNull(); // nothing yet
    lay('1.5.0');
    expect(usable()).toEqual({ version: '1.5.0', root: path.join(d, '1.5.0') });

    clearCurrent(fs, d);
    expect(usable()).toBeNull();
    writeCurrent(fs, d, '1.5.0');

    fs.rmSync(path.join(d, '1.5.0', 'pack-ok.json'));
    expect(usable()).toBeNull();
    fs.writeFileSync(path.join(d, '1.5.0', 'pack-ok.json'), '{}');

    expect(usable('1.4.0', 2)).toBeNull(); // wrong runtime

    lay('1.5.0', { version: '1.5.1' }); // pack.json names another version
    expect(usable()).toBeNull();
    lay('1.5.0', { files: [{ path: '../x', size: 1, sha256: 'ab' }] }); // invalid pack.json
    expect(usable()).toBeNull();
    fs.writeFileSync(path.join(d, '1.5.0', 'pack.json'), 'garbage');
    expect(usable()).toBeNull();
  });
  it('a pack equal to or older than the built-in version is not usable', () => {
    lay('1.5.0');
    expect(usable('1.5.0')).toBeNull();
    expect(usable('1.6.0')).toBeNull();
    expect(usable('1.4.9')).not.toBeNull();
  });
});

describe('boot counter', () => {
  it('countStart counts per version and resets for another version', () => {
    expect([countStart(fs, d, '1.5.0'), countStart(fs, d, '1.5.0'), countStart(fs, d, '1.6.0')]).toEqual([1, 2, 1]);
    clearStarts(fs, d);
    expect(countStart(fs, d, '1.6.0')).toBe(1);
    expect(packs.MAX_STARTS).toBe(2);
  });
  it('countStart returns null when boot.json cannot be written (the crash-loop guard is never silently off)', () => {
    expect(countStart(fs, path.join(d, 'no', 'such', 'dir'), '1.5.0')).toBeNull();
  });
  it('a garbage boot.json restarts the count', () => {
    fs.writeFileSync(path.join(d, 'boot.json'), '???');
    expect(countStart(fs, d, '1.5.0')).toBe(1);
  });
});

describe('retirePack', () => {
  it('clears current and boot and writes the skip file', () => {
    lay('1.5.0');
    countStart(fs, d, '1.5.0');
    retirePack({ fs, dir: d, version: '1.5.0', userData });
    expect(fs.existsSync(path.join(d, 'current.json'))).toBe(false);
    expect(fs.existsSync(path.join(d, 'boot.json'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(userData, 'skipped-update.json'), 'utf8'))).toEqual({ version: '1.5.0' });
  });
});

describe('retireConfirmedPack (a pack that loaded the game before: retired without a skip)', () => {
  it('stops trusting the folder (pack-ok.json, pack-ran.json), clears current and boot, and writes no skip', () => {
    lay('1.5.0');
    fs.writeFileSync(path.join(d, '1.5.0', 'pack-ran.json'), '{}');
    countStart(fs, d, '1.5.0');
    expect(packConfirmed(fs, path.join(d, '1.5.0'))).toBe(true);
    retireConfirmedPack({ fs, dir: d, version: '1.5.0' });
    expect(fs.existsSync(path.join(d, 'current.json'))).toBe(false);
    expect(fs.existsSync(path.join(d, 'boot.json'))).toBe(false);
    expect(fs.existsSync(path.join(d, '1.5.0', 'pack-ok.json'))).toBe(false);
    expect(packConfirmed(fs, path.join(d, '1.5.0'))).toBe(false);
    expect(fs.existsSync(path.join(userData, 'skipped-update.json'))).toBe(false);
    // Even if the pointer came back, the folder is no longer a usable pack.
    writeCurrent(fs, d, '1.5.0');
    expect(usable()).toBeNull();
  });
  it('a folder without pack-ran.json is not confirmed; a missing folder never throws', () => {
    lay('1.5.0');
    expect(packConfirmed(fs, path.join(d, '1.5.0'))).toBe(false);
    expect(packConfirmed(fs, path.join(d, 'nope'))).toBe(false);
    expect(() => retireConfirmedPack({ fs, dir: path.join(d, 'nope'), version: '9.9.9' })).not.toThrow();
  });
});

describe('usablePack and the skip file (F6)', () => {
  const skip = (version: string) => fs.writeFileSync(path.join(userData, 'skipped-update.json'), JSON.stringify({ version }));
  const usableWith = () => usablePack({ fs, dir: d, builtInVersion: '1.4.0', runtime: 1, isNewer, userData });
  it('a pack the skip file names is never usable, even if its pointer survived the retire', () => {
    lay('1.5.0');
    expect(usableWith()).not.toBeNull();
    skip('1.5.0');
    expect(usableWith()).toBeNull();
  });
  it('a skip of a NEWER version (a failed installer update) never takes a good pack away', () => {
    lay('1.5.0');
    skip('1.6.0');
    expect(usableWith()).not.toBeNull();
  });
  it('a newer pack than the skipped one is usable; a missing or garbage skip file skips nothing', () => {
    lay('1.5.0');
    skip('1.4.9');
    expect(usableWith()).not.toBeNull();
    fs.writeFileSync(path.join(userData, 'skipped-update.json'), 'garbage');
    expect(usableWith()).not.toBeNull();
    skip('not-a-version');
    expect(usableWith()).not.toBeNull();
    fs.rmSync(path.join(userData, 'skipped-update.json'));
    expect(usableWith()).not.toBeNull();
    expect(usablePack({ fs, dir: d, builtInVersion: '1.4.0', runtime: 1, isNewer, userData: path.join(userData, 'missing') })).not.toBeNull();
  });
});

describe('completePack (the one "complete pack for version V, runtime R" test: boot and updater share it)', () => {
  const root = () => path.join(d, '1.5.0');
  it('needs pack-ok.json and a valid pack.json naming that version and runtime', () => {
    expect(completePack({ fs, root: root(), version: '1.5.0', runtime: 1 })).toBe(false); // nothing on disk
    lay('1.5.0');
    expect(completePack({ fs, root: root(), version: '1.5.0', runtime: 1 })).toBe(true);
    expect(completePack({ fs, root: root(), version: '1.5.0', runtime: 2 })).toBe(false);
    expect(completePack({ fs, root: root(), version: '1.5.1', runtime: 1 })).toBe(false);
    fs.writeFileSync(path.join(root(), 'pack.json'), 'garbage');
    expect(completePack({ fs, root: root(), version: '1.5.0', runtime: 1 })).toBe(false);
    lay('1.5.0');
    fs.rmSync(path.join(root(), 'pack-ok.json'));
    expect(completePack({ fs, root: root(), version: '1.5.0', runtime: 1 })).toBe(false);
  });
  it('never throws', () => {
    expect(completePack({ fs: { existsSync: () => { throw new Error('x'); } }, root: root(), version: '1.5.0', runtime: 1 })).toBe(false);
  });
});
