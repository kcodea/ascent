/**
 * Bundle the desktop shell into apps/desktop/build/ — the single input both packagers consume.
 *
 *   node scripts/bundle-shell.mjs
 *     → apps/desktop/build/main.cjs      (esbuild bundle of apps/desktop/main.cjs; `electron` stays external)
 *     → apps/desktop/build/preload.cjs   (copied verbatim — it runs sandboxed and cannot be bundled with deps)
 *     → apps/desktop/build/icon.png      (the runtime window icon)
 *     → apps/desktop/build/launcher/     (the launcher page: launcher.html / .css / .js, render.js, launch.js,
 *                                         launcherPreload.cjs, sound.js, and its art/, audio/ and fonts/ folders; plain files the
 *                                         launcher window loads as is)
 *     → apps/desktop/build/package.json  (name / productName / version / main, so electron-builder reads the app dir)
 *
 * Why bundle: the packaged app has no node_modules next to main.cjs, so any npm dependency the shell imports
 * (e.g. electron-updater) has to be inlined. `scripts/package-desktop.mjs` (local zip) and electron-builder
 * (CI installer, apps/desktop/electron-builder.json → directories.app = build) both read this folder.
 */
import { build } from 'esbuild';
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const desktop = path.join(root, 'apps', 'desktop');
const out = path.join(desktop, 'build');

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

// Three entries, same options: boot.cjs (the app's entry, tiny), main.cjs (the shell it starts) and packWorker.cjs
// (the utility process that downloads and unpacks a game pack; yauzl is inlined into it).
for (const name of ['boot.cjs', 'main.cjs', 'packWorker.cjs']) {
  await build({
    entryPoints: [path.join(desktop, name)],
    outfile: path.join(out, name),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['electron'],
    logLevel: 'info',
  });
}

for (const f of ['preload.cjs', 'icon.png']) copyFileSync(path.join(desktop, f), path.join(out, f));

// The launcher page. Named file by file (its tests and the .cjs logic the shell bundles stay out), plus its folders.
const launcherSrc = path.join(desktop, 'launcher');
const launcherOut = path.join(out, 'launcher');
mkdirSync(launcherOut, { recursive: true });
for (const f of ['launcher.html', 'launcher.css', 'launcher.js', 'render.js', 'launch.js', 'sound.js', 'launcherPreload.cjs']) {
  copyFileSync(path.join(launcherSrc, f), path.join(launcherOut, f));
}
for (const dir of ['art', 'audio', 'fonts']) cpSync(path.join(launcherSrc, dir), path.join(launcherOut, dir), { recursive: true });

const version = JSON.parse(readFileSync(path.join(desktop, 'package.json'), 'utf8')).version;
writeFileSync(
  path.join(out, 'package.json'),
  `${JSON.stringify({ name: 'ascent', productName: 'ASCENT', version, description: 'ASCENT', main: 'boot.cjs', author: 'kcodea' }, null, 2)}\n`,
);
console.log(`✓ shell bundled → ${path.relative(root, out)} (v${version})`);
