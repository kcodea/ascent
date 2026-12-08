/**
 * The pack store: versioned game "packs" unpacked on disk, beside the installed shell.
 *
 * Layout of the packs folder:
 *   current.json     { version }          the pack to run (written last, when a pack is fully ready)
 *   boot.json        { version, starts }  how many times the shell started that pack without confirming it
 *   <version>/       pack.json, pack-ok.json, dist/, shell/
 *   <version>.partial/, download.tmp      work in progress, cleaned away
 *
 * Pure on-disk logic: every side effect is injected (`fs` is passed in), and nothing here throws on a bad or
 * missing file (a pack that cannot be read is simply not usable).
 */
const path = require('node:path');
const { parse } = require('./semver.cjs');

const CURRENT_FILE = 'current.json';
const BOOT_FILE = 'boot.json';
const SKIP_FILE = 'skipped-update.json';
const PACK_JSON = 'pack.json';
const PACK_OK = 'pack-ok.json';
const PACK_ZIP = 'ASCENT-pack.zip';
/** Starts a pack gets without being confirmed healthy; the next start retires it. */
const MAX_STARTS = 2;
const REMOVE_TRIES = 5;
const REMOVE_RETRY_MS = 50;

/** The packs folder: ASCENT_PACKS_DIR, else %LOCALAPPDATA%\ASCENT\packs. Null when neither is set. */
function packsDir(env) {
  if (env.ASCENT_PACKS_DIR) return env.ASCENT_PACKS_DIR;
  if (env.LOCALAPPDATA) return path.join(env.LOCALAPPDATA, 'ASCENT', 'packs');
  return null;
}

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isCount = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;

/** A relative, forward-slash path with no `..` segment (nothing a pack file could use to leave its folder). */
function safeRelPath(p) {
  if (typeof p !== 'string' || !p) return false;
  if (p.includes('\\') || p.includes(':') || p.startsWith('/')) return false;
  return p.split('/').every((seg) => seg !== '' && seg !== '.' && seg !== '..');
}

/**
 * Whether `x` is a well-formed pack.json:
 * { version (semver), runtime (number), file: 'ASCENT-pack.zip', size, sha512 (base64), files: [{ path, size, sha256 }] }.
 */
function validPackJson(x) {
  if (!isObj(x)) return false;
  if (typeof x.version !== 'string' || !parse(x.version)) return false;
  if (typeof x.runtime !== 'number' || !Number.isFinite(x.runtime)) return false;
  if (x.file !== PACK_ZIP) return false;
  if (!isCount(x.size)) return false;
  if (typeof x.sha512 !== 'string' || !x.sha512) return false;
  if (!Array.isArray(x.files)) return false;
  return x.files.every((f) => isObj(f) && safeRelPath(f.path) && isCount(f.size) && typeof f.sha256 === 'string' && !!f.sha256);
}

function readJson(fs, file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

/** The version `current.json` names, or null (missing, unreadable or malformed). */
function readCurrent(fs, dir) {
  const c = readJson(fs, path.join(dir, CURRENT_FILE));
  // Exactly canonical: parse() tolerates a leading v and whitespace, but the version names a folder, so it must match it.
  return isObj(c) && typeof c.version === 'string' && parse(c.version) && c.version === c.version.trim() && !c.version.startsWith('v') ? c.version : null;
}

function writeCurrent(fs, dir, version) {
  fs.writeFileSync(path.join(dir, CURRENT_FILE), JSON.stringify({ version }));
}

function clearCurrent(fs, dir) {
  try { fs.rmSync(path.join(dir, CURRENT_FILE), { force: true }); } catch { /* nothing to clear */ }
}

/**
 * The pack to run this launch, or null. All of: `current.json` names it; `<v>/pack-ok.json` exists (it finished
 * unpacking); `<v>/pack.json` is valid, for this `runtime` and names `<v>`; and it is strictly newer than the
 * built-in app version.
 * @returns {{ version: string, root: string } | null}
 */
function usablePack({ fs, dir, builtInVersion, runtime, isNewer }) {
  try {
    const version = readCurrent(fs, dir);
    if (!version) return null;
    const root = path.join(dir, version);
    if (!fs.existsSync(path.join(root, PACK_OK))) return null;
    const meta = readJson(fs, path.join(root, PACK_JSON));
    if (!validPackJson(meta) || meta.runtime !== runtime || meta.version !== version) return null;
    if (!isNewer(version, builtInVersion)) return null;
    return { version, root };
  } catch {
    return null;
  }
}

/**
 * Count one start of `version` in boot.json (1 on the first; another version resets). Returns the new count, or null
 * when the count could not be saved (the caller must then not run the pack: an uncounted start would leave the
 * crash-loop guard silently off).
 */
function countStart(fs, dir, version) {
  const b = readJson(fs, path.join(dir, BOOT_FILE));
  const starts = isObj(b) && b.version === version && isCount(b.starts) ? b.starts + 1 : 1;
  try { fs.writeFileSync(path.join(dir, BOOT_FILE), JSON.stringify({ version, starts })); } catch { return null; }
  return starts;
}

function clearStarts(fs, dir) {
  try { fs.rmSync(path.join(dir, BOOT_FILE), { force: true }); } catch { /* nothing to clear */ }
}

/** Give up on a pack that keeps failing: stop running it and skip it (userData/skipped-update.json) until a newer one ships. */
function retirePack({ fs, dir, version, userData }) {
  clearCurrent(fs, dir);
  clearStarts(fs, dir);
  try { fs.writeFileSync(path.join(userData, SKIP_FILE), JSON.stringify({ version })); } catch { /* best effort */ }
}

/** A short synchronous pause (no busy loop). */
const pauseBuf = new Int32Array(new SharedArrayBuffer(4));
function pause(ms) {
  try { Atomics.wait(pauseBuf, 0, 0, ms); } catch { /* no pause available: retry at once */ }
}

/**
 * Remove everything in the packs folder except `keep` (one name, or an array of names), current.json and boot.json.
 * Each removal is tried up to 5 times with a `wait(ms)` pause before each retry (antivirus and indexers hold files
 * briefly on Windows, so back-to-back retries are useless). Returns the names it could not remove; never throws.
 * @param {{ fs: object, dir: string, keep?: string|string[]|null, wait?: (ms: number) => void }} o
 * @returns {string[]}
 */
function cleanPacks({ fs, dir, keep, wait = pause }) {
  const kept = new Set([CURRENT_FILE, BOOT_FILE, ...(Array.isArray(keep) ? keep : [keep])]);
  let names;
  try { names = fs.readdirSync(dir); } catch { return []; }
  const left = [];
  for (const name of names) {
    if (kept.has(name)) continue;
    let removed = false;
    for (let i = 0; i < REMOVE_TRIES && !removed; i++) {
      if (i > 0) { try { wait(REMOVE_RETRY_MS); } catch { /* a failed pause is only a shorter one */ } }
      try { fs.rmSync(path.join(dir, name), { recursive: true, force: true }); removed = true; } catch { /* retry */ }
    }
    if (!removed) left.push(name);
  }
  return left;
}

module.exports = {
  MAX_STARTS, packsDir, validPackJson,
  readCurrent, writeCurrent, clearCurrent,
  usablePack, countStart, clearStarts, retirePack, cleanPacks,
};
