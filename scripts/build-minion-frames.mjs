#!/usr/bin/env node
/**
 * BUILD THE MINION FRAMES from their layered source art (owner 2026-11-30: "we are going to replace the existing
 * minion frames and their gemstones with new ones. i have the art in layers").
 *
 *   npm run frames:build
 *
 * Reads   assets-src/minion-frames/<set>/ring.png, main-<colour>.png, side-<colour>.png, and shadow.png
 *         packages/ui/src/minionFrame/minionFrames.json   (canvas, gem colour per tribe, pairings, gem nudges)
 * Writes  apps/web/public/frames/minion/<set>-<tribe>.webp            ring + three gems of that tribe's colour
 *         apps/web/public/frames/minion/<set>-<tribe>-<tribe2>.webp   main gem = tribe, side gems = tribe2
 *         apps/web/public/frames/minion/shadow-<set>.webp             the inner shadow, its own layer in the game
 *         apps/web/public/frames/minion/outline.webp                  ring + gems silhouette (glow rim / tint mask)
 *         packages/ui/src/minionFrame/minionFrame.measured.json       the numbers styles.css uses
 *         tmp-frames-preview/minion-frames.png                        the review sheet (never shipped or committed)
 *
 * Every output sits on one shared canvas with the centre of the ring's opening on (canvas.cx, canvas.cy), so every
 * set shares one set of stylesheet numbers. Re-running is safe and repeatable: nudge a number in the JSON, run again.
 * The shadow is NOT baked into the frame images: glows are cast from the frame image's own alpha, so a baked shadow
 * would glow too (see docs/superpowers/specs/2026-11-30-minion-frames-gems-design.md).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets-src/minion-frames');
const OUT = join(root, 'apps/web/public/frames/minion');
const CFG_DIR = join(root, 'packages/ui/src/minionFrame');
const PREVIEW_DIR = join(root, 'tmp-frames-preview');
const PREVIEW_ART = join(root, 'apps/web/public/fx/preview-art.webp');
const cfg = JSON.parse(readFileSync(join(CFG_DIR, 'minionFrames.json'), 'utf8'));
const { w: CW, h: CH, cx: CX, cy: CY } = cfg.canvas;
const SETS = Object.keys(cfg.sets);
const TRIBES = Object.keys(cfg.gemColour);
const WEBP = { quality: 90, alphaQuality: 100 };
/** A pixel counts as part of the art above this alpha. */
const SOLID = 128;
/** The OLD oval's ring width (gems excluded) as a fraction of its 1059px canvas: 990px, measured once from
 *  oval-neutral.webp before that file was retired. The new ring is fitted to the same width on the card. */
const OLD_RING_W = 990 / 1059;
/** Where the old ring's bottom rim sat below the frame's anchor line, in `--sh` units (from the old frame's
 *  constants: 1405/1059 x 1.481 - 1.126). The new ring's bottom rim lands on the same line, so `--frameY` and every
 *  rule that reads it (tier plaque, Ward shell, Immune shield) keep their meaning and their values. */
const OLD_BOTTOM = 0.8389;

const fail = (msg) => { console.error(`frames:build FAILED: ${msg}`); process.exit(1); };
const raw = async (file) => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const fromRaw = (img) => sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } });

/** Connected regions (4-neighbour) of pixels where `pred(alpha)` holds, biggest first. */
function regions(img, pred) {
  const { data, w, h } = img;
  const lab = new Int32Array(w * h).fill(-1);
  const out = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (lab[s] !== -1 || !pred(data[s * 4 + 3])) continue;
    const r = { id: out.length, n: 0, x0: w, y0: h, x1: -1, y1: -1, border: false };
    lab[s] = r.id; stack.push(s);
    while (stack.length) {
      const p = stack.pop();
      const x = p % w, y = (p - x) / w;
      r.n++;
      if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x;
      if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) r.border = true;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q >= 0 && lab[q] === -1 && pred(data[q * 4 + 3])) { lab[q] = r.id; stack.push(q); }
      }
    }
    out.push(r);
  }
  return { list: out.sort((a, b) => b.n - a.n), lab };
}

/** Drop stray specks and smudges, make the ring fully solid, and measure it. */
async function cleanRing(set) {
  const img = await raw(join(SRC, set, 'ring.png'));
  const { data, w, h } = img;
  const solid = regions(img, (a) => a > SOLID);
  const ring = solid.list[0];
  const solidTotal = solid.list.reduce((s, r) => s + r.n, 0);
  if (ring.n < solidTotal * 0.99) fail(`${set}: cleaning would drop ${solidTotal - ring.n} solid pixels (over 1% of the ring)`);
  // keep = the ring grown by 2px, so its soft antialiased edge survives and nothing further out does
  const keep = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) if (solid.lab[p] === ring.id) keep[p] = 1;
  for (let pass = 0; pass < 2; pass++) {
    const prev = keep.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (prev[p]) continue;
      if ((x > 0 && prev[p - 1]) || (x < w - 1 && prev[p + 1]) || (y > 0 && prev[p - w]) || (y < h - 1 && prev[p + w])) keep[p] = 1;
    }
  }
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (!keep[p]) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; } else if (data[i + 3] >= 250) data[i + 3] = 255;
  }
  const opening = regions(img, (a) => a <= SOLID).list.find((r) => !r.border);
  if (!opening) fail(`${set}: the ring has no enclosed opening`);
  /** First and last solid x on a row, and where the opening starts and ends on it. */
  const row = (y) => {
    let o0 = -1, o1 = -1, i0 = -1, i1 = -1;
    for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > SOLID) { if (o0 < 0) o0 = x; o1 = x; }
    for (let x = o0; x <= o1; x++) if (data[(y * w + x) * 4 + 3] <= SOLID) { if (i0 < 0) i0 = x; i1 = x; }
    return { o0, o1, i0, i1 };
  };
  let maxW = 0;
  for (let y = ring.y0; y <= ring.y1; y++) { const r = row(y); maxW = Math.max(maxW, r.o1 - r.o0 + 1); }
  return { img, ring, opening, row, maxW };
}

/** The canvas position of a point given in the ring image's own pixels. */
const place = (c) => {
  const ox = Math.round(CX - (c.opening.x0 + c.opening.x1 + 1) / 2);
  const oy = Math.round(CY - (c.opening.y0 + c.opening.y1 + 1) / 2);
  return { ox, oy };
};

async function gemLayer(file, cxPx, cyPx, scale, what) {
  const meta = await sharp(file).metadata();
  const gw = Math.round(meta.width * scale), gh = Math.round(meta.height * scale);
  const left = Math.round(cxPx - gw / 2), top = Math.round(cyPx - gh / 2);
  if (left < 0 || top < 0 || left + gw > CW || top + gh > CH) fail(`${what} falls outside the ${CW}x${CH} canvas (left ${left}, top ${top}, ${gw}x${gh})`);
  const input = scale === 1 ? await sharp(file).png().toBuffer() : await sharp(file).resize(gw, gh).png().toBuffer();
  return { input, left, top };
}

const blank = () => sharp({ create: { width: CW, height: CH, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });

mkdirSync(OUT, { recursive: true });
mkdirSync(PREVIEW_DIR, { recursive: true });

const built = []; // { set, name, label, file }
let measured = null;
const openings = []; // every set's opening, canvas pixels
for (const set of SETS) {
  const c = await cleanRing(set);
  const { ox, oy } = place(c);
  const knobs = cfg.sets[set];
  // the ring, cropped to its own box so nothing hangs off the canvas
  const ringBuf = await fromRaw(c.img).extract({ left: c.ring.x0, top: c.ring.y0, width: c.ring.x1 - c.ring.x0 + 1, height: c.ring.y1 - c.ring.y0 + 1 }).png().toBuffer();
  const ringLayer = { input: ringBuf, left: ox + c.ring.x0, top: oy + c.ring.y0 };
  // gem centres, canvas pixels
  const ringCx = (c.ring.x0 + c.ring.x1 + 1) / 2;
  const mainX = ox + ringCx + knobs.mainGem.dx;
  const mainY = oy + (c.ring.y0 + c.opening.y0) / 2 + knobs.mainGem.dy;
  const sideRow = Math.round(c.ring.y0 + knobs.sideGem.at * (c.ring.y1 - c.ring.y0 + 1));
  const r = c.row(sideRow);
  const sideY = oy + sideRow + knobs.sideGem.dy;
  const leftX = ox + (r.o0 + r.i0) / 2 - knobs.sideGem.dx;
  const rightX = ox + (r.i1 + 1 + r.o1 + 1) / 2 + knobs.sideGem.dx;

  const compose = async (name, mainTribe, sideTribe, label) => {
    const mainFile = join(SRC, set, `main-${cfg.gemColour[mainTribe]}.png`);
    const sideFile = join(SRC, set, `side-${cfg.gemColour[sideTribe]}.png`);
    const layers = [
      ringLayer,
      await gemLayer(mainFile, mainX, mainY, knobs.mainGem.scale, `${set} main gem`),
      await gemLayer(sideFile, leftX, sideY, knobs.sideGem.scale, `${set} left side gem`),
      await gemLayer(sideFile, rightX, sideY, knobs.sideGem.scale, `${set} right side gem`),
    ];
    const file = join(OUT, `${set}-${name}.webp`);
    await blank().composite(layers).webp(WEBP).toFile(file);
    built.push({ set, name, label, file });
  };
  for (const t of TRIBES) await compose(t, t, t, `${set} ${t}`);
  for (const [a, b] of cfg.pairs) await compose(`${a}-${b}`, a, b, `${set} ${a} / ${b}`);

  openings.push({ w: c.opening.x1 - c.opening.x0 + 1, h: c.opening.y1 - c.opening.y0 + 1 });
  if (set === SETS[0]) {
    const yb = oy + c.ring.y1 + 1;
    const frameW = 1.481 * OLD_RING_W * CW / c.maxW;
    const r4 = (n) => Math.round(n * 10000) / 10000;
    measured = {
      aspect: `${CW} / ${CH}`,
      frameW: r4(frameW),
      frameLeft: r4(frameW * CX / CW),
      frameTop: r4((yb / CW) * frameW - OLD_BOTTOM),
      // the opening's centre, in --sh units below the frame's anchor line (add --frameY for the on-card offset)
      openCy: r4(OLD_BOTTOM - ((yb - CY) / CW) * frameW),
    };
    measured.scale = frameW / CW; // filled in below with the widest / tallest opening across sets
  }
  console.log(`${set}: ring ${c.ring.x1 - c.ring.x0 + 1}x${c.ring.y1 - c.ring.y0 + 1}, opening ${c.opening.x1 - c.opening.x0 + 1}x${c.opening.y1 - c.opening.y0 + 1}, widest ${c.maxW}px, placed at (${ox}, ${oy})`);
}

// the shadow, one per set (the rings differ by a few pixels, so each seats its own): clear the faint centre film,
// keep the rim's strength, seat it on the opening's centre, then apply that set's nudges
for (const set of SETS) {
  const img = await raw(join(SRC, 'shadow.png'));
  const floor = cfg.shadow.floor;
  let maxA = 0;
  for (let p = 0; p < img.w * img.h; p++) maxA = Math.max(maxA, img.data[p * 4 + 3]);
  for (let p = 0; p < img.w * img.h; p++) {
    const i = p * 4;
    const a = Math.round(Math.max(0, img.data[i + 3] - floor) * maxA / (maxA - floor));
    img.data[i + 3] = a;
    if (a === 0) img.data[i] = img.data[i + 1] = img.data[i + 2] = 0;
  }
  // owner nudges (minionFrames.json sets.<set>.shadow): dx / dy move it in canvas pixels (negative dy = up),
  // scaleX / scaleY stretch it about its own centre so a shifted shadow still tucks under the ring all the way round
  const { dx = 0, dy = 0, scaleX = 1, scaleY = 1 } = cfg.sets[set].shadow ?? {};
  const sw = Math.round(img.w * scaleX), shh = Math.round(img.h * scaleY);
  const left = Math.round(CX + dx - sw / 2), top = Math.round(CY + dy - shh / 2);
  if (left < 0 || top < 0 || left + sw > CW || top + shh > CH) fail(`${set}: the shadow does not fit the canvas`);
  const layer = scaleX === 1 && scaleY === 1 ? fromRaw(img) : fromRaw(img).resize(sw, shh, { fit: 'fill' });
  await blank().composite([{ input: await layer.png().toBuffer(), left, top }]).webp(WEBP).toFile(join(OUT, `shadow-${set}.webp`));
}

// the outline: the first set's neutral frame as a white silhouette
{
  const img = await raw(join(OUT, `${SETS[0]}-neutral.webp`));
  for (let p = 0; p < img.w * img.h; p++) { const i = p * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = img.data[i + 3] ? 255 : 0; }
  await fromRaw(img).webp(WEBP).toFile(join(OUT, 'outline.webp'));
}

{
  // the largest opening across the sets, in --sh units: the portrait window must cover it (minionFrame.test.ts)
  const k = measured.scale; delete measured.scale;
  measured.openW = Math.round(Math.max(...openings.map((o) => o.w)) * k * 10000) / 10000;
  measured.openH = Math.round(Math.max(...openings.map((o) => o.h)) * k * 10000) / 10000;
}
writeFileSync(join(CFG_DIR, 'minionFrame.measured.json'), `${JSON.stringify(measured, null, 2)}\n`);
console.log('measured:', JSON.stringify(measured));

// the review sheet: every built frame over a portrait with the shadow, big and at about card size
{
  const BIG = 360, SMALL = 110, PAD = 24, LABEL = 34, COLS = 6;
  const bigH = Math.round(BIG * CH / CW), smallH = Math.round(SMALL * CH / CW);
  const cellW = BIG + PAD + SMALL + PAD * 2, cellH = bigH + LABEL + PAD;
  const rows = Math.ceil(built.length / COLS);
  const shadows = {};
  for (const set of SETS) shadows[set] = await sharp(join(OUT, `shadow-${set}.webp`)).png().toBuffer();
  // the portrait, clipped to an ellipse a little larger than the opening so it tucks under the ring
  const ell = Buffer.from(`<svg width="${CW}" height="${CH}"><ellipse cx="${CX}" cy="${CY}" rx="446" ry="584" fill="#fff"/></svg>`);
  const portrait = await sharp(PREVIEW_ART).resize(CW, CH, { fit: 'cover' }).composite([{ input: ell, blend: 'dest-in' }]).png().toBuffer();
  const layers = [];
  for (let i = 0; i < built.length; i++) {
    const b = built[i];
    const full = await blank().composite([{ input: portrait }, { input: shadows[b.set] }, { input: await sharp(b.file).png().toBuffer() }]).png().toBuffer();
    const x = (i % COLS) * cellW + PAD, y = Math.floor(i / COLS) * cellH + PAD;
    layers.push({ input: await sharp(full).resize(BIG, bigH).png().toBuffer(), left: x, top: y });
    layers.push({ input: await sharp(full).resize(SMALL, smallH).png().toBuffer(), left: x + BIG + PAD, top: y + bigH - smallH });
    const text = `<svg width="${cellW - PAD}" height="${LABEL}"><text x="0" y="24" font-family="Segoe UI, Arial, sans-serif" font-size="22" fill="#e8e8e8">${b.label}</text></svg>`;
    layers.push({ input: Buffer.from(text), left: x, top: y + bigH + 2 });
  }
  await sharp({ create: { width: COLS * cellW + PAD, height: rows * cellH + PAD, channels: 4, background: '#1e1e1e' } })
    .composite(layers).png().toFile(join(PREVIEW_DIR, 'minion-frames.png'));
  console.log(`wrote ${built.length} frames, a shadow per set, outline.webp and tmp-frames-preview/minion-frames.png`);
}
