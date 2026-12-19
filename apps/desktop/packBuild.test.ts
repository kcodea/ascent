import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

type Pack = {
  version: string; runtime: number; file: string; size: number; sha512: string;
  files: { path: string; size: number; sha256: string }[];
};
const req = createRequire(import.meta.url);
const { packManifest } = req('./packBuild.cjs') as {
  packManifest: (o: { version: string; runtime: number; root: string; zipFile: string }) => Promise<Pack>;
};
const { validPackJson } = req('./packs.cjs') as { validPackJson: (x: unknown) => boolean };
const { RUNTIME } = req('./runtime.cjs') as { RUNTIME: number };

/** A valid STORED (uncompressed) zip of `entries` (names written as given; a name ending in / is a folder entry). */
function makeZip(entries: { name: string; bytes: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const { name, bytes } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = zlib.crc32(bytes);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(bytes.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(nameBuf.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(bytes.length, 20);
    central.writeUInt32LE(bytes.length, 24);
    central.writeUInt16LE(nameBuf.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, nameBuf, bytes);
    centrals.push(central, nameBuf);
    offset += 30 + nameBuf.length + bytes.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const FILES: Record<string, string> = {
  'dist/index.html': '<!doctype html>',
  'dist/assets/app.js': 'console.log(1)',
  'dist/assets/deep/x.json': '{"x":1}',
  'shell/main.cjs': '// shell main',
  'shell/packWorker.cjs': '// worker',
  'shell/preload.cjs': '// preload',
  'shell/launcher/launcher.html': '<html></html>',
};

let tmp: string;
let stage: string;
let zipFile: string;

/** Stage `files` under stage/ and zip exactly them (plus folder entries) into ASCENT-pack.zip beside it. */
function build(files: Record<string, string>, extraZipEntries: { name: string; bytes: Buffer }[] = []) {
  for (const [rel, text] of Object.entries(files)) {
    const f = path.join(stage, ...rel.split('/'));
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, text);
  }
  const entries = [
    { name: 'dist/', bytes: Buffer.alloc(0) },
    ...Object.entries(files).map(([name, text]) => ({ name, bytes: Buffer.from(text) })),
    ...extraZipEntries,
  ];
  fs.writeFileSync(zipFile, makeZip(entries));
}

const sha = (alg: string, b: Buffer | string, enc: 'hex' | 'base64') => crypto.createHash(alg).update(b).digest(enc);

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ascent-packbuild-'));
  stage = path.join(tmp, 'stage');
  fs.mkdirSync(stage);
  zipFile = path.join(tmp, 'ASCENT-pack.zip');
});
afterEach(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe('packManifest', () => {
  it('lists every file under dist/ and shell/ (posix paths, sorted) with its size and sha256, and the zip size + sha512', async () => {
    build(FILES);
    const m = await packManifest({ version: '0.2.31', runtime: RUNTIME, root: stage, zipFile });
    expect(m.files.map((f) => f.path)).toEqual(Object.keys(FILES).sort());
    for (const f of m.files) {
      expect(f.size).toBe(Buffer.byteLength(FILES[f.path]!));
      expect(f.sha256).toBe(sha('sha256', FILES[f.path]!, 'hex'));
    }
    const zip = fs.readFileSync(zipFile);
    expect(m).toMatchObject({ version: '0.2.31', runtime: RUNTIME, file: 'ASCENT-pack.zip', size: zip.length, sha512: sha('sha512', zip, 'base64') });
    expect(validPackJson(m)).toBe(true);
  });

  it('ignores anything in the stage beside dist/ and shell/', async () => {
    build(FILES);
    fs.writeFileSync(path.join(stage, 'pack.json'), '{}');
    const m = await packManifest({ version: '0.2.31', runtime: RUNTIME, root: stage, zipFile });
    expect(m.files.some((f) => !/^(dist|shell)\//.test(f.path))).toBe(false);
  });

  for (const missing of ['shell/main.cjs', 'shell/packWorker.cjs']) {
    it(`fails loudly without ${missing} (the running shell starts from it)`, async () => {
      const files = { ...FILES };
      delete files[missing];
      build(files);
      await expect(packManifest({ version: '0.2.31', runtime: RUNTIME, root: stage, zipFile })).rejects.toThrow(missing);
    });
  }

  it('fails when the zip holds a file the manifest does not list (pack.json must never be inside it)', async () => {
    build(FILES, [{ name: 'pack.json', bytes: Buffer.from('{}') }]);
    await expect(packManifest({ version: '0.2.31', runtime: RUNTIME, root: stage, zipFile })).rejects.toThrow('pack.json');
  });

  it('fails when the zip lacks a staged file, or holds it at another size', async () => {
    build(FILES);
    fs.writeFileSync(path.join(stage, 'dist', 'late.txt'), 'staged after zipping');
    await expect(packManifest({ version: '0.2.31', runtime: RUNTIME, root: stage, zipFile })).rejects.toThrow('dist/late.txt');
    fs.rmSync(path.join(stage, 'dist', 'late.txt'));
    fs.writeFileSync(path.join(stage, 'dist', 'index.html'), 'a different size');
    await expect(packManifest({ version: '0.2.31', runtime: RUNTIME, root: stage, zipFile })).rejects.toThrow('dist/index.html');
  });

  it('refuses a version that is not a plain semver', async () => {
    build(FILES);
    await expect(packManifest({ version: 'v1', runtime: RUNTIME, root: stage, zipFile })).rejects.toThrow();
  });
});

describe('the packBuild CLI', () => {
  it('writes pack.json beside the zip (not inside the stage) and prints one summary line', () => {
    build(FILES);
    const out = execFileSync(process.execPath, [path.join(__dirname, 'packBuild.cjs'), stage, zipFile, '0.2.31'], { encoding: 'utf8' });
    expect(out.trim().split('\n')).toHaveLength(1);
    const m = JSON.parse(fs.readFileSync(path.join(tmp, 'pack.json'), 'utf8')) as Pack;
    expect(validPackJson(m)).toBe(true);
    expect(m.version).toBe('0.2.31');
    expect(m.runtime).toBe(RUNTIME);
    expect(m.files).toHaveLength(Object.keys(FILES).length);
  });

  it('exits non-zero with a message when the shell is incomplete', () => {
    const files = { ...FILES };
    delete files['shell/packWorker.cjs'];
    build(files);
    let err: { status?: number; stderr?: string } = {};
    try { execFileSync(process.execPath, [path.join(__dirname, 'packBuild.cjs'), stage, zipFile, '0.2.31'], { encoding: 'utf8', stdio: 'pipe' }); } catch (e) { err = e as typeof err; }
    expect(err.status).toBe(1);
    expect(err.stderr).toContain('shell/packWorker.cjs');
    expect(fs.existsSync(path.join(tmp, 'pack.json'))).toBe(false);
  });
});
