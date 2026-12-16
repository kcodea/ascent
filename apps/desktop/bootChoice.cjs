/**
 * What boot.cjs starts: a usable game pack from the packs folder, or the files built into the installed app.
 * All the decision logic lives here (testable without Electron); boot.cjs only wires it to the app.
 *
 * A pack is used only when updates are allowed at all (`updatesAllowed`) and a packs folder exists; otherwise the
 * choice carries `packsDir: null`, so nothing downstream (markStarted, the updater) touches the packs folder. Choosing a
 * pack counts the start in boot.json first: a pack that cannot be counted is not run (the crash-loop guard must never be
 * silently off), and one whose count passes MAX_STARTS without ever being cleared is retired. A pack that never loaded
 * the game is retired with a skip (it is broken); one that loaded it before (`pack-ran.json`) is retired without one and
 * stops being trusted, so the updater downloads and verifies it afresh (a few unlucky starts never cost the newest version).
 *
 * BOOT CODE: bundled into the installed boot file; a change here needs a RUNTIME bump (runtime.cjs hashes it).
 */
const path = require('node:path');
const { isNewer } = require('./semver.cjs');
const { updatesAllowed } = require('./updateGate.cjs');
const { RUNTIME } = require('./runtime.cjs');
const { MAX_STARTS, packsDir, usablePack, countStart, packConfirmed, retirePack, retireConfirmedPack } = require('./packs.cjs');

/**
 * @param {object} o
 * @param {{ isPackaged: boolean, getVersion(): string }} o.app
 * @param {boolean} o.hasLock whether this process holds the single-instance lock (only the holder counts a start)
 * @returns {{ version: string, distDir: string, shellDir: string, runtime: number, builtIn: boolean, packsDir: string | null }}
 */
function chooseBoot({ fs, env, app, resourcesPath, builtInShellDir, userData, hasLock }) {
  const builtIn = {
    version: app.getVersion(),
    distDir: app.isPackaged ? path.join(resourcesPath, 'dist') : path.join(builtInShellDir, '..', 'web', 'dist'),
    shellDir: builtInShellDir,
    runtime: RUNTIME,
    builtIn: true,
    packsDir: null,
  };
  const hasUpdateConfig = !!resourcesPath && fs.existsSync(path.join(resourcesPath, 'app-update.yml'));
  if (!updatesAllowed({ isPackaged: app.isPackaged, env, hasUpdateConfig })) return builtIn;
  // Only now: looking for the folder may create it, and a launch that cannot use packs must leave nothing behind.
  const dir = packsDir(env, { fs, installDir: path.dirname(resourcesPath) });
  if (!dir) return builtIn;
  builtIn.packsDir = dir;

  const pack = usablePack({ fs, dir, builtInVersion: app.getVersion(), runtime: RUNTIME, isNewer, userData });
  if (!pack) return builtIn;

  if (hasLock) {
    const starts = countStart(fs, dir, pack.version);
    if (starts === null) return builtIn;
    if (starts > MAX_STARTS) {
      if (packConfirmed(fs, pack.root)) retireConfirmedPack({ fs, dir, version: pack.version });
      else retirePack({ fs, dir, version: pack.version, userData });
      return builtIn;
    }
  }
  return {
    version: pack.version,
    distDir: path.join(pack.root, 'dist'),
    shellDir: path.join(pack.root, 'shell'),
    runtime: RUNTIME,
    builtIn: false,
    packsDir: dir,
  };
}

module.exports = { chooseBoot };
