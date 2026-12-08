import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const req = createRequire(import.meta.url);
const { chooseBoot } = req('./bootChoice.cjs') as { chooseBoot: (o: Record<string, unknown>) => Record<string, unknown> };
const { RUNTIME } = req('./runtime.cjs') as { RUNTIME: number };

let tmp: string;
let packs: string;
let userData: string;
let resources: string;
const good = (version: string) => ({
  version, runtime: RUNTIME, file: 'ASCENT-pack.zip', size: 1, sha512: 'x=', files: [{ path: 'dist/index.html', size: 1, sha256: 'ab' }],
});
const layPack = (version: string) => {
  const root = path.join(packs, version);
  fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
  fs.mkdirSync(path.join(root, 'shell'), { recursive: true });
  fs.writeFileSync(path.join(root, 'pack.json'), JSON.stringify(good(version)));
  fs.writeFileSync(path.join(root, 'pack-ok.json'), '{}');
  fs.writeFileSync(path.join(packs, 'current.json'), JSON.stringify({ version }));
  return root;
};
const choose = (over: Record<string, unknown> = {}) => chooseBoot({
  fs,
  env: { ASCENT_PACKS_DIR: packs },
  app: { isPackaged: true, getVersion: () => '1.4.0' },
  resourcesPath: resources,
  builtInShellDir: path.join(tmp, 'app'),
  userData,
  hasLock: true,
  ...over,
});

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'boot-'));
  packs = path.join(tmp, 'packs');
  userData = path.join(tmp, 'ud');
  resources = path.join(tmp, 'res');
  for (const d of [packs, userData, resources]) fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(resources, 'app-update.yml'), 'provider: generic\n');
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('chooseBoot', () => {
  it('runs the built-in files when updates are not allowed, even with a usable pack on disk', () => {
    layPack('1.5.0');
    const cases: Array<Record<string, unknown>> = [
      { app: { isPackaged: false, getVersion: () => '1.4.0' } },
      { env: { ASCENT_PACKS_DIR: packs, ASCENT_NO_UPDATE: '1' } },
      { env: { ASCENT_PACKS_DIR: packs, ASCENT_SMOKE: '1' } },
      { resourcesPath: path.join(tmp, 'no-yml') },
      { env: {} },
    ];
    for (const over of cases) {
      const c = choose(over);
      expect(c.builtIn).toBe(true);
      expect(c.version).toBe('1.4.0');
      expect(c.shellDir).toBe(path.join(tmp, 'app'));
      expect(c.runtime).toBe(RUNTIME);
    }
    expect(fs.existsSync(path.join(packs, 'boot.json'))).toBe(false);
  });

  it('the built-in files are the installed resources/dist when packaged', () => {
    expect(choose().distDir).toBe(path.join(resources, 'dist'));
    expect(choose({ app: { isPackaged: true, getVersion: () => '9.0.0' } }).version).toBe('9.0.0');
  });

  it('runs a usable pack and counts the start', () => {
    const root = layPack('1.5.0');
    const c = choose();
    expect(c).toMatchObject({ version: '1.5.0', builtIn: false, distDir: path.join(root, 'dist'), shellDir: path.join(root, 'shell'), packsDir: packs, runtime: RUNTIME });
    expect(JSON.parse(fs.readFileSync(path.join(packs, 'boot.json'), 'utf8'))).toEqual({ version: '1.5.0', starts: 1 });
  });

  it('a pack that is not newer than the built-in files is not run', () => {
    layPack('1.4.0');
    expect(choose().builtIn).toBe(true);
  });

  it('a process without the single-instance lock never counts a start', () => {
    layPack('1.5.0');
    expect(choose({ hasLock: false }).builtIn).toBe(false);
    expect(choose({ hasLock: false }).version).toBe('1.5.0');
    expect(fs.existsSync(path.join(packs, 'boot.json'))).toBe(false);
  });

  it('a pack gets 2 starts that never cleared the count; the third retires it to the built-in files', () => {
    layPack('1.5.0');
    expect(choose().builtIn).toBe(false);
    expect(choose().builtIn).toBe(false);
    const c = choose();
    expect(c.builtIn).toBe(true);
    expect(c.version).toBe('1.4.0');
    expect(fs.existsSync(path.join(packs, 'current.json'))).toBe(false);
    expect(fs.existsSync(path.join(packs, 'boot.json'))).toBe(false);
    expect(JSON.parse(fs.readFileSync(path.join(userData, 'skipped-update.json'), 'utf8'))).toEqual({ version: '1.5.0' });
  });

  it('uses the built-in files, leaving the pack in place, when the start cannot be counted', () => {
    layPack('1.5.0');
    fs.mkdirSync(path.join(packs, 'boot.json')); // a directory where the file belongs: the write fails
    const c = choose();
    expect(c.builtIn).toBe(true);
    expect(fs.existsSync(path.join(packs, 'current.json'))).toBe(true);
    expect(fs.existsSync(path.join(userData, 'skipped-update.json'))).toBe(false);
  });
});
