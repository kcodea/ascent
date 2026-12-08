/**
 * The app's entry (package.json main). A small file on purpose: it picks the game pack to run, or the files built
 * into the installed app, and starts that shell's main.cjs. All the decisions live in bootChoice.cjs; this is wiring.
 * Boot must never be the reason the app cannot start: any unexpected error in the pack logic starts the built-in shell.
 */
const fs = require('node:fs');
const path = require('node:path');
const { app } = require('electron');
const { chooseBoot } = require('./bootChoice.cjs');
const { retirePack } = require('./packs.cjs');

const smoke = process.env.ASCENT_SMOKE === '1' || process.env.ASCENT_SMOKE === 'launcher';
// Smoke runs skip the lock (as main.cjs does) so a game the developer has open cannot make the self-check exit early.
const hasLock = smoke || app.requestSingleInstanceLock();
if (!hasLock) {
  app.exit(0);
} else {
  start();
}

function start() {
  const common = { fs, env: process.env, app, resourcesPath: process.resourcesPath, builtInShellDir: __dirname, hasLock: true };
  let choice;
  try {
    choice = chooseBoot({ ...common, userData: app.getPath('userData') });
  } catch {
    choice = null;
  }
  if (choice && !choice.builtIn) {
    globalThis.__ascentBoot = choice;
    try { app.setVersion(choice.version); } catch { /* the version label only: never a reason to retire a pack */ }
    try {
      require(path.join(choice.shellDir, 'main.cjs'));
      return;
    } catch (e) {
      // main.cjs has top-level side effects, so never fall back in-process: retire the pack and start over.
      // Keep what went wrong first (best effort), so the failure is not lost with the pack.
      try {
        fs.writeFileSync(path.join(app.getPath('userData'), 'boot-error.json'), JSON.stringify({
          version: choice.version, message: String(e?.message ?? e), stack: String(e?.stack ?? ''), at: new Date().toISOString(),
        }));
      } catch { /* best effort */ }
      try { retirePack({ fs, dir: choice.packsDir, version: choice.version, userData: app.getPath('userData') }); } catch { /* relaunch anyway */ }
      app.relaunch();
      app.exit(0);
      return;
    }
  }
  if (!choice) {
    // Boot's own choice logic failed: the built-in shell is always safe to start.
    choice = {
      version: app.getVersion(), distDir: path.join(process.resourcesPath, 'dist'), shellDir: __dirname, runtime: null, builtIn: true, packsDir: null,
    };
  }
  globalThis.__ascentBoot = choice;
  require(path.join(__dirname, 'main.cjs'));
}
