/**
 * The pack store: versioned game "packs" unpacked on disk (packsDir says where).
 *
 * Layout of the packs folder:
 *   current.json     { version }          the pack to run (written last, when a pack is fully ready)
 *   boot.json        { version, starts }  how many times the shell started that pack without confirming it
 *   <version>/       pack.json, pack-ok.json, pack-ran.json (once it loaded the game), dist/, shell/
 *   <version>.partial/, download.tmp      work in progress, cleaned away
 *
 * Pure on-disk logic: every side effect is injected (`fs` is passed in), and nothing here throws on a bad or
 * missing file (a pack that cannot be read is simply not usable).
 *
 * BOOT CODE: boot.cjs bundles this file (through bootChoice.cjs), and an installed boot never changes, so a change here
 * needs a RUNTIME bump (runtime.cjs hashes it). What only the running shell uses lives in packShell.cjs instead.
 */
const path = require('node:path');
const { parse } = require('./semver.cjs');

const CURRENT_FILE = 'current.json';
const BOOT_FILE = 'boot.json';
const SKIP_FILE = 'skipped-update.json';
const PACK_JSON = 'pack.json';
const PACK_OK = 'pack-ok.json';
const PACK_RAN = 'pack-ran.json';
const PACK_ZIP = 'ASCENT-pack.zip';
const WRITE_TEST = 'write-test.tmp';
/** Starts a pack gets without being confirmed healthy; the next start retires it. */
const MAX_STARTS = 2;

/** Whether `child` is `parent` or inside it (on Windows path.relative ignores case). */
function isWithin(parent, child) {
  const rel = path.relative(parent, child);
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** Whether packs can be kept in `dir`: it already holds the current one, or it can be created and written to. */
function canHoldPacks(fs, dir) {
  if (readCurrent(fs, dir)) return true;
  try {
    const probe = path.join(dir, WRITE_TEST);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(probe, '');
    fs.rmSync(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

/**
 * The packs folder (R-DESKTOP-PACKS-DIR-01): ASCENT_PACKS_DIR; else `<installDir>\packs` when the player installed
 * somewhere of their own choosing (outside %LOCALAPPDATA%) that can be written to; else %LOCALAPPDATA%\ASCENT\packs.
 * Null when neither variable is set. The uninstaller (installer.nsh) removes both folders.
 * @param {{ fs?: object, installDir?: string | null }} [o] without both, the install folder is not considered
 */
function packsDir(env, { fs, installDir } = {}) {
  if (env.ASCENT_PACKS_DIR) return env.ASCENT_PACKS_DIR;
  if (!env.LOCALAPPDATA) return null;
  if (fs && installDir && !isWithin(env.LOCALAPPDATA, installDir)) {
    const own = path.join(installDir, 'packs');
    if (canHoldPacks(fs, own)) return own;
  }
  return path.join(env.LOCALAPPDATA, 'ASCENT', 'packs');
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

function removeFile(fs, file) {
  try { fs.rmSync(file, { force: true }); } catch { /* nothing to remove, or it is held: best effort */ }
}

/** The version `current.json` names, or null (missing, unreadable or malformed). */
function readCurrent(fs, dir) {
  const c = readJson(fs, path.join(dir, CURRENT_FILE));
  // Exactly canonical: parse() tolerates a leading v and whitespace, but the version names a folder, so it must match it.
  return isObj(c) && typeof c.version === 'string' && parse(c.version) && c.version === c.version.trim() && !c.version.startsWith('v') ? c.version : null;
}

function clearCurrent(fs, dir) {
  removeFile(fs, path.join(dir, CURRENT_FILE));
}

/**
 * Whether `root` holds a complete pack for `version` and `runtime`: `pack-ok.json` exists (it finished unpacking and
 * every file was verified) and its `pack.json` is valid and names exactly that version and runtime. The one test both
 * boot (usablePack) and the updater (a pack already unpacked) use. Never throws.
 */
function completePack({ fs, root, version, runtime }) {
  try {
    if (!fs.existsSync(path.join(root, PACK_OK))) return false;
    const meta = readJson(fs, path.join(root, PACK_JSON));
    return validPackJson(meta) && meta.runtime === runtime && meta.version === version;
  } catch {
    return false;
  }
}

/**
 * Whether `version` is exactly the one userData/skipped-update.json names. Exact on purpose: the skip file can also
 * name a NEWER version whose installer update failed, and that must never push a good, running pack back to built-in.
 * No userData, or a missing or garbage skip file, skips nothing.
 */
function skippedByFile({ fs, userData, version, isNewer }) {
  if (!userData) return false;
  const skip = readJson(fs, path.join(userData, SKIP_FILE));
  if (!isObj(skip) || typeof skip.version !== 'string' || !parse(skip.version)) return false;
  return parse(version) !== null && !isNewer(version, skip.version) && !isNewer(skip.version, version);
}

/**
 * The pack to run this launch, or null. All of: `current.json` names it; it is a complete pack for this `runtime`
 * (completePack); it is strictly newer than the built-in app version; and the skip file (`userData`, optional) does
 * not name it, so a pack retired with a skip is never chosen again even if its pointer survived.
 * @returns {{ version: string, root: string } | null}
 */
function usablePack({ fs, dir, builtInVersion, runtime, isNewer, userData = null }) {
  try {
    const version = readCurrent(fs, dir);
    if (!version) return null;
    const root = path.join(dir, version);
    if (!completePack({ fs, root, version, runtime })) return null;
    if (!isNewer(version, builtInVersion)) return null;
    if (skippedByFile({ fs, userData, version, isNewer })) return null;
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
  removeFile(fs, path.join(dir, BOOT_FILE));
}

/** Whether the pack in `root` has loaded the game at least once (the shell wrote `pack-ran.json`). */
function packConfirmed(fs, root) {
  try { return fs.existsSync(path.join(root, PACK_RAN)); } catch { return false; }
}

/** Give up on a pack that keeps failing: stop running it and skip it (userData/skipped-update.json) until a newer one ships. */
function retirePack({ fs, dir, version, userData }) {
  clearCurrent(fs, dir);
  clearStarts(fs, dir);
  try { fs.writeFileSync(path.join(userData, SKIP_FILE), JSON.stringify({ version })); } catch { /* best effort */ }
}

/**
 * Stop running a pack that HAS loaded the game before but now failed to start twice (power loss, a killed task, a GPU
 * driver fault): no skip, so the version is offered again. Its folder stops being trusted first (`pack-ok.json`, then
 * `pack-ran.json`), so the next built-in launch downloads and verifies it afresh; then the pointer and the count go.
 */
function retireConfirmedPack({ fs, dir, version }) {
  const root = path.join(dir, version);
  removeFile(fs, path.join(root, PACK_OK));
  removeFile(fs, path.join(root, PACK_RAN));
  clearCurrent(fs, dir);
  clearStarts(fs, dir);
}

module.exports = {
  MAX_STARTS, CURRENT_FILE, BOOT_FILE, PACK_OK, PACK_RAN,
  packsDir, validPackJson, completePack,
  readCurrent, clearCurrent,
  usablePack, countStart, clearStarts, packConfirmed, retirePack, retireConfirmedPack,
};
