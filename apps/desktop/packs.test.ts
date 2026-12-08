import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const req = createRequire(import.meta.url);
const packs = req('./packs.cjs') as {
  MAX_STARTS: number;
  packsDir: (env: Record<string, string | undefined>) => string | null;
  validPackJson: (x: unknown) => boolean;
  readCurrent: (fs: unknown, dir: string) => string | null;
  writeCurrent: (fs: unknown, dir: string, version: string) => void;
  clearCurrent: (fs: unknown, dir: string) => void;
  usablePack: (o: Record<string, unknown>) => { version: string; root: string } | null;
  countStart: (fs: unknown, dir: string, version: string) => number | null;
  clearStarts: (fs: unknown, dir: string) => void;
  retirePack: (o: Record<string, unknown>) => void;
  cleanPacks: (o: Record<string, unknown>) => Promise<string[]>;
};
const { isNewer } = req('./semver.cjs') as { isNewer: (a: string, b: string) => boolean };
const { packsDir, validPackJson, readCurrent, writeCurrent, clearCurrent, usablePack, countStart, clearStarts, retirePack, cleanPacks } = packs;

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

describe('cleanPacks', () => {
  it('keeps only the kept version and the two json files', async () => {
    for (const n of ['1.4.0', '1.5.0', '1.6.0.partial']) fs.mkdirSync(path.join(d, n));
    fs.writeFileSync(path.join(d, '1.4.0', 'x'), 'x');
    fs.writeFileSync(path.join(d, 'download.tmp'), 'x');
    writeCurrent(fs, d, '1.5.0');
    countStart(fs, d, '1.5.0');
    await expect(cleanPacks({ fs, dir: d, keep: '1.5.0' })).resolves.toEqual([]);
    expect(fs.readdirSync(d).sort()).toEqual(['1.5.0', 'boot.json', 'current.json']);
  });
  it('keep may name several entries', async () => {
    for (const n of ['1.4.0', '1.5.0', '1.6.0', '1.6.0.partial']) fs.mkdirSync(path.join(d, n));
    fs.writeFileSync(path.join(d, 'download.tmp'), 'x');
    await expect(cleanPacks({ fs, dir: d, keep: ['1.5.0', '1.6.0', 'download.tmp', '1.6.0.partial'] })).resolves.toEqual([]);
    expect(fs.readdirSync(d).sort()).toEqual(['1.5.0', '1.6.0', '1.6.0.partial', 'download.tmp']);
  });
  it('retries a failing removal off the main thread, reports what it could not remove, and never rejects', async () => {
    fs.mkdirSync(path.join(d, 'a'));
    fs.mkdirSync(path.join(d, 'b'));
    let aTries = 0;
    const flaky = {
      ...fs,
      readdirSync: fs.readdirSync,
      rmSync() { throw new Error('the removal must be async (fs.promises.rm), never rmSync on the main thread'); },
      promises: {
        ...fs.promises,
        async rm(p: string, o: unknown) {
          if (path.basename(p) === 'a') { aTries++; if (aTries < 3) throw new Error('EBUSY'); }
          if (path.basename(p) === 'b') throw new Error('EPERM');
          return fs.promises.rm(p, o as fs.RmOptions);
        },
      },
    };
    const waits: number[] = [];
    await expect(cleanPacks({ fs: flaky, dir: d, keep: null, sleep: async (ms: number) => { waits.push(ms); } })).resolves.toEqual(['b']);
    expect(aTries).toBe(3);
    // A pause before every retry (2 for a, 4 for b), never after the last try: back-to-back retries cannot outlast a file hold.
    expect(waits).toHaveLength(6);
    expect(waits.every((ms) => ms > 0)).toBe(true);
    await expect(cleanPacks({ fs, dir: path.join(d, 'missing'), keep: null })).resolves.toEqual([]);
    expect(fs.existsSync(path.join(d, 'a'))).toBe(false);
  });
});
