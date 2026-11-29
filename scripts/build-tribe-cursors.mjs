// Build the Reactive Cursor's tribe cursors (R-CURSOR-REACTIVE-01) from the owner's painted pointers.
//
//   node scripts/build-tribe-cursors.mjs [--src "<folder>"] [--size 40] [--alpha 48] [--only dragon,dwarf]
//
// Reads `<src>/<tribe> pointer.png` (default: the owner's Reference Art folder), and for each tribe:
//  1. clears near-transparent pixels (alpha < --alpha): the background removal left a faint coloured fringe that would
//     read as a halo round the cursor;
//  2. trims to the art and fits it into a --size square (1x) and a 2x square, transparent padding, art top-left aligned
//     so the tip stays near the corner;
//  3. finds the HOTSPOT: the opaque pixel (alpha >= 128) nearest the top-left corner (min x + y) of the 1x image, i.e.
//     the fingertip / claw / mug rim, in CSS px.
// Writes apps/web/public/cursors/tribes/<tribe>.png + <tribe>@2x.png and packages/ui/src/reactiveCursor/tribeCursorArt.json
// ({ tribe: [x, y] }). reactiveCursor.test.ts checks every tribe in the JSON has both files.
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const SRC = arg('src', 'C:/Users/micha/Desktop/Reference Art');
const SIZE = Number(arg('size', '40'));
const ALPHA_MIN = Number(arg('alpha', '48'));
const TRIBES = ['beast', 'undead', 'mech', 'dragon', 'demon', 'kobold', 'dwarf', 'celestial', 'spirit'];
const only = arg('only', '') ? arg('only', '').split(',') : TRIBES;
const OUT = 'apps/web/public/cursors/tribes';
const JSON_OUT = 'packages/ui/src/reactiveCursor/tribeCursorArt.json';
mkdirSync(OUT, { recursive: true });
const hotspots = existsSync(JSON_OUT) ? JSON.parse(readFileSync(JSON_OUT, 'utf8')) : {};

for (const tribe of only) {
  const file = `${SRC}/${tribe} pointer.png`;
  if (!existsSync(file)) { console.log(`skip ${tribe}: no ${file}`); continue; }
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let cleared = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0 && data[i] < ALPHA_MIN) { data[i] = 0; cleared++; }
  const clean = sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png();
  const trimmed = await sharp(await clean.toBuffer()).trim({ threshold: 1 }).png().toBuffer();
  const fit = (px) => sharp(trimmed)
    .resize(px, px, { fit: 'contain', position: 'northwest', background: { r: 0, g: 0, b: 0, alpha: 0 }, kernel: 'lanczos3' })
    .png({ compressionLevel: 9 });
  await fit(SIZE).toFile(`${OUT}/${tribe}.png`);
  await fit(SIZE * 2).toFile(`${OUT}/${tribe}@2x.png`);
  const small = await sharp(`${OUT}/${tribe}.png`).raw().toBuffer({ resolveWithObject: true });
  let best = null;
  for (let y = 0; y < small.info.height; y++) for (let x = 0; x < small.info.width; x++) {
    if (small.data[(y * small.info.width + x) * 4 + 3] < 128) continue;
    if (!best || x + y < best[0] + best[1]) best = [x, y];
  }
  hotspots[tribe] = best ?? [0, 0];
  console.log(`${tribe}: cleared ${cleared} fringe px, hotspot ${hotspots[tribe].join(',')}`);
}
const sorted = Object.fromEntries(TRIBES.filter((t) => hotspots[t]).map((t) => [t, hotspots[t]]));
writeFileSync(JSON_OUT, `${JSON.stringify(sorted, null, 2)}\n`);
