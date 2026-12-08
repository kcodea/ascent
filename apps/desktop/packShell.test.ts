import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const req = createRequire(import.meta.url);
const { writeCurrent, confirmPack, cleanPacks } = req('./packShell.cjs') as {
  writeCurrent: (fs: unknown, dir: string, version: string) => void;
  confirmPack: (fs: unknown, root: string) => void;
  cleanPacks: (o: Record<string, unknown>) => Promise<string[]>;
};
const { countStart, readCurrent } = req('./packs.cjs') as {
  countStart: (fs: unknown, dir: string, version: string) => number | null;
  readCurrent: (fs: unknown, dir: string) => string | null;
};

let d: string;
beforeEach(() => { d = fs.mkdtempSync(path.join(os.tmpdir(), 'packshell-')); });
afterEach(() => fs.rmSync(d, { recursive: true, force: true }));

describe('writeCurrent', () => {
  it('writes the pointer readCurrent reads', () => {
    writeCurrent(fs, d, '1.5.0');
    expect(readCurrent(fs, d)).toBe('1.5.0');
  });
});

describe('confirmPack', () => {
  it('writes pack-ran.json once and never throws', () => {
    const root = path.join(d, '1.5.0');
    fs.mkdirSync(root);
    confirmPack(fs, root);
    expect(fs.readFileSync(path.join(root, 'pack-ran.json'), 'utf8')).toBe('{}');
    let writes = 0;
    confirmPack({ ...fs, writeFileSync: () => { writes++; } }, root); // already there: not rewritten
    expect(writes).toBe(0);
    expect(() => confirmPack(fs, path.join(d, 'missing', 'folder'))).not.toThrow();
    expect(() => confirmPack({ existsSync: () => { throw new Error('x'); } }, root)).not.toThrow();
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
  it('removes a pack folder\x27s pack-ok.json BEFORE the rest, so a half-deleted pack is never trusted', async () => {
    fs.mkdirSync(path.join(d, '1.4.0', 'dist'), { recursive: true });
    fs.writeFileSync(path.join(d, '1.4.0', 'pack-ok.json'), '{}');
    fs.writeFileSync(path.join(d, '1.4.0', 'dist', 'a.js'), 'x');
    const order: string[] = [];
    const recording = {
      ...fs,
      promises: { ...fs.promises, async rm(p: string, o: unknown) { order.push(path.relative(d, p)); return fs.promises.rm(p, o as fs.RmOptions); } },
    };
    await expect(cleanPacks({ fs: recording, dir: d, keep: null })).resolves.toEqual([]);
    expect(order).toEqual([path.join('1.4.0', 'pack-ok.json'), '1.4.0']);
    expect(fs.readdirSync(d)).toEqual([]);
  });
  it('a pack-ok.json that cannot be removed keeps the whole folder (retried, then reported), never half of it', async () => {
    fs.mkdirSync(path.join(d, '1.4.0', 'dist'), { recursive: true });
    fs.writeFileSync(path.join(d, '1.4.0', 'pack-ok.json'), '{}');
    fs.writeFileSync(path.join(d, '1.4.0', 'dist', 'a.js'), 'x');
    const held = {
      ...fs,
      promises: {
        ...fs.promises,
        async rm(p: string, o: unknown) {
          if (path.basename(p) === 'pack-ok.json') throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' });
          return fs.promises.rm(p, o as fs.RmOptions);
        },
      },
    };
    await expect(cleanPacks({ fs: held, dir: d, keep: null, sleep: async () => {} })).resolves.toEqual(['1.4.0']);
    expect(fs.existsSync(path.join(d, '1.4.0', 'dist', 'a.js'))).toBe(true);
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
