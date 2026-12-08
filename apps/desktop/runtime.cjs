/**
 * The runtime generation: the contract between the installed shell (Electron, boot file, installer) and a game pack.
 * A pack runs only on the runtime it was built for. Bump RUNTIME (here and in runtime.lock.json) whenever something
 * only the installer can change changes: the Electron version or the installer-only inputs hashed below.
 */
const crypto = require('node:crypto');
const path = require('node:path');

const RUNTIME = 1;

/** The installer-only files, in hash order (relative to apps/desktop). */
const INSTALLER_INPUTS = ['electron-builder.json', 'boot.cjs', 'icon.ico', 'installer.nsh'];

/** sha256 hex over the bytes of the installer-only inputs, in order. A file that does not exist (yet) adds nothing. */
function hashInstallerInputs(fs, desktopDir) {
  const h = crypto.createHash('sha256');
  for (const name of INSTALLER_INPUTS) {
    const file = path.join(desktopDir, name);
    if (fs.existsSync(file)) h.update(fs.readFileSync(file));
  }
  return h.digest('hex');
}

module.exports = { RUNTIME, INSTALLER_INPUTS, hashInstallerInputs };
