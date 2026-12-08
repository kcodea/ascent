import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Pack = {
  version: string; runtime: number; file: string; size: number; sha512: string;
  files: { path: string; size: number; sha256: string }[];
};
type Result = { ok: true } | { ok: false; why: string };
const { installPack, fetchToFile, freeBytesOf } = createRequire(import.meta.url)('./packInstall.cjs') as {
  installPack: (o: Record<string, unknown>) => Promise<Result>;
  fetchToFile: (url: string, file: string, onBytes: (n: number) => void, signal?: AbortSignal) => Promise<void>;
  freeBytesOf: (dir: string) => Promise<number>;
};

type Entry = { name: string; bytes: Buffer };

/** A valid STORED (uncompressed) zip: local headers, central directory, end record. Names are written as given. */
function makeZip(entries: Entry[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const { name, bytes } of entries) {
    const nameBuf = Buffer.from(name, 'utf8');
    const crc = zlib.crc32(bytes);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed
    local.writeUInt16LE(0x0800, 6); // utf-8 names
    local.writeUInt16LE(0, 8); // stored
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
  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, centralBuf, end]);
}

const sha256 = (b: Buffer) => crypto.createHash('sha256').update(b).digest('hex');
const sha512 = (b: Buffer) => crypto.createHash('sha512').update(b).digest('base64');

const GOOD: Entry[] = [
  { name: 'dist/', bytes: Buffer.alloc(0) },
  { name: 'dist/index.html', bytes: Buffer.from('<html>ascent</html>') },
  { name: 'dist/assets/app.js', bytes: Buffer.from('console.log(1)') },
  { name: 'shell/main.cjs', bytes: Buffer.from('// shell') },
];

/** pack.json for `zip`; `files` defaults to every non-directory entry of GOOD. */
function packFor(zip: Buffer, files: Entry[] = GOOD.filter((e) => !e.name.endsWith('/')), version = '1.2.3'): Pack {
  return {
    version, runtime: 1, file: 'ASCENT-pack.zip', size: zip.length, sha512: sha512(zip),
    files: files.map((e) => ({ path: e.name, size: e.bytes.length, sha256: sha256(e.bytes) })),
  };
}

let root: string;
let dir: string;
beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'packinstall-'));
  dir = path.join(root, 'packs');
});
afterEach(() => fs.rmSync(root, { recursive: true, force: true }));

/** Run installPack with a fetchTo that copies `zip` (a Buffer) to the download file. */
function run(zip: Buffer, pack: Pack, extra: Record<string, unknown> = {}) {
  const progress: number[] = [];
  const fetchTo = vi.fn(async (_url: string, file: string, onBytes: (n: number) => void) => {
    fs.writeFileSync(file, zip);
    onBytes(zip.length);
  });
  const result = installPack({
    fs, dir, pack, zipUrl: 'https://example.test/ASCENT-pack.zip', fetchTo,
    freeBytes: async () => 10 * zip.length, onProgress: (p: number) => progress.push(p), ...extra,
  });
  return { result, progress, fetchTo };
}

const leftovers = () => fs.readdirSync(dir).filter((n) => n.endsWith('.partial') || n === 'download.tmp');

describe('installPack', () => {
  it('installs a good pack: folder renamed, pack-ok.json written, temp files gone, progress ends at 100', async () => {
    const zip = makeZip(GOOD);
    const pack = packFor(zip);
    const { result, progress } = run(zip, pack);
    expect(await result).toEqual({ ok: true });
    const v = path.join(dir, '1.2.3');
    expect(fs.readFileSync(path.join(v, 'dist', 'index.html'), 'utf8')).toBe('<html>ascent</html>');
    expect(fs.readFileSync(path.join(v, 'dist', 'assets', 'app.js'), 'utf8')).toBe('console.log(1)');
    expect(fs.readFileSync(path.join(v, 'shell', 'main.cjs'), 'utf8')).toBe('// shell');
    expect(JSON.parse(fs.readFileSync(path.join(v, 'pack.json'), 'utf8'))).toEqual(pack);
    expect(fs.existsSync(path.join(v, 'pack-ok.json'))).toBe(true);
    expect(leftovers()).toEqual([]);
    expect(progress[progress.length - 1]).toBe(100);
    expect(progress.every((p, i) => Number.isInteger(p) && (i === 0 || p >= progress[i - 1]!))).toBe(true);
  });

  it('an already installed version resolves ok without downloading', async () => {
    const zip = makeZip(GOOD);
    fs.mkdirSync(path.join(dir, '1.2.3'), { recursive: true });
    fs.writeFileSync(path.join(dir, '1.2.3', 'pack-ok.json'), '{}');
    const { result, fetchTo } = run(zip, packFor(zip));
    expect(await result).toEqual({ ok: true });
    expect(fetchTo).not.toHaveBeenCalled();
  });

  it('refuses when free space is under 2.5x the zip size and downloads nothing', async () => {
    const zip = makeZip(GOOD);
    const pack = packFor(zip);
    const { result, fetchTo } = run(zip, pack, { freeBytes: async () => Math.ceil(pack.size * 2.5) - 1 });
    expect(await result).toEqual({ ok: false, why: 'disk' });
    expect(fetchTo).not.toHaveBeenCalled();
    expect(leftovers()).toEqual([]);
  });

  it('accepts exactly 2.5x the zip size', async () => {
    const zip = makeZip(GOOD);
    const pack = packFor(zip);
    const { result } = run(zip, pack, { freeBytes: async () => Math.ceil(pack.size * 2.5) });
    expect(await result).toEqual({ ok: true });
  });

  it('an invalid pack object is a manifest failure', async () => {
    const zip = makeZip(GOOD);
    const { result, fetchTo } = run(zip, { ...packFor(zip), file: 'other.zip' });
    expect(await result).toEqual({ ok: false, why: 'manifest' });
    expect(fetchTo).not.toHaveBeenCalled();
  });

  it('a failed download (fetchTo throws, or the byte count is wrong) is a download failure and leaves nothing', async () => {
    const zip = makeZip(GOOD);
    const pack = packFor(zip);
    const thrown = await run(zip, pack, { fetchTo: async (_u: string, file: string) => { fs.writeFileSync(file, 'x'); throw new Error('HTTP 404'); } }).result;
    expect(thrown).toEqual({ ok: false, why: 'download' });
    expect(leftovers()).toEqual([]);
    const short = await run(zip, pack, { fetchTo: async (_u: string, file: string) => fs.writeFileSync(file, zip.subarray(0, 10)) }).result;
    expect(short).toEqual({ ok: false, why: 'download' });
    expect(leftovers()).toEqual([]);
  });

  it('a zip whose hash differs is rejected and leaves nothing behind', async () => {
    const zip = makeZip(GOOD);
    const { result } = run(zip, { ...packFor(zip), sha512: sha512(Buffer.from('something else')) });
    expect(await result).toEqual({ ok: false, why: 'hash' });
    expect(leftovers()).toEqual([]);
    expect(fs.existsSync(path.join(dir, '1.2.3'))).toBe(false);
  });

  it('an entry that escapes the folder is rejected and writes nothing outside it', async () => {
    const evil = [...GOOD, { name: '../evil.txt', bytes: Buffer.from('pwned') }];
    const zip = makeZip(evil);
    // the manifest even lists it by the bad name's sibling, so only the zip-side guard can stop it
    const { result } = run(zip, packFor(zip, GOOD.filter((e) => !e.name.endsWith('/'))));
    expect(await result).toEqual({ ok: false, why: 'entry' });
    expect(fs.existsSync(path.join(dir, 'evil.txt'))).toBe(false);
    expect(fs.existsSync(path.join(root, 'evil.txt'))).toBe(false);
    expect(fs.existsSync(path.join(dir, '1.2.3.partial', '..', 'evil.txt'))).toBe(false);
    expect(leftovers()).toEqual([]);
  });

  it('an absolute-path entry is rejected', async () => {
    const abs = path.join(root, 'abs-evil.txt').replace(/\\/g, '/');
    const zip = makeZip([...GOOD, { name: abs, bytes: Buffer.from('pwned') }]);
    const { result } = run(zip, packFor(zip, GOOD.filter((e) => !e.name.endsWith('/'))));
    expect(await result).toEqual({ ok: false, why: 'entry' });
    expect(fs.existsSync(path.join(root, 'abs-evil.txt'))).toBe(false);
  });

  it('an entry the manifest does not list is rejected', async () => {
    const zip = makeZip([...GOOD, { name: 'dist/extra.js', bytes: Buffer.from('extra') }]);
    const { result } = run(zip, packFor(zip, GOOD.filter((e) => !e.name.endsWith('/'))));
    expect(await result).toEqual({ ok: false, why: 'entry' });
    expect(leftovers()).toEqual([]);
    expect(fs.existsSync(path.join(dir, '1.2.3'))).toBe(false);
  });

  it('a file whose bytes differ from the manifest is rejected', async () => {
    const zip = makeZip(GOOD);
    const pack = packFor(zip);
    pack.files[0] = { ...pack.files[0]!, sha256: sha256(Buffer.from('different')) };
    const { result } = run(zip, pack);
    expect(await result).toEqual({ ok: false, why: 'verify' });
    expect(leftovers()).toEqual([]);
    expect(fs.existsSync(path.join(dir, '1.2.3'))).toBe(false);
  });

  it('a file the manifest lists but the zip lacks is rejected', async () => {
    const zip = makeZip(GOOD);
    const pack = packFor(zip);
    pack.files.push({ path: 'dist/missing.js', size: 3, sha256: sha256(Buffer.from('abc')) });
    expect(await run(zip, pack).result).toEqual({ ok: false, why: 'verify' });
  });

  it('a stale .partial and download.tmp from an interrupted run are replaced', async () => {
    const zip = makeZip(GOOD);
    fs.mkdirSync(path.join(dir, '1.2.3.partial', 'dist'), { recursive: true });
    fs.writeFileSync(path.join(dir, '1.2.3.partial', 'dist', 'stale.js'), 'stale');
    fs.writeFileSync(path.join(dir, 'download.tmp'), 'half a zip');
    const { result } = run(zip, packFor(zip));
    expect(await result).toEqual({ ok: true });
    expect(fs.existsSync(path.join(dir, '1.2.3', 'dist', 'stale.js'))).toBe(false);
    expect(fs.existsSync(path.join(dir, '1.2.3', 'dist', 'index.html'))).toBe(true);
    expect(leftovers()).toEqual([]);
  });

  it('retries the rename for about 30 s (10 tries, backoff capped at 5 s), then gives up as rename', async () => {
    const zip = makeZip(GOOD);
    const sleeps: number[] = [];
    const sleep = async (ms: number) => { sleeps.push(ms); };
    let tries = 0;
    const failing = { ...fs, promises: { ...fs.promises, rename: async () => { tries++; throw new Error('EPERM'); } } };
    const { result } = run(zip, packFor(zip), { fs: failing, sleep });
    expect(await result).toEqual({ ok: false, why: 'rename' });
    expect(tries).toBe(10);
    expect(sleeps).toHaveLength(9); // a pause before each retry, none after the last try
    expect(sleeps.every((ms, i) => i === 0 || ms >= sleeps[i - 1]!)).toBe(true); // never shrinking
    expect(Math.max(...sleeps)).toBeLessThanOrEqual(5000);
    const total = sleeps.reduce((a, b) => a + b, 0);
    expect(total).toBeGreaterThanOrEqual(25_000);
    expect(total).toBeLessThanOrEqual(35_000);
    expect(leftovers()).toEqual([]);
  });

  it('succeeds when the rename works on a later try', async () => {
    const zip = makeZip(GOOD);
    let calls = 0;
    const flaky = {
      ...fs,
      promises: { ...fs.promises, rename: async (a: string, b: string) => { if (++calls < 3) throw new Error('EBUSY'); return fs.promises.rename(a, b); } },
    };
    const { result } = run(zip, packFor(zip), { fs: flaky, sleep: async () => {} });
    expect(await result).toEqual({ ok: true });
    expect(calls).toBe(3);
  });

  it('an entry whose size differs from the manifest is rejected before it is extracted', async () => {
    const zip = makeZip(GOOD);
    const pack = packFor(zip);
    pack.files[0] = { ...pack.files[0]!, size: pack.files[0]!.size + 1 };
    expect(await run(zip, pack).result).toEqual({ ok: false, why: 'entry' });
    expect(leftovers()).toEqual([]);
  });

  it('an unexpected disk error is io with its code, not download or entry', async () => {
    const zip = makeZip(GOOD);
    const eacces = () => Object.assign(new Error('denied'), { code: 'EACCES' });
    // while unzipping
    const mkdirFails = { ...fs, promises: { ...fs.promises, mkdir: async (p: string, o: unknown) => {
      if (String(p).includes('.partial')) throw eacces();
      return fs.promises.mkdir(p, o as fs.MakeDirectoryOptions);
    } } };
    expect(await run(zip, packFor(zip), { fs: mkdirFails }).result).toEqual({ ok: false, why: 'io', detail: 'EACCES' });
    expect(leftovers()).toEqual([]);
    // while finishing
    const writeFails = { ...fs, promises: { ...fs.promises, writeFile: async () => { throw Object.assign(new Error('full'), { code: 'ENOSPC' }); } } };
    expect(await run(zip, packFor(zip), { fs: writeFails }).result).toEqual({ ok: false, why: 'io', detail: 'ENOSPC' });
    // a thrown error with no code reports its message
    const statfs = await run(zip, packFor(zip), { freeBytes: async () => { throw new Error('statfs broke'); } }).result;
    expect(statfs).toEqual({ ok: false, why: 'io', detail: 'statfs broke' });
  });

  it('an aborted install resolves aborted and leaves nothing behind', async () => {
    const zip = makeZip(GOOD);
    const ctl = new AbortController();
    const { result } = run(zip, packFor(zip), {
      signal: ctl.signal,
      fetchTo: async (_u: string, file: string) => { fs.writeFileSync(file, zip); ctl.abort(); throw new Error('aborted'); },
    });
    expect(await result).toEqual({ ok: false, why: 'aborted' });
    expect(leftovers()).toEqual([]);
  });
});

describe('real fetch and free-space helpers', () => {
  it('fetchToFile follows a redirect, streams the body to the file and reports bytes', async () => {
    const body = crypto.randomBytes(200_000);
    const server = http.createServer((req, res) => {
      if (req.url === '/go') { res.writeHead(302, { location: '/zip' }); res.end(); return; }
      if (req.url === '/zip') { res.writeHead(200, { 'content-length': body.length }); res.end(body); return; }
      res.writeHead(404); res.end('nope');
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    try {
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
      fs.mkdirSync(dir, { recursive: true });
      const file = path.join(dir, 'download.tmp');
      let bytes = 0;
      await fetchToFile(`${base}/go`, file, (n) => { bytes = n; });
      expect(fs.readFileSync(file).equals(body)).toBe(true);
      expect(bytes).toBe(body.length);
      await expect(fetchToFile(`${base}/missing`, file, () => {})).rejects.toThrow();
    } finally {
      server.close();
    }
  });

  it('freeBytesOf creates the folder and reports a positive number', async () => {
    const free = await freeBytesOf(path.join(dir, 'nested'));
    expect(free).toBeGreaterThan(0);
    expect(fs.existsSync(path.join(dir, 'nested'))).toBe(true);
  });
});
