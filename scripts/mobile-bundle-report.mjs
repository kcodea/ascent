// SPIKE (docs/superpowers/plans/2026-12-10-mobile-apps.md, Phase 1 item 1): how big is the bundle a phone needs?
//
//   node scripts/mobile-bundle-report.mjs <dist>           report only
//   node scripts/mobile-bundle-report.mjs <dist> --strip   also DELETE every original that has a phone copy
//
// A production build writes a downscaled phone copy next to each big image (apps/web/phoneArtPlugin.ts):
//   assets/x-HASH.webp  ->  assets/m1/x-HASH.webp        frames/y.webp  ->  m1/frames/y.webp
// A phone asks for the copy, so in a phone-only bundle the original is dead weight. Prints Markdown.
import { readdirSync, statSync, rmSync } from 'node:fs';
import path from 'node:path';

const dist = path.resolve(process.argv[2] ?? 'apps/web/dist');
const strip = process.argv.includes('--strip');

/** Every file under `dir`, as dist-relative forward-slash paths with sizes. */
function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push({ rel: path.relative(dist, p).split(path.sep).join('/'), size: statSync(p).size });
  }
  return out;
}

const mb = (n) => (n / 1048576).toFixed(1) + ' MB';
const files = walk(dist);
const byRel = new Map(files.map((f) => [f.rel, f]));

/** The original a phone copy replaces, or null when `rel` is not a phone copy. */
function originalOf(rel) {
  if (rel.startsWith('assets/m1/')) return 'assets/' + rel.slice('assets/m1/'.length);
  if (rel.startsWith('m1/')) return rel.slice('m1/'.length);
  return null;
}

const replaced = [];
for (const f of files) {
  const o = originalOf(f.rel);
  if (o && byRel.has(o)) replaced.push(byRel.get(o));
}
const replacedSet = new Set(replaced.map((f) => f.rel));

const total = files.reduce((s, f) => s + f.size, 0);
const dead = replaced.reduce((s, f) => s + f.size, 0);

const groups = new Map();
for (const f of files) {
  if (replacedSet.has(f.rel)) continue;
  const ext = path.extname(f.rel).toLowerCase() || '(none)';
  const g = groups.get(ext) ?? { n: 0, size: 0 };
  g.n += 1; g.size += f.size;
  groups.set(ext, g);
}

console.log(`### Phone bundle (${strip ? 'stripped' : 'report only'})`);
console.log('');
console.log('| | Files | Size |');
console.log('|---|---|---|');
console.log(`| Full web build | ${files.length} | ${mb(total)} |`);
console.log(`| Originals a phone never asks for | ${replaced.length} | ${mb(dead)} |`);
console.log(`| **Phone-only bundle** | ${files.length - replaced.length} | **${mb(total - dead)}** |`);
console.log('');
console.log('| Type (phone-only bundle) | Files | Size |');
console.log('|---|---|---|');
for (const [ext, g] of [...groups].sort((a, b) => b[1].size - a[1].size).slice(0, 10)) {
  console.log(`| ${ext} | ${g.n} | ${mb(g.size)} |`);
}
console.log('');

if (strip) {
  for (const f of replaced) rmSync(path.join(dist, f.rel));
  console.log(`Deleted ${replaced.length} originals.`);
  console.log('');
}
