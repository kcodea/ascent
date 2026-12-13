/**
 * THE GAME PAK: the whole web build in ONE file (R-DESKTOP-PAK-01, owner 2026-12-13).
 *
 * The web build is about 9,600 files and 490 MB. As loose files every one of them is its own open, its own antivirus
 * scan and, on a hard disk, its own trip of the arm: a player on a 2013 hard disk had it at 100% for minutes at a
 * launch, and every update wrote all 9,600 again. `dist/game.pak` holds them as one file, so a launch opens ONE file and
 * an update writes one. The shell serves each `app://` request as a read of a byte range of it (appProtocol.cjs).
 *
 *   game.pak = MAGIC (8 bytes) + index length (uint32 LE) + index (UTF-8 JSON) + the files' bytes, end to end
 *   index    = { v: 1, files: { "<posix path>": [offset, size], ... } }   offsets count from the END of the index
 *
 * WHERE IT IS MADE: the desktop release workflow, in place, after the web build (`node gamePak.cjs <dist>`): the
 * installer and the game pack both take that folder, so both hold the pak. The web build itself (the browser, a dev
 * run, the zip exe) stays loose files, and the shell serves a loose folder exactly as before when there is no pak.
 *
 * NOT boot code: an installed boot only needs `<pack>/dist` to exist and `pack.json` to list its files, and the pak is
 * one more listed file (its sha256 is verified at install like any other). So this ships as an ordinary pack, with no
 * RUNTIME bump, and a shell from before it installs a pak pack correctly.
 *
 * Every side effect is injected (`fs`); the reader never throws on a broken pak (it is simply not there).
 */
const nodeFs = require('node:fs');
const path = require('node:path');

const PAK_NAME = 'game.pak';
const MAGIC = Buffer.from('ASCPAK1\n', 'latin1');
/** An index over this is not ours (about 0.7 MB today): never allocate what a broken header asks for. */
const MAX_INDEX_BYTES = 64 * 1024 * 1024;
/** Files left LOOSE beside the pak when a folder is packed in place: the release workflow uploads `release.json`. They
 *  are in the pak as well, so the game still gets them through one read path. */
const KEEP_LOOSE = ['release.json'];

/** Every file under `root`, as posix paths relative to it, sorted. Anything but a plain file or folder is refused. */
function walk(fs, root, rel = '', out = []) {
  for (const ent of fs.readdirSync(path.join(root, ...rel.split('/').filter(Boolean)), { withFileTypes: true })) {
    const child = rel ? `${rel}/${ent.name}` : ent.name;
    if (ent.isDirectory()) walk(fs, root, child, out);
    else if (ent.isFile()) out.push(child);
    else throw new Error(`game pak: ${child} is not a plain file or folder`);
  }
  return rel ? out : out.sort();
}

/**
 * The order files sit in the pak: what a launch reads first, first (the page, then its scripts and styles), then the
 * rest by path, so files of one folder sit together. On a hard disk that keeps a launch's reads close to each other.
 */
function pakOrder(paths) {
  const rank = (p) => (p === 'index.html' ? 0 : /^assets\/[^/]+\.(?:js|css)$/.test(p) ? 1 : 2);
  return [...paths].sort((a, b) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0));
}

/**
 * Write `outFile` from the files of `dir` (never `outFile` itself, nor an older pak in `dir`). Streams: no file is read
 * whole into memory. Resolves `{ files, bytes }`. Rejects on any disk error (a build step: it must fail loudly).
 */
async function buildPak({ dir, outFile, fs = nodeFs }) {
  const out = path.resolve(outFile);
  const paths = pakOrder(walk(fs, dir).filter((p) => path.resolve(dir, ...p.split('/')) !== out && p !== PAK_NAME));
  if (!paths.includes('index.html')) throw new Error(`game pak: ${dir} has no index.html (is it the web build?)`);
  const files = {};
  let offset = 0;
  for (const p of paths) {
    const { size } = fs.statSync(path.join(dir, ...p.split('/')));
    files[p] = [offset, size];
    offset += size;
  }
  const index = Buffer.from(JSON.stringify({ v: 1, files }), 'utf8');
  const head = Buffer.alloc(MAGIC.length + 4);
  MAGIC.copy(head, 0);
  head.writeUInt32LE(index.length, MAGIC.length);
  const sink = fs.createWriteStream(out);
  let failed = null;
  sink.on('error', (e) => { failed = e; });
  const write = (buf) => new Promise((resolve, reject) => sink.write(buf, (e) => (e ? reject(e) : resolve())));
  await write(head);
  await write(index);
  for (const p of paths) {
    const file = path.join(dir, ...p.split('/'));
    let wrote = 0;
    for await (const chunk of fs.createReadStream(file)) { wrote += chunk.length; await write(chunk); }
    // A file that changed size while it was read would shift every later offset: refuse the pak.
    if (wrote !== files[p][1]) throw new Error(`game pak: ${p} changed size while it was packed`);
  }
  await new Promise((resolve, reject) => { if (failed) reject(failed); else { sink.once('error', reject); sink.end(resolve); } });
  return { files: paths.length, bytes: offset };
}

/**
 * Pack a web build IN PLACE: write `<dir>/game.pak`, then remove every packed loose file but KEEP_LOOSE, and the empty
 * folders left behind. The pak is checked (every file read back at its size) BEFORE anything is removed.
 */
async function packInPlace({ dir, fs = nodeFs }) {
  const outFile = path.join(dir, PAK_NAME);
  const made = await buildPak({ dir, outFile, fs });
  const pak = await openPak({ file: outFile, fs });
  if (!pak) throw new Error('game pak: the pak just written cannot be opened');
  try {
    if (pak.paths().length !== made.files) throw new Error('game pak: the index does not list every file');
    for (const p of pak.paths()) {
      const want = fs.statSync(path.join(dir, ...p.split('/'))).size;
      const got = await pak.read(p);
      if (!got || got.byteLength !== want) throw new Error(`game pak: ${p} does not read back at its size`);
    }
    for (const p of pak.paths()) {
      if (!KEEP_LOOSE.includes(p)) fs.rmSync(path.join(dir, ...p.split('/')), { force: true });
    }
  } finally { await pak.close(); }
  const prune = (d) => {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) if (ent.isDirectory()) prune(path.join(d, ent.name));
    if (path.resolve(d) !== path.resolve(dir) && fs.readdirSync(d).length === 0) fs.rmdirSync(d);
  };
  prune(dir);
  return { ...made, pakBytes: fs.statSync(outFile).size };
}

/** A bundle path as the pak names it: no leading slash, forward slashes. Null for anything that could leave the bundle. */
function pakKey(rel) {
  if (typeof rel !== 'string') return null;
  const key = rel.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!key || key.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')) return null;
  return key;
}

/**
 * Open a pak for reading. Resolves a reader `{ has(rel), size(rel), read(rel), paths(), close() }`, or NULL when the
 * file is missing or is not a well-formed pak (never rejects). The file stays open: every read is one positioned read
 * of the one handle, and reads may overlap freely. `read` resolves the bytes, or null for a path the pak does not hold;
 * it REJECTS only when the disk fails mid-read (a short read is a failure, never a short answer).
 */
async function openPak({ file, fs = nodeFs }) {
  let fh = null;
  try {
    fh = await fs.promises.open(file, 'r');
    const { size: total } = await fh.stat();
    const head = Buffer.alloc(MAGIC.length + 4);
    const got = await fh.read(head, 0, head.length, 0);
    if (got.bytesRead !== head.length || !head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error('not a pak');
    const indexBytes = head.readUInt32LE(MAGIC.length);
    if (indexBytes <= 0 || indexBytes > MAX_INDEX_BYTES || head.length + indexBytes > total) throw new Error('bad index');
    const raw = Buffer.alloc(indexBytes);
    if ((await fh.read(raw, 0, indexBytes, head.length)).bytesRead !== indexBytes) throw new Error('short index');
    const index = JSON.parse(raw.toString('utf8'));
    if (!index || index.v !== 1 || !index.files || typeof index.files !== 'object') throw new Error('bad index');
    const base = head.length + indexBytes;
    const files = new Map();
    for (const [p, at] of Object.entries(index.files)) {
      const ok = pakKey(p) === p && Array.isArray(at) && Number.isSafeInteger(at[0]) && Number.isSafeInteger(at[1])
        && at[0] >= 0 && at[1] >= 0 && base + at[0] + at[1] <= total;
      if (!ok) throw new Error('bad entry');
      files.set(p, at);
    }
    const handle = fh;
    return {
      has: (rel) => files.has(pakKey(rel)),
      size: (rel) => files.get(pakKey(rel))?.[1] ?? null,
      paths: () => [...files.keys()],
      read: async (rel) => {
        const at = files.get(pakKey(rel));
        if (!at) return null;
        const buf = Buffer.allocUnsafe(at[1]);
        let done = 0;
        while (done < at[1]) {
          const { bytesRead } = await handle.read(buf, done, at[1] - done, base + at[0] + done);
          if (bytesRead <= 0) throw new Error('game pak: short read');
          done += bytesRead;
        }
        return buf;
      },
      close: async () => { try { await handle.close(); } catch { /* already closed */ } },
    };
  } catch {
    try { await fh?.close(); } catch { /* nothing to close */ }
    return null;
  }
}

async function main(argv) {
  const [dir] = argv;
  if (!dir) throw new Error('usage: node gamePak.cjs <web dist folder>   (packs it in place)');
  const r = await packInPlace({ dir });
  console.log(`game.pak: ${r.files} files, ${(r.bytes / 1048576).toFixed(1)} MB -> ${path.join(dir, PAK_NAME)} (${(r.pakBytes / 1048576).toFixed(1)} MB)`);
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((e) => {
    console.error(`gamePak: ${e?.message ?? e}`);
    process.exit(1);
  });
}

module.exports = { PAK_NAME, MAGIC, KEEP_LOOSE, walk, pakOrder, buildPak, packInPlace, pakKey, openPak };
