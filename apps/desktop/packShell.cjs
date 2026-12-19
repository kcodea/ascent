/**
 * Pack-store operations only the running shell uses (updater.cjs), never boot. Kept out of packs.cjs on purpose:
 * packs.cjs is bundled into the installed boot file and hashed into the RUNTIME lock (runtime.cjs), so a change there
 * needs a runtime bump; a change here ships in the next pack.
 *
 * Every side effect is injected (`fs` is passed in); nothing here throws.
 */
const path = require('node:path');
const { CURRENT_FILE, BOOT_FILE, PACK_OK, PACK_RAN } = require('./packs.cjs');

const REMOVE_TRIES = 5;
const REMOVE_RETRY_MS = 100;

/** Point current.json at `version` (the pack the next start runs). Throws when it cannot be written. */
function writeCurrent(fs, dir, version) {
  fs.writeFileSync(path.join(dir, CURRENT_FILE), JSON.stringify({ version }));
}

/** Mark the pack in `root` as having loaded the game (`pack-ran.json`), once. Best effort: never throws. */
function confirmPack(fs, root) {
  try {
    const file = path.join(root, PACK_RAN);
    if (!fs.existsSync(file)) fs.writeFileSync(file, '{}');
  } catch { /* the pack is only treated as unconfirmed */ }
}

const realSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** An error that means "there is nothing at that path" (a missing file, or a parent that is a file, not a folder). */
const isGone = (e) => e?.code === 'ENOENT' || e?.code === 'ENOTDIR';

/**
 * Remove everything in the packs folder except `keep` (one name, or an array of names), current.json and boot.json.
 * What to remove is decided SYNCHRONOUSLY, at the call (one directory listing); the removals themselves run with
 * `fs.promises.rm` (the libuv thread pool), so deleting a whole pack (thousands of files) never blocks the main
 * process. A pack folder loses its `pack-ok.json` FIRST, then the rest: if the app dies mid-removal, what is left is
 * never trusted as a complete pack. Each removal is tried up to 5 times with a `sleep(ms)` pause before each retry
 * (antivirus and indexers hold files briefly on Windows, so back-to-back retries are useless). Resolves the names it
 * could not remove; never rejects.
 * @param {{ fs: object, dir: string, keep?: string|string[]|null, sleep?: (ms: number) => Promise<void> }} o
 * @returns {Promise<string[]>}
 */
function cleanPacks({ fs, dir, keep, sleep = realSleep }) {
  let doomed;
  try {
    const kept = new Set([CURRENT_FILE, BOOT_FILE, ...(Array.isArray(keep) ? keep : [keep])]);
    doomed = fs.readdirSync(dir).filter((name) => !kept.has(name));
  } catch { return Promise.resolve([]); }
  const removeOne = async (name) => {
    for (let i = 0; i < REMOVE_TRIES; i++) {
      if (i > 0) { try { await sleep(REMOVE_RETRY_MS); } catch { /* a failed pause is only a shorter one */ } }
      try {
        try { await fs.promises.rm(path.join(dir, name, PACK_OK), { force: true }); } catch (e) { if (!isGone(e)) throw e; }
        await fs.promises.rm(path.join(dir, name), { recursive: true, force: true });
        return null;
      } catch { /* retry */ }
    }
    return name;
  };
  return Promise.all(doomed.map(removeOne)).then((left) => left.filter(Boolean), () => doomed);
}

module.exports = { writeCurrent, confirmPack, cleanPacks };
