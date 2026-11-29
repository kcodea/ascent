// Build the Reactive Cursor's tribe cursors (R-CURSOR-REACTIVE-01) from the owner's painted pointers.
//
//   node scripts/build-tribe-cursors.mjs [--src "<folder>"] [--size 46] [--glow 2.5] [--blur 2.5] [--alpha 48] [--only dragon,dwarf]
//
// Reads `<src>/<tribe> pointer.png` (default: the owner's Reference Art folder), and for each tribe:
//  1. clears near-transparent pixels (alpha < --alpha): the background removal left a faint coloured fringe that would
//     read as a halo round the cursor;
//  2. trims to the art and fits it into a --size square (1x) and a 2x square, transparent padding, art top-left aligned
//     so the tip stays near the corner;
//  3. bakes a soft glow round it in the tribe's colour (--glow strength, --blur sigma; --glow 0 for none), padding
//     the canvas so the blur is not clipped;
//  4. places the HOTSPOT (the click point, in CSS px of the 1x image): the owner's pick in OWNER_HOTSPOTS when the tribe
//     has one, else the opaque pixel (alpha >= 128) nearest the top-left corner of the art (the tip).
// Writes apps/web/public/cursors/tribes/<tribe>.png + <tribe>@2x.png and packages/ui/src/reactiveCursor/tribeCursorArt.json
// ({ tribe: [x, y] }). reactiveCursor.test.ts checks every tribe in the JSON has both files.
import sharp from 'sharp';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const SRC = arg('src', 'C:/Users/micha/Desktop/Reference Art');
const SIZE = Number(arg('size', '46'));
// A glow in the tribe's colour, baked into the PNG (a CSS cursor cannot take a filter): strength (0 = none; above 1 the
// blurred halo's alpha is multiplied up, so it reaches further and reads brighter; owner 2026-11-28: "make the glow
// stronger") and blur
// sigma in 1x px. The colour is the tribe's shipped `--t-<tribe>` token in styles.css, so it matches the cards.
const GLOW = Number(arg('glow', '2.5'));
const GLOW_BLUR = Number(arg('blur', '2.5'));
const PAD = GLOW > 0 ? Math.ceil(GLOW_BLUR * 2.5) : 0; // room for the glow on every side
const CANVAS = SIZE + PAD * 2;
const STYLES = readFileSync('packages/ui/src/styles.css', 'utf8');
const tribeRgb = (t) => {
  const m = STYLES.match(new RegExp(`--t-${t}:[ \\t]*#([0-9a-fA-F]{6})`));
  if (!m) throw new Error(`no --t-${t} colour in styles.css`);
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const ALPHA_MIN = Number(arg('alpha', '48'));
const TRIBES = ['beast', 'undead', 'mech', 'dragon', 'demon', 'kobold', 'dwarf', 'celestial', 'spirit'];
const only = arg('only', '') ? arg('only', '').split(',') : TRIBES;
const OUT = 'apps/web/public/cursors/tribes';
const JSON_OUT = 'packages/ui/src/reactiveCursor/tribeCursorArt.json';
mkdirSync(OUT, { recursive: true });
// The owner's click points (2026-11-28, marked on a preview: "make the click point here"), as fractions of the trimmed
// art's square, so they survive a --size or --glow change.
const OWNER_HOTSPOTS = {
  beast: [0.218, 0.174], undead: [0.188, 0.127], mech: [0.156, 0.107], dragon: [0.209, 0.129], demon: [0.186, 0.094],
  kobold: [0.283, 0.162], dwarf: [0.165, 0.166], celestial: [0.209, 0.157], spirit: [0.18, 0.141],
};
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
  // The art at 1x (hotspot source) and the padded, shadowed cursor images at 1x and 2x.
  const art1 = await fit(SIZE).raw().toBuffer({ resolveWithObject: true });
  for (const k of [1, 2]) {
    const art = k === 1 ? art1 : await fit(SIZE * 2).raw().toBuffer({ resolveWithObject: true });
    const W = CANVAS * k;
    const layers = [];
    if (GLOW > 0) {
      const [r, g, b] = tribeRgb(tribe);
      const sh = Buffer.alloc(art.data.length);
      for (let i = 0; i < sh.length; i += 4) { sh[i] = r; sh[i + 1] = g; sh[i + 2] = b; sh[i + 3] = art.data[i + 3]; }
      const shadow = await sharp({ create: { width: W, height: W, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
        .composite([{ input: sh, raw: art.info, left: PAD * k, top: PAD * k }])
        .png().toBuffer();
      const halo = await sharp(shadow).blur(GLOW_BLUR * k).raw().toBuffer({ resolveWithObject: true });
      for (let i = 3; i < halo.data.length; i += 4) halo.data[i] = Math.min(255, Math.round(halo.data[i] * GLOW));
      layers.push({ input: halo.data, raw: halo.info, left: 0, top: 0 });
    }
    layers.push({ input: art.data, raw: art.info, left: PAD * k, top: PAD * k });
    await sharp({ create: { width: W, height: W, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
      .composite(layers).png({ compressionLevel: 9 })
      .toFile(`${OUT}/${tribe}${k === 2 ? '@2x' : ''}.png`);
  }
  const small = art1;
  let best = null;
  for (let y = 0; y < small.info.height; y++) for (let x = 0; x < small.info.width; x++) {
    if (small.data[(y * small.info.width + x) * 4 + 3] < 128) continue;
    if (!best || x + y < best[0] + best[1]) best = [x, y];
  }
  const pick = OWNER_HOTSPOTS[tribe];
  if (pick) best = [Math.round(pick[0] * SIZE), Math.round(pick[1] * SIZE)];
  if (best) best = [best[0] + PAD, best[1] + PAD];
  hotspots[tribe] = best ?? [0, 0];
  console.log(`${tribe}: cleared ${cleared} fringe px, hotspot ${hotspots[tribe].join(',')}`);
}
const sorted = Object.fromEntries(TRIBES.filter((t) => hotspots[t]).map((t) => [t, hotspots[t]]));
writeFileSync(JSON_OUT, `${JSON.stringify(sorted, null, 2)}\n`);
