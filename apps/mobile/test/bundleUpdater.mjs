// Bundle the game-side update code into one plain script for the emulator test's stand-in pack.
//   node apps/mobile/test/bundleUpdater.mjs <out.js>
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

const out = process.argv[2];
if (!out) { console.error('usage: node bundleUpdater.mjs <out.js>'); process.exit(2); }
await build({
  entryPoints: [fileURLToPath(new URL('./updaterEntry.ts', import.meta.url))],
  bundle: true, format: 'iife', platform: 'browser', target: 'es2020', outfile: out, logLevel: 'error',
  define: { __PACK_VERSION__: 'window.__PACK_VERSION__' },
});
console.log(`updater bundle -> ${out}`);
