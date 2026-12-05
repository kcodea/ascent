/* eslint-disable @typescript-eslint/no-require-imports */
// SKIN FINISH MAPS (spike): the three pictures a minion skin's finish reads (packages/ui/src/skinFinish).
// Usage: node scripts/skin-finish-maps.cjs <skin art file> <outDir>
//   e.g. node scripts/skin-finish-maps.cjs packages/ui/src/art/skins/skin_sylus_4.webp packages/ui/src/skinFinish/maps
//
// From one piece of art it writes, at the art's own size and layout:
//   <id>-emboss.webp  grey, 128 = flat. Lighter where the surface faces the light (top left), darker where it faces
//                     away. Laid over the art with an `overlay` blend it reads as a pressed, embossed print.
//   <id>-edges.webp   white, alpha = how sharp an edge is there. The gloss band shows through it, so edges catch the
//                     light as the band passes.
//   <id>-shine.webp   white, alpha = how bright the paint is. The foil shows through it when the foil is set to the
//                     highlights only (gold, eyes, glows), never the dark ground.
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const [, , SRC, OUT_DIR] = process.argv;
if (!SRC || !OUT_DIR) { console.error('usage: node scripts/skin-finish-maps.cjs <art> <outDir>'); process.exit(1); }

/** The subject's paint per skin (art file id): hue ranges in degrees, the least saturation and brightness that count,
 *  how wide the gap-closing blur is and where it cuts (0..255). */
const SUBJECT = {
  skin_sylus_4: { hues: [[240, 325], [22, 62]], minSat: 0.3, minVal: 0.22, close: 5, level: 96 }, // purple robe, gold scythe and trim
};

const smooth =(a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

async function luma(src, blur) {
  let img = sharp(src).removeAlpha().greyscale();
  if (blur > 0) img = img.blur(blur);
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}

(async () => {
  const id = path.basename(SRC).replace(/\.[a-z]+$/i, '');
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const fine = await luma(SRC, 0.9);   // letter edges, pixel blocks
  const broad = await luma(SRC, 5);    // whole forms
  const sharpL = await luma(SRC, 0);
  const { w, h } = fine;
  const H = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) H[i] = (0.62 * fine.data[i] + 0.38 * broad.data[i]) / 255;
  const at = (x, y) => H[Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x))];

  const emboss = Buffer.alloc(w * h);
  const edges = Buffer.alloc(w * h * 4);
  const shine = Buffer.alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      // the light sits top left: a slope that rises toward the bottom right faces it
      const lit = (at(x + 1, y + 1) - at(x - 1, y - 1)) * 0.7 + (at(x + 2, y + 2) - at(x - 2, y - 2)) * 0.3;
      emboss[i] = Math.max(0, Math.min(255, Math.round(128 + lit * 420)));
      const gx = at(x + 1, y) - at(x - 1, y), gy = at(x, y + 1) - at(x, y - 1);
      const mag = Math.sqrt(gx * gx + gy * gy);
      edges[i * 4] = 255; edges[i * 4 + 1] = 255; edges[i * 4 + 2] = 255;
      edges[i * 4 + 3] = Math.round(255 * smooth(0.04, 0.22, mag));
      shine[i * 4] = 255; shine[i * 4 + 1] = 255; shine[i * 4 + 2] = 255;
      shine[i * 4 + 3] = Math.round(255 * smooth(0.38, 0.8, sharpL.data[i] / 255));
    }
  }
  await sharp(emboss, { raw: { width: w, height: h, channels: 1 } }).webp({ quality: 82 }).toFile(path.join(OUT_DIR, `${id}-emboss.webp`));
  await sharp(edges, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 80, alphaQuality: 85 }).toFile(path.join(OUT_DIR, `${id}-edges.webp`));
  await sharp(shine, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 80, alphaQuality: 85 }).toFile(path.join(OUT_DIR, `${id}-shine.webp`));
  // SUBJECT / BACKGROUND (v2): white, alpha = the subject (or everything else), so a foil can sit on one and not the
  // other. Read from the art's COLOUR: the hue ranges below are the subject's paint. A rough, per-skin cut; a hand-painted
  // mask (same size) may replace either file.
  const cut = SUBJECT[id];
  const kinds = ['emboss', 'edges', 'shine'];
  if (cut) {
    const { data: rgb } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const raw = Buffer.alloc(w * h);
    for (let i = 0; i < w * h; i++) {
      const r = rgb[i * 3] / 255, g = rgb[i * 3 + 1] / 255, b = rgb[i * 3 + 2] / 255;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      let hue = 0;
      if (d > 0) hue = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      hue *= 60;
      const sat = mx > 0 ? d / mx : 0;
      const inHue = cut.hues.some(([a, z]) => hue >= a && hue <= z);
      raw[i] = inHue && sat >= cut.minSat && mx >= cut.minVal ? 255 : 0;
    }
    // close the gaps (dark outlines, shading) and drop specks: blur wide, threshold, soften the edge
    const closed = await sharp(raw, { raw: { width: w, height: h, channels: 1 } }).blur(cut.close).threshold(cut.level).blur(1.2).extractChannel(0).raw().toBuffer();
    for (const [name, inv] of [['subject', false], ['background', true]]) {
      const out = Buffer.alloc(w * h * 4, 255);
      for (let i = 0; i < w * h; i++) out[i * 4 + 3] = inv ? 255 - closed[i] : closed[i];
      await sharp(out, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 80, alphaQuality: 85 }).toFile(path.join(OUT_DIR, `${id}-${name}.webp`));
      kinds.push(name);
    }
  }
  for (const k of kinds) {
    const f = path.join(OUT_DIR, `${id}-${k}.webp`);
    console.log(f, `${(fs.statSync(f).size / 1024).toFixed(1)} KB`);
  }
})();
