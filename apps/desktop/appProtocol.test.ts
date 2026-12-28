/**
 * R-DESKTOP-ASYNC-READ-01: the `app://` handler serves the bundle's files without a synchronous read (the main process
 * never waits for the disk), with the same bytes, types and cache headers as before.
 */
import { createRequire } from 'node:module';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const require_ = createRequire(import.meta.url);
const ap = require_('./appProtocol.cjs') as {
  MIME: Record<string, string>;
  cacheControl: (rel: string) => string;
  createAppHandler: (deps: Record<string, unknown>) => (req: { url: string }) => Promise<Response>;
};

let dist = '';
beforeEach(() => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'ascent-app-'));
  fs.mkdirSync(path.join(dist, 'assets'));
  fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><title>ASCENT</title>');
  fs.writeFileSync(path.join(dist, 'assets', 'card art-abc123.webp'), Buffer.from([1, 2, 3, 4, 5]));
  fs.writeFileSync(path.join(dist, 'homescreen.webp'), Buffer.from([9, 9]));
});
afterEach(() => { fs.rmSync(dist, { recursive: true, force: true }); vi.restoreAllMocks(); });

const handler = (extra: Record<string, unknown> = {}) => ap.createAppHandler({ dist, fsp: fs.promises, path, ...extra });

describe('the app:// handler', () => {
  it('serves the same bytes, type, length and cache headers', async () => {
    const h = handler();
    const art = await h({ url: 'app://ascent/assets/card%20art-abc123.webp' });
    expect(art.status).toBe(200);
    expect([...new Uint8Array(await art.arrayBuffer())]).toEqual([1, 2, 3, 4, 5]);
    expect(art.headers.get('content-type')).toBe('image/webp');
    expect(art.headers.get('content-length')).toBe('5');
    expect(art.headers.get('cache-control')).toBe('public, max-age=31536000, immutable'); // content-hashed: forever
    const root = await h({ url: 'app://ascent/' });
    expect(await root.text()).toContain('ASCENT');
    expect(root.headers.get('content-type')).toBe('text/html; charset=utf-8');
    expect(root.headers.get('cache-control')).toBe('public, max-age=86400');
    expect((await h({ url: 'app://ascent/homescreen.webp' })).headers.get('cache-control')).toBe('public, max-age=86400');
  });

  it('names a moving aura picture as what it is (an unnamed type leaves the browser to guess)', () => {
    expect(ap.MIME['.avif']).toBe('image/avif');
  });

  it('never reads synchronously: the main process does not wait for the disk', async () => {
    const sync = vi.spyOn(fs, 'readFileSync');
    const exists = vi.spyOn(fs, 'existsSync');
    const stat = vi.spyOn(fs, 'statSync');
    const h = handler();
    const pending = h({ url: 'app://ascent/assets/card%20art-abc123.webp' });
    expect(pending).toBeInstanceOf(Promise); // the answer comes later; the caller is free at once
    await pending;
    await h({ url: 'app://ascent/nope.webp' });
    expect(sync).not.toHaveBeenCalled();
    expect(exists).not.toHaveBeenCalled();
    expect(stat).not.toHaveBeenCalled();
  });

  it('many files at once are all answered, each with its own bytes', async () => {
    for (let i = 0; i < 200; i++) fs.writeFileSync(path.join(dist, 'assets', `a${i}.webp`), Buffer.from([i]));
    const h = handler();
    const all = await Promise.all(Array.from({ length: 200 }, (_, i) => h({ url: `app://ascent/assets/a${i}.webp` })));
    const bytes = await Promise.all(all.map(async (r) => new Uint8Array(await r.arrayBuffer())[0]));
    expect(bytes).toEqual(Array.from({ length: 200 }, (_, i) => i));
  });

  it('a missing file or a folder is a 404 and is told to the smoke check; a served file is counted', async () => {
    const missing: string[] = [];
    const served: string[] = [];
    const h = handler({ onMissing: (r: string) => missing.push(r), onServed: (r: string) => served.push(r) });
    expect((await h({ url: 'app://ascent/assets/gone.webp' })).status).toBe(404);
    expect((await h({ url: 'app://ascent/assets' })).status).toBe(404);
    expect((await h({ url: 'app://ascent/index.html' })).status).toBe(200);
    expect(missing).toEqual(['/assets/gone.webp', '/assets']);
    expect(served).toEqual(['/index.html']);
  });

  it('a path that climbs out of the bundle is refused and never read', async () => {
    const secret = path.join(path.dirname(dist), 'ascent-secret.txt');
    fs.writeFileSync(secret, 'no');
    try {
      const read = vi.spyOn(fs.promises, 'readFile');
      const res = await handler()({ url: 'app://ascent/%2e%2e%2fascent-secret.txt' });
      expect(res.status).toBe(403);
      expect(read).not.toHaveBeenCalled();
    } finally { fs.rmSync(secret, { force: true }); }
  });
});
