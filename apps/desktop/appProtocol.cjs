/**
 * THE `app://` HANDLER: how the game window gets every file of the web build (R-DESKTOP-ASYNC-READ-01).
 *
 * ── It never makes the main process wait for the disk (owner 2026-12-13) ──────────────────────────────────────────────
 * It used to `readFileSync` each file. In Electron the main process is also the one that owns the window, routes input
 * and answers every other request, so while it waited for the disk the whole window waited. On an SSD each wait is a
 * fraction of a millisecond. On a hard disk at 100% it is tens or hundreds of milliseconds, and the game asks for a few
 * thousand files in its first minutes: the window stops answering and Windows marks it "Not Responding". A player on
 * such a disk reported exactly that as "lagging and crashing".
 *
 * Now the read is asynchronous (`fs.promises.readFile`): the disk works in the background and the main process goes
 * straight back to its other work. Same files, same bytes, same headers, same order of requests. The disk does the
 * same amount of work; the app no longer freezes behind it.
 *
 * ── The cache headers stay exactly as they were (2026-09-04) ──────────────────────────────────────────────────────────
 * The handler once proxied through `net.fetch(file://…)` with no headers, so Chromium could not cache a single response:
 * every image, clip or chunk the renderer needed, and needed AGAIN once its cache evicted it under memory pressure, was
 * a fresh round trip through the main process. The owner measured it: the same bundle was "butter smooth" in Chrome from
 * a local static server, hitched in the exe "worse as the game went on", and a bisect exe loading over http was smooth
 * in this same shell. Vite's `assets/` are content-hashed (immutable forever); the rest is fixed for the life of the exe.
 *
 * ── One file, not thousands (R-DESKTOP-PAK-01, 2026-12-13) ────────────────────────────────────────────────────────────
 * An installed game holds the whole web build as `dist/game.pak` (gamePak.cjs). With a pak (`deps.pak`, a reader or a
 * promise of one) a request is a read of a byte range of that one open file. A path the pak does not hold, and a build
 * with no pak at all (a dev run, the zip exe), is read as a loose file exactly as before.
 *
 * Pure apart from the injected `fsp` and `pak`, so the tests need no Electron.
 */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json',
  '.png': 'image/png', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.mp4': 'audio/mp4', '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
};

/** The `Cache-Control` for a path of the bundle. */
function cacheControl(rel) {
  return rel.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=86400';
}

/**
 * The handler for `protocol.handle('app', …)`. `deps`: { dist, fsp (fs.promises), path, pak?, onMissing?(rel), onServed?(rel, 'pak' | 'folder') }.
 * A file the bundle does not contain is a real 404 (not a protocol error); `onMissing` is the smoke run's "every asset
 * the game asked for exists" check.
 */
function createAppHandler(deps) {
  const { dist, fsp, path } = deps;
  return async (request) => {
    const { pathname } = new URL(request.url);
    const rel = pathname === '/' || pathname === '' ? '/index.html' : decodeURIComponent(pathname);
    const target = path.normalize(path.join(dist, rel));
    // Path-traversal guard: a crafted `app://ascent/../../…` must not escape the bundle.
    if (!target.startsWith(dist)) return new Response('Forbidden', { status: 403 });
    let body = null;
    let from = 'pak';
    try { body = (await (await deps.pak)?.read(rel)) ?? null; } catch { body = null; /* the pak failed this read: try the folder */ }
    if (!body) {
      from = 'folder';
      try { body = await fsp.readFile(target); } catch {
        deps.onMissing?.(rel);
        return new Response('Not Found', { status: 404 });
      }
    }
    deps.onServed?.(rel, from);
    return new Response(body, {
      status: 200,
      headers: {
        'Content-Type': MIME[path.extname(target).toLowerCase()] ?? 'application/octet-stream',
        'Content-Length': String(body.byteLength),
        'Cache-Control': cacheControl(rel),
      },
    });
  };
}

module.exports = { MIME, cacheControl, createAppHandler };
