/**
 * Fetch a game pack and unpack it into the packs folder, verified end to end.
 *
 *   download  -> <dir>/download.tmp   (sha512 must equal pack.sha512)
 *   unzip     -> <dir>/<version>.partial/   (only files pack.json lists, nothing outside the folder)
 *   verify    -> every listed file exists with its size and sha256
 *   finish    -> pack.json + pack-ok.json written, folder renamed to <dir>/<version>, download.tmp removed
 *
 * The zip is about 490 MB and 9,600 files on a player's machine, so everything streams: the download is hashed as it is
 * read, entries are extracted as streams, files are hashed as streams. Nothing reads a whole file into memory.
 *
 * Every side effect is injected (`fs`, `fetchTo`, `freeBytes`, `sleep`, `onProgress`), and `installPack` never rejects:
 * it resolves `{ ok: true }` or `{ ok: false, why }`, and a failure leaves neither `<v>.partial` nor `download.tmp` behind.
 * `why` is one of: manifest, disk, download, hash, entry, verify, rename, aborted, or io (an unexpected error, such as a
 * disk write failing; `detail` then carries its code or message).
 */
const crypto = require('node:crypto');
const path = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const yauzl = require('yauzl');
const { validPackJson } = require('./packs.cjs');

const PACK_JSON = 'pack.json';
const PACK_OK = 'pack-ok.json';
const DOWNLOAD_TMP = 'download.tmp';
/**
 * The delay before each rename retry (10 tries, about 28 s of pauses, each capped at 5 s): antivirus often holds a
 * freshly written folder on Windows, sometimes for many seconds, and a give-up here sends the player to the installer.
 */
const RENAME_DELAYS_MS = [250, 500, 1000, 2000, 4000, 5000, 5000, 5000, 5000];
/** The version names a folder, so it must be a plain canonical semver (no whitespace, no leading v, no separators). */
const FOLDER_VERSION = /^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

class Fail extends Error {
  constructor(why) { super(why); this.why = why; }
}

const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pct = (from, to, done, total) => Math.floor(from + (to - from) * (total > 0 ? Math.min(done / total, 1) : 1));

/** Hash a file as a stream. */
async function hashFile(fs, file, algorithm, encoding) {
  const hash = crypto.createHash(algorithm);
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest(encoding);
}

async function removeAll(fs, target) {
  try { await fs.promises.rm(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); } catch { /* best effort */ }
}

function exists(fs, file) {
  return fs.promises.access(file).then(() => true, () => false);
}

function inside(root, target) {
  return target.startsWith(root + path.sep);
}

/** A system error from the disk (ENOSPC, EACCES, EPERM, EBUSY, ...), as opposed to a bad zip. */
const isSystemError = (err) => typeof err?.code === 'string' && /^E[A-Z]+$/.test(err.code);

/**
 * Unzip `zipFile` into `partialDir`: only listed files, each exactly its listed size, only inside the folder. Rejects
 * with Fail('entry') on a bad zip or entry; a disk error (isSystemError) is passed on as it is.
 * @param {{ sizes: Map<string, number> }} o  the listed files: path -> size
 */
function unzip({ fs, zipFile, partialDir, sizes, onEntry, signal }) {
  const root = path.resolve(partialDir);
  return new Promise((resolve, reject) => {
    const fail = (zip) => (err) => {
      try { zip?.close(); } catch { /* already closed */ }
      reject(err instanceof Fail || isSystemError(err) ? err : new Fail('entry'));
    };
    yauzl.open(zipFile, { lazyEntries: true, autoClose: true }, (openErr, zip) => {
      if (openErr || !zip) return fail(null)(openErr);
      const bad = fail(zip);
      const seen = new Set();
      let n = 0;
      zip.on('error', bad);
      zip.on('end', resolve);
      zip.on('entry', (entry) => {
        const step = async () => {
          if (signal?.aborted) throw new Fail('aborted');
          const name = entry.fileName;
          const target = path.resolve(root, name);
          if (target !== root && !inside(root, target)) throw new Fail('entry');
          if (name.endsWith('/')) {
            await fs.promises.mkdir(target, { recursive: true });
          } else {
            if (!sizes.has(name) || seen.has(name) || entry.uncompressedSize !== sizes.get(name)) throw new Fail('entry');
            seen.add(name);
            await fs.promises.mkdir(path.dirname(target), { recursive: true });
            const stream = await new Promise((res, rej) => zip.openReadStream(entry, (e, s) => (e ? rej(e) : res(s))));
            await pipeline(stream, fs.createWriteStream(target));
          }
          onEntry(++n, zip.entryCount);
        };
        step().then(() => zip.readEntry(), bad);
      });
      zip.readEntry();
    });
  });
}

/**
 * Download, verify and unpack `pack` into `<dir>/<version>`.
 * @param {object} o
 * @param {typeof import('node:fs')} o.fs
 * @param {string} o.dir                 the packs folder
 * @param {object} o.pack                a valid pack.json
 * @param {string} o.zipUrl
 * @param {(url: string, file: string, onBytes: (receivedTotal: number) => void, signal?: AbortSignal) => Promise<void>} o.fetchTo
 * @param {(dir: string) => Promise<number>} o.freeBytes
 * @param {(percent: number) => void} [o.onProgress]   whole 0-100
 * @param {AbortSignal} [o.signal]
 * @param {(ms: number) => Promise<void>} [o.sleep]
 * @returns {Promise<{ ok: true } | { ok: false, why: string, detail?: string }>}
 */
async function installPack({ fs, dir, pack, zipUrl, fetchTo, freeBytes, onProgress = () => {}, signal, sleep = realSleep }) {
  let download = null;
  let partial = null;
  try {
    if (!validPackJson(pack) || !FOLDER_VERSION.test(pack.version)) throw new Fail('manifest');
    const finalDir = path.join(dir, pack.version);
    download = path.join(dir, DOWNLOAD_TMP);
    partial = path.join(dir, `${pack.version}.partial`);
    const aborted = () => { if (signal?.aborted) throw new Fail('aborted'); };

    await fs.promises.mkdir(dir, { recursive: true });
    if (await exists(fs, path.join(finalDir, PACK_OK))) return { ok: true };

    if ((await freeBytes(dir)) < Math.ceil(pack.size * 2.5)) throw new Fail('disk');
    await removeAll(fs, partial);
    await removeAll(fs, download);
    aborted();

    // Download (0-80%).
    onProgress(0);
    let last = -1;
    let received = 0;
    const tell = (p) => { if (p !== last) { last = p; onProgress(p); } };
    try {
      await fetchTo(zipUrl, download, (n) => { received = n; tell(pct(0, 80, n, pack.size)); }, signal);
    } catch {
      aborted();
      throw new Fail('download');
    }
    aborted();
    const { size } = await fs.promises.stat(download).catch(() => ({ size: -1 }));
    if (size !== pack.size || (received && received !== pack.size)) throw new Fail('download');
    if ((await hashFile(fs, download, 'sha512', 'base64')) !== pack.sha512) throw new Fail('hash');
    tell(80);

    // Unzip (80-95%).
    const sizes = new Map(pack.files.map((f) => [f.path, f.size]));
    await unzip({ fs, zipFile: download, partialDir: partial, sizes, signal, onEntry: (n, total) => tell(pct(80, 95, n, total)) });
    tell(95);

    // Verify every listed file (95-100%).
    let checked = 0;
    for (const f of pack.files) {
      aborted();
      const file = path.join(partial, ...f.path.split('/'));
      const st = await fs.promises.stat(file).catch(() => null);
      if (!st || !st.isFile() || st.size !== f.size) throw new Fail('verify');
      if ((await hashFile(fs, file, 'sha256', 'hex')) !== f.sha256) throw new Fail('verify');
      tell(pct(95, 100, ++checked, pack.files.length));
    }

    // Finish: the manifest and the ok marker go in last, then the folder takes its real name.
    await fs.promises.writeFile(path.join(partial, PACK_JSON), JSON.stringify(pack));
    await fs.promises.writeFile(path.join(partial, PACK_OK), JSON.stringify({ version: pack.version }));
    await removeAll(fs, finalDir);
    for (let i = 0; ; i++) {
      try { await fs.promises.rename(partial, finalDir); break; } catch {
        if (i >= RENAME_DELAYS_MS.length) throw new Fail('rename');
        await sleep(RENAME_DELAYS_MS[i]);
      }
    }
    await removeAll(fs, download);
    tell(100);
    return { ok: true };
  } catch (err) {
    if (partial) await removeAll(fs, partial);
    if (download) await removeAll(fs, download);
    if (err instanceof Fail) return { ok: false, why: err.why };
    return { ok: false, why: 'io', detail: String(err?.code ?? err?.message ?? err) };
  }
}

/** Real `fetchTo`: GET `url` (redirects followed; GitHub release downloads redirect), stream the body to `file`. Throws on non-2xx. */
async function fetchToFile(url, file, onBytes, signal, { fs = require('node:fs') } = {}) {
  const res = await fetch(url, { redirect: 'follow', signal });
  if (!res.ok || !res.body) throw new Error(`download failed: HTTP ${res.status}`);
  let total = 0;
  const count = new Transform({ transform(chunk, _enc, cb) { total += chunk.length; onBytes(total); cb(null, chunk); } });
  await pipeline(Readable.fromWeb(res.body), count, fs.createWriteStream(file), signal ? { signal } : {});
}

/** Real `freeBytes`: bytes available to this user on the volume holding `dir` (which is created when missing). */
async function freeBytesOf(dir, { fs = require('node:fs') } = {}) {
  await fs.promises.mkdir(dir, { recursive: true });
  const s = await fs.promises.statfs(dir);
  return Number(s.bavail) * Number(s.bsize);
}

module.exports = { installPack, fetchToFile, freeBytesOf };
