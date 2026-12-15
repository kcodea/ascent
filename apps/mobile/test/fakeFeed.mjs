// A STAND-IN RELEASE FEED for the emulator test (R-MOBILE-SHELL-01). It writes `phone.json` + `ASCENT-phone.zip` into a
// folder, shaped exactly like a real release, with a one-page "game" inside. The page logs `[fake-pack] ...` so the
// test can read what happened from the device log. No real game: this proves the shell's download, checksum, switch
// and rollback, in a few seconds per case.
//
//   node apps/mobile/test/fakeFeed.mjs <outDir> <scenario> [version]      (version defaults to 0.9.1)
//
// With UPDATER_JS set (the file bundleUpdater.mjs writes), a pack that starts also runs the REAL game-side update
// code: it asks the feed, and downloads and switches to a newer pack by itself (R-MOBILE-UPDATE-01).
//
//   good      a pack that starts and says so
//   badsum    the same pack, but phone.json names the wrong checksum: the shell must refuse it
//   store     a pack that needs a newer shell: the shell must not download it
//   silent    a pack that never says it started: the shell must roll it back
//
// Needs the `zip` command (present on the CI runner).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const [outArg, scenario = 'good', versionArg = '0.9.1'] = process.argv.slice(2);
if (!outArg || !['good', 'badsum', 'store', 'silent'].includes(scenario)) {
  console.error('usage: node fakeFeed.mjs <outDir> good|badsum|store|silent');
  process.exit(2);
}
const out = resolve(outArg);
const VERSION = versionArg; // below the app's own 1.0.0, like the real game's 0.2.x: 9.9.x hid a refusal of every real pack (2026-12-15)
if (!/^\d+\.\d+\.\d+$/.test(VERSION)) throw new Error('version must be x.y.z');
const updater = process.env.UPDATER_JS ? readFileSync(process.env.UPDATER_JS, 'utf8') : null;
const RUNTIME = Number(/MOBILE_RUNTIME = (\d+)/.exec(readFileSync(new URL('../mobileRuntime.ts', import.meta.url), 'utf8'))?.[1]);
if (!Number.isInteger(RUNTIME)) throw new Error('could not read MOBILE_RUNTIME');

rmSync(out, { recursive: true, force: true });
const stage = join(out, 'stage');
mkdirSync(stage, { recursive: true });
const confirm = scenario === 'silent'
  ? "console.log('[fake-pack] silent " + VERSION + "');"
  : updater
    ? "window.__PACK_VERSION__ = '" + VERSION + "';</script><script>" + updater.replace(/<\/script/gi, '<\\/script')
    : "window.Capacitor.Plugins.CapacitorUpdater.notifyAppReady().then(function () { console.log('[fake-pack] ready " + VERSION + " ' + location.origin); }, function (e) { console.log('[fake-pack] ready-failed ' + e); });";
writeFileSync(join(stage, 'index.html'), `<!doctype html><meta charset="utf-8"><title>fake pack</title><body style="background:#123;color:#fff;font:24px sans-serif">fake pack ${VERSION} (${scenario})<script>${confirm}</script>`);

const zip = join(out, 'ASCENT-phone.zip');
execFileSync('zip', ['-q', '-r', zip, '.'], { cwd: stage });
rmSync(stage, { recursive: true, force: true });
const sha256 = createHash('sha256').update(readFileSync(zip)).digest('hex');
const manifest = {
  version: VERSION,
  runtime: scenario === 'store' ? RUNTIME + 1 : RUNTIME,
  file: 'ASCENT-phone.zip',
  size: statSync(zip).size,
  sha256: scenario === 'badsum' ? '0'.repeat(64) : sha256,
};
writeFileSync(join(out, 'phone.json'), JSON.stringify(manifest));
console.log(`fake feed (${scenario}) at ${out}: ${JSON.stringify(manifest)}`);
