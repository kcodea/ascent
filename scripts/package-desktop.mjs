/**
 * Package the production web build into a runnable Windows .exe — WITHOUT electron-builder.
 *
 * Why not electron-builder: it shells out to `app-builder.exe` (from `app-builder-bin`), which Windows
 * Defender quarantines as a false positive on this machine — the binary is deleted from node_modules within
 * minutes of every install, so the build dies with a spurious `spawn … ENOENT` pointing at a path that did
 * exist. Rather than ask anyone to add AV exclusions, this does the packaging by hand.
 *
 * There is not much to it. Electron ships a prebuilt `electron.exe` that runs whatever app it finds in
 * `resources/app`, so "packaging" is a copy and a rename:
 *
 *   release/ASCENT-win32-x64/
 *     ASCENT.exe            ← node_modules/electron/dist/electron.exe, renamed
 *     …Electron runtime…    ← the rest of node_modules/electron/dist verbatim
 *     resources/app/        ← bundled main.cjs + preload.cjs + icon.png + launcher/ + a minimal package.json (the shell)
 *     resources/dist/       ← apps/web/dist (the game), where main.cjs looks when app.isPackaged
 *
 * The exe's icon + version info ARE stamped, via `rcedit` (the same tool electron-builder uses for it) — see
 * the end of this file. What this does NOT do (deliberately — it's a test harness, not a release pipeline):
 * no installer, no code signing, no auto-update.
 */
import { cp, mkdir, rm, writeFile, rename, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const electronDist = path.join(root, 'node_modules', 'electron', 'dist');
const webDist = path.join(root, 'apps', 'web', 'dist');
const out = path.join(root, 'apps', 'desktop', 'release', 'ASCENT-win32-x64');

const die = (msg) => { console.error(`✗ ${msg}`); process.exit(1); };

if (!existsSync(electronDist)) die(`Electron runtime missing at ${electronDist} — run \`npm install\`.`);
if (!existsSync(path.join(webDist, 'index.html'))) die(`Web build missing at ${webDist} — run \`npm run build:web\`.`);

const version = JSON.parse(await (await import('node:fs/promises')).readFile(path.join(root, 'package.json'), 'utf8')).version;

console.log('• clearing', path.relative(root, out));
await rm(out, { recursive: true, force: true });
await mkdir(out, { recursive: true });

console.log('• copying the Electron runtime');
await cp(electronDist, out, { recursive: true });

// `resources/app` takes precedence over Electron's built-in default_app.asar (the "no app loaded" screen).
// Remove the asar anyway so a mistake here fails loudly instead of silently booting Electron's welcome page.
await rm(path.join(out, 'resources', 'default_app.asar'), { force: true });

console.log('• copying the shell');
const appDir = path.join(out, 'resources', 'app');
await mkdir(appDir, { recursive: true });
// The shell comes from `scripts/bundle-shell.mjs` (esbuild-bundled main.cjs + preload + icon in apps/desktop/build/).
const shellBuild = path.join(root, 'apps', 'desktop', 'build');
if (!existsSync(path.join(shellBuild, 'main.cjs'))) die('Bundled shell missing — run `node scripts/bundle-shell.mjs`.');
for (const f of ['boot.cjs', 'main.cjs', 'packWorker.cjs', 'preload.cjs', 'icon.png']) {
  await cp(path.join(shellBuild, f), path.join(appDir, f));
}
await cp(path.join(shellBuild, 'launcher'), path.join(appDir, 'launcher'), { recursive: true });
await writeFile(
  path.join(appDir, 'package.json'),
  `${JSON.stringify({ name: 'ascent', productName: 'ASCENT', version, main: 'boot.cjs' }, null, 2)}\n`,
);

console.log('• copying the game build');
await cp(webDist, path.join(out, 'resources', 'dist'), { recursive: true });

console.log('• renaming electron.exe → ASCENT.exe');
await rename(path.join(out, 'electron.exe'), path.join(out, 'ASCENT.exe'));

const exe = path.join(out, 'ASCENT.exe');
if (!existsSync(exe)) die('ASCENT.exe was not produced.');

// Stamp the PE resources so Explorer/the taskbar show the game's own icon and details rather than Electron's.
// This is the ONE thing electron-builder did that a copy+rename cannot: the icon a file listing shows lives
// inside the executable, not beside it, and must be an .ico (the .png only ever set the runtime window icon).
// `rcedit` is the same small tool electron-builder shells out to for this — used directly, so none of the rest
// of electron-builder (and its Defender-flagged `app-builder.exe`) is needed.
const rcedit = path.join(root, 'node_modules', 'rcedit', 'bin', 'rcedit-x64.exe');
const ico = path.join(root, 'apps', 'desktop', 'icon.ico');
if (!existsSync(rcedit)) {
  console.warn(`! rcedit missing (${path.relative(root, rcedit)}) — exe built, but it keeps Electron's icon.`);
} else if (!existsSync(ico)) {
  console.warn('! apps/desktop/icon.ico missing — run `node scripts/make-icon.mjs`. Exe keeps the Electron icon.');
} else {
  console.log('• stamping icon + version info into the exe');
  // RETRY: the exe was copied+renamed a moment ago, and Windows Defender scans a fresh 186 MB executable on
  // write — for a few seconds it holds the file, and rcedit's open-for-write fails with no useful message
  // (exit 1, empty stderr; the same command run 30 s later succeeds — hit on the first release:desktop run).
  const stampExe = () => execFileSync(rcedit, [
    exe,
    '--set-icon', ico,
    '--set-file-version', version,
    '--set-product-version', version,
    '--set-version-string', 'ProductName', 'ASCENT',
    '--set-version-string', 'FileDescription', 'ASCENT',
    '--set-version-string', 'CompanyName', 'kcodea',
    '--set-version-string', 'LegalCopyright', '',
    '--set-version-string', 'InternalName', 'ASCENT',
    '--set-version-string', 'OriginalFilename', 'ASCENT.exe',
  ], { stdio: 'inherit' });
  const { setTimeout: sleep } = await import('node:timers/promises');
  for (let attempt = 1; ; attempt++) {
    try { stampExe(); break; } catch (e) {
      if (attempt >= 6) throw e;
      console.warn(`  rcedit failed (attempt ${attempt}/6, likely the AV scan still holds the exe) — retrying in 5 s`);
      await sleep(5000);
    }
  }
}
const { size } = await stat(exe);
console.log(`\n✓ ${path.relative(root, exe)}  (${(size / 1024 / 1024).toFixed(1)} MB exe, runtime alongside it)`);
console.log('  run it directly, or: npm run desktop  (unpackaged, faster iteration)');
