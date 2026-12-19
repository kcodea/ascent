/**
 * R-DESKTOP-PAK-01: the web build as ONE file. The pak holds every file byte for byte, a folder packs in place, the
 * reader never trusts a broken pak, and the app:// handler serves from it exactly what it served from the folder.
 */
import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Reader = { has: (r: string) => boolean; size: (r: string) => number | null; read: (r: string) => Promise<Buffer | null>; paths: () => string[]; close: () => Promise<void> };
const require_ = createRequire(import.meta.url);
const gp = require_('./gamePak.cjs') as {
  PAK_NAME: string;
  MAGIC: Buffer;
  KEEP_LOOSE: string[];
  pakOrder: (p: string[]) => string[];
  pakKey: (rel: unknown) => string | null;
  buildPak: (o: { dir: string; outFile: string }) => Promise<{ files: number; bytes: number }>;
  packInPlace: (o: { dir: string }) => Promise<{ files: number; bytes: number; pakBytes: number }>;
  openPak: (o: { file: string; fs?: typeof fs }) => Promise<Reader | null>;
};
const ap = require_('./appProtocol.cjs') as {
  createAppHandler: (deps: Record<string, unknown>) => (req: { url: string }) => Promise<Response>;
};

let tmp = '';
let dist = '';
const FILES: Record<string, Buffer> = {};
beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ascent-pak-'));
  dist = path.join(tmp, 'dist');
  for (const k of Object.keys(FILES)) delete FILES[k];
  FILES['index.html'] = Buffer.from('<!doctype html><title>ASCENT</title>');
  FILES['release.json'] = Buffer.from('{"sha":"abc"}\n');
  FILES['assets/index-abc.js'] = Buffer.from('console.log(1)');
  FILES['assets/card art-1.webp'] = crypto.randomBytes(70_000);
  FILES['assets/empty.txt'] = Buffer.alloc(0);
  FILES['audio/sfx/hit.mp3'] = crypto.randomBytes(300_000); // bigger than one stream chunk
  FILES['frames/minion/silver-beast.webp'] = crypto.randomBytes(1234);
  for (const [p, bytes] of Object.entries(FILES)) {
    const file = path.join(dist, ...p.split('/'));
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, bytes);
  }
});
afterEach(() => { fs.rmSync(tmp, { recursive: true, force: true }); vi.restoreAllMocks(); });

describe('the game pak', () => {
  it('holds every file byte for byte, and names the page and its scripts first', async () => {
    const outFile = path.join(tmp, 'game.pak');
    const made = await gp.buildPak({ dir: dist, outFile });
    expect(made.files).toBe(Object.keys(FILES).length);
    expect(made.bytes).toBe(Object.values(FILES).reduce((n, b) => n + b.length, 0));
    const pak = (await gp.openPak({ file: outFile }))!;
    expect(pak.paths().slice(0, 2)).toEqual(['index.html', 'assets/index-abc.js']);
    expect([...pak.paths()].sort()).toEqual(Object.keys(FILES).sort());
    for (const [p, bytes] of Object.entries(FILES)) {
      expect(pak.has(p)).toBe(true);
      expect(pak.size(p)).toBe(bytes.length);
      expect((await pak.read(p))!.equals(bytes)).toBe(true);
      expect((await pak.read(`/${p}`))!.equals(bytes)).toBe(true); // as a request names it
    }
    expect(await pak.read('assets/nope.webp')).toBeNull();
    expect(pak.has('../secret')).toBe(false);
    // Many overlapping reads of the one open file each get their own bytes.
    const again = await Promise.all(Array.from({ length: 60 }, (_, i) => pak.read(Object.keys(FILES)[i % 7]!)));
    again.forEach((b, i) => expect(b!.equals(FILES[Object.keys(FILES)[i % 7]!]!)).toBe(true));
    await pak.close();
  });

  it('packs a folder in place: one pak, release.json kept loose, nothing else left', async () => {
    const r = await gp.packInPlace({ dir: dist });
    expect(r.files).toBe(Object.keys(FILES).length);
    const left: string[] = [];
    const walk = (d: string, rel = ''): void => {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        if (e.isDirectory()) { left.push(`${rel}${e.name}/`); walk(path.join(d, e.name), `${rel}${e.name}/`); } else left.push(`${rel}${e.name}`);
      }
    };
    walk(dist);
    expect(left.sort()).toEqual([gp.PAK_NAME, 'release.json']);
    const pak = (await gp.openPak({ file: path.join(dist, gp.PAK_NAME) }))!;
    expect((await pak.read('release.json'))!.equals(FILES['release.json']!)).toBe(true); // in the pak as well
    expect((await pak.read('audio/sfx/hit.mp3'))!.equals(FILES['audio/sfx/hit.mp3']!)).toBe(true);
    await pak.close();
    // Packing again (a re-run of the step) does not pack the pak into itself.
    fs.writeFileSync(path.join(dist, 'index.html'), FILES['index.html']!);
    const twice = await gp.packInPlace({ dir: dist });
    expect(twice.files).toBe(2); // index.html + release.json
  });

  it('refuses a folder that is not the web build', async () => {
    fs.rmSync(path.join(dist, 'index.html'));
    await expect(gp.buildPak({ dir: dist, outFile: path.join(tmp, 'x.pak') })).rejects.toThrow(/index\.html/);
  });

  it('a missing, foreign, cut-short or lying pak is "no pak", never a throw', async () => {
    expect(await gp.openPak({ file: path.join(tmp, 'none.pak') })).toBeNull();
    const outFile = path.join(tmp, 'game.pak');
    await gp.buildPak({ dir: dist, outFile });
    const good = fs.readFileSync(outFile);
    const write = (name: string, bytes: Buffer): string => { const f = path.join(tmp, name); fs.writeFileSync(f, bytes); return f; };
    expect(await gp.openPak({ file: write('zip.pak', Buffer.from('PK\x03\x04 not a pak at all')) })).toBeNull();
    expect(await gp.openPak({ file: write('cut.pak', good.subarray(0, good.length - 10)) })).toBeNull(); // the last file would run past the end
    expect(await gp.openPak({ file: write('head.pak', good.subarray(0, 10)) })).toBeNull();
    const huge = Buffer.from(good); huge.writeUInt32LE(0x7fffffff, gp.MAGIC.length);
    expect(await gp.openPak({ file: write('huge.pak', huge) })).toBeNull(); // never allocates what a broken header asks for
    const index = Buffer.from(JSON.stringify({ v: 1, files: { '../../evil': [0, 1] } }));
    const head = Buffer.alloc(gp.MAGIC.length + 4); gp.MAGIC.copy(head); head.writeUInt32LE(index.length, gp.MAGIC.length);
    expect(await gp.openPak({ file: write('evil.pak', Buffer.concat([head, index, Buffer.from('x')])) })).toBeNull();
  });

  it('path keys: forward slashes, no leading slash, nothing that leaves the bundle', () => {
    expect(gp.pakKey('/assets/a.webp')).toBe('assets/a.webp');
    expect(gp.pakKey('assets\\a.webp')).toBe('assets/a.webp');
    for (const bad of ['', '/', '../a', 'a/../b', 'a//b', './a', 7, null]) expect(gp.pakKey(bad)).toBeNull();
  });
});

describe('the app:// handler with a pak', () => {
  it('serves the same bytes and headers from the pak as from the folder, and opens no loose file for them', async () => {
    const fromFolder = ap.createAppHandler({ dist, fsp: fs.promises, path });
    const before: Record<string, { body: Buffer; type: string | null; cache: string | null; len: string | null }> = {};
    const urls = Object.keys(FILES).map((p) => `app://ascent/${p.split('/').map(encodeURIComponent).join('/')}`);
    for (const u of urls) {
      const r = await fromFolder({ url: u });
      before[u] = { body: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type'), cache: r.headers.get('cache-control'), len: r.headers.get('content-length') };
    }
    await gp.packInPlace({ dir: dist });
    const pak = gp.openPak({ file: path.join(dist, gp.PAK_NAME) }); // a promise, as main.cjs passes it
    const readFile = vi.spyOn(fs.promises, 'readFile');
    const served: [string, string][] = [];
    const h = ap.createAppHandler({ dist, fsp: fs.promises, path, pak, onServed: (rel: string, from: string) => served.push([rel, from]) });
    for (const u of urls) {
      const r = await h({ url: u });
      expect(r.status).toBe(200);
      expect(Buffer.from(await r.arrayBuffer()).equals(before[u]!.body)).toBe(true);
      expect([r.headers.get('content-type'), r.headers.get('cache-control'), r.headers.get('content-length')]).toEqual([before[u]!.type, before[u]!.cache, before[u]!.len]);
    }
    expect(readFile).not.toHaveBeenCalled();
    expect(served.every(([, from]) => from === 'pak')).toBe(true);
    expect((await h({ url: 'app://ascent/' })).headers.get('content-type')).toBe('text/html; charset=utf-8'); // the page itself
    await (await pak)!.close();
  });

  it('a file beside the pak is still served, a missing one is still a 404, and a climb out is still refused', async () => {
    await gp.packInPlace({ dir: dist });
    fs.writeFileSync(path.join(dist, 'late.txt'), 'loose');
    const missing: string[] = [];
    const served: [string, string][] = [];
    const pak = await gp.openPak({ file: path.join(dist, gp.PAK_NAME) });
    const h = ap.createAppHandler({ dist, fsp: fs.promises, path, pak, onMissing: (r: string) => missing.push(r), onServed: (rel: string, from: string) => served.push([rel, from]) });
    expect(await (await h({ url: 'app://ascent/late.txt' })).text()).toBe('loose');
    expect((await h({ url: 'app://ascent/assets/gone.webp' })).status).toBe(404);
    expect((await h({ url: 'app://ascent/%2e%2e%2fsecret.txt' })).status).toBe(403);
    expect(served).toEqual([['/late.txt', 'folder']]);
    expect(missing).toEqual(['/assets/gone.webp']);
    await pak!.close();
  });

  it('no pak at all (a dev run, the zip exe): the folder is served as before', async () => {
    const h = ap.createAppHandler({ dist, fsp: fs.promises, path, pak: gp.openPak({ file: path.join(dist, gp.PAK_NAME) }) });
    const r = await h({ url: 'app://ascent/index.html' });
    expect(await r.text()).toContain('ASCENT');
  });

  it('a pak whose disk fails mid-read falls back to the folder, never a wrong or short answer', async () => {
    const pak = { read: () => Promise.reject(new Error('EIO')) };
    const h = ap.createAppHandler({ dist, fsp: fs.promises, path, pak });
    expect(await (await h({ url: 'app://ascent/index.html' })).text()).toContain('ASCENT');
  });
});
