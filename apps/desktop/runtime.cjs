/**
 * The runtime generation: the contract between the installed shell (Electron, boot file, installer) and a game pack.
 * A pack runs only on the runtime it was built for. Bump RUNTIME (here and in runtime.lock.json) whenever something
 * only the installer can change changes: the Electron version or the installer-only inputs hashed below.
 */
const crypto = require('node:crypto');
const path = require('node:path');

const RUNTIME = 1;

/**
 * The installer-only files, in hash order (relative to apps/desktop): the installer config and icon, and boot.cjs with
 * every local file it bundles (an installed boot never changes, so its logic is installer-only too; runtime.test.ts
 * fails when boot comes to require a file missing here). Shell-only pack code lives in packShell.cjs, outside the lock.
 */
const INSTALLER_INPUTS = [
  'electron-builder.json', 'boot.cjs', 'icon.ico', 'installer.nsh',
  'bootChoice.cjs', 'packs.cjs', 'semver.cjs', 'updateGate.cjs', 'runtime.cjs',
];

/** The installer-only inputs hashed as raw bytes; every other one is text. */
const BINARY_INPUTS = new Set(['icon.ico']);

/**
 * sha256 hex over the installer-only inputs, in order. A file that does not exist (yet) adds nothing. Text inputs are
 * hashed with CRLF read as LF: git stores them LF and a Windows checkout may hold CRLF, and both must give one hash.
 */
function hashInstallerInputs(fs, desktopDir) {
  const h = crypto.createHash('sha256');
  for (const name of INSTALLER_INPUTS) {
    const file = path.join(desktopDir, name);
    if (!fs.existsSync(file)) continue;
    const bytes = fs.readFileSync(file);
    h.update(BINARY_INPUTS.has(name) ? bytes : Buffer.from(bytes.toString('utf8').replace(/\r\n/g, '\n'), 'utf8'));
  }
  return h.digest('hex');
}

module.exports = { RUNTIME, INSTALLER_INPUTS, hashInstallerInputs };
