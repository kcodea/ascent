#!/usr/bin/env node
/**
 * BUILD THE CARD FRAMES from their layered source art (owner 2026-11-30: "we are going to replace the existing
 * minion frames and their gemstones with new ones. i have the art in layers"; 2026-12-01: no top gem, a pair of
 * side gems for two-tribe minions).
 *
 *   npm run frames:build
 *
 * Reads   assets-src/card-frames/minion/<set>/ring.png, side-<colour>.png
 *         assets-src/card-frames/tier/<set>-<1..7>.png    the numbered tier shields
 *         packages/ui/src/minionFrame/minionFrames.json   (canvas, gem colour per tribe, pairings, gem nudges, shadow)
 * Writes  apps/web/public/frames/minion/<set>-<tribe>.webp            ring + that tribe's gem on each side
 *         apps/web/public/frames/minion/shadow-<set>.webp             the inner shadow, traced from the ring's opening
 *         apps/web/public/frames/minion/<set>-<tribe>-<tribe2>.webp   ring + a PAIR on each side (tribe over tribe2)
 *         apps/web/public/frames/minion/outline.webp                  ring + gems silhouette (glow rim / tint mask)
 *         apps/web/public/frames/tier/<set>-<n>.webp                  the tier badge, one per tier and metal
 *         apps/web/public/frames/spell/silver.webp                    the spell arch (from assets-src/card-frames/spell/)
 *         apps/web/public/frames/spell/window.webp                    the arch's art window (its opening + 6px), a mask
 *         apps/web/public/frames/spell/shadow-silver.webp             the arch's inner shadow
 *         packages/ui/src/minionFrame/minionFrame.measured.json       the numbers styles.css uses
 *         tmp-frames-preview/minion-frames.png                        the review sheet (never shipped or committed)
 *
 * Every output sits on one shared canvas with the centre of the ring's opening on (canvas.cx, canvas.cy), so every
 * set shares one set of stylesheet numbers. Re-running is safe and repeatable: nudge a number in the JSON, run again.
 * The inner shadow is NOT baked into the frame images: glows are cast from the frame image's own alpha, so a baked
 * shadow would glow too (see docs/superpowers/specs/2026-11-30-minion-frames-gems-design.md). The recipes live in
 * scripts/frames/ so they can be unit-tested (packages/ui/src/minionFrame/framesBuild.test.ts).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SOLID, cleanFrame, fail, fromRaw, raw } from './frames/lib.mjs';
import { gemStack, stoneMask } from './frames/gems.mjs';
import { openingOf, tracedShadow } from './frames/shadow.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC = join(root, 'assets-src/card-frames');
const FRAMES = join(root, 'apps/web/public/frames');
const OUT = join(FRAMES, 'minion');
const CFG_DIR = join(root, 'packages/ui/src/minionFrame');
const PREVIEW_DIR = join(root, 'tmp-frames-preview');
const PREVIEW_ART = join(root, 'apps/web/public/fx/preview-art.webp');
const cfg = JSON.parse(readFileSync(join(CFG_DIR, 'minionFrames.json'), 'utf8'));
const { w: CW, h: CH, cx: CX, cy: CY } = cfg.canvas;
const SETS = Object.keys(cfg.sets);
const TRIBES = Object.keys(cfg.gemColour);
const WEBP = { quality: 90, alphaQuality: 100 };
/** The OLD oval's ring width (gems excluded) as a fraction of its 1059px canvas: 990px, measured once from
 *  oval-neutral.webp before that file was retired. The new ring is fitted to the same width on the card. */
const OLD_RING_W = 990 / 1059;
/** Where the old ring's bottom rim sat below the frame's anchor line, in `--sh` units (from the old frame's
 *  constants: 1405/1059 x 1.481 - 1.126). The new ring's bottom rim lands on the same line, so `--frameY` and every
 *  rule that reads it (tier seat, Ward shell, Immune shield) keep their meaning and their values. */
const OLD_BOTTOM = 0.8389;

const blank = (w = CW, h = CH) => sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } });
const r4 = (n) => Math.round(n * 10000) / 10000;

/** A frame's inner shadow (scripts/frames/shadow.mjs), blurred, as a webp the size of `img`. */
const writeShadow = (img, file) => fromRaw(tracedShadow(img, cfg.shadow)).blur(cfg.shadow.blur).webp(WEBP).toFile(file);

/** A raw image as a layer centred on (cxPx, cyPx) of the shared canvas, scaled by `scale`. */
async function layerAt(img, cxPx, cyPx, scale, what) {
  const gw = Math.round(img.w * scale), gh = Math.round(img.h * scale);
  const left = Math.round(cxPx - gw / 2), top = Math.round(cyPx - gh / 2);
  if (left < 0 || top < 0 || left + gw > CW || top + gh > CH) fail(`${what} falls outside the ${CW}x${CH} canvas (left ${left}, top ${top}, ${gw}x${gh})`);
  const input = scale === 1 ? await fromRaw(img).png().toBuffer() : await fromRaw(img).resize(gw, gh).png().toBuffer();
  return { input, left, top };
}

/** The middle row of a cleaned frame's top band on its centre column, in the frame image's own pixels. */
function bandMid(c) {
  const { data, w } = c.img;
  const x = Math.round((c.body.x0 + c.body.x1 + 1) / 2);
  let outer = c.body.y0; while (data[(outer * w + x) * 4 + 3] <= SOLID) outer++;
  let inner = outer; while (data[(inner * w + x) * 4 + 3] > SOLID) inner++;
  return (outer + inner) / 2;
}

mkdirSync(OUT, { recursive: true });
mkdirSync(PREVIEW_DIR, { recursive: true });

const built = []; // { set, name, label, file }
let measured = null;
const openings = []; // every set's opening, canvas pixels

// ---- the minion oval: the ring with a tribe gem (or a two-tribe pair) on each side -----------------------------
for (const set of SETS) {
  const c = cleanFrame(await raw(join(SRC, 'minion', set, 'ring.png')), `${set} ring`);
  // the canvas position of a point given in the ring image's own pixels
  const ox = Math.round(CX - (c.opening.x0 + c.opening.x1 + 1) / 2);
  const oy = Math.round(CY - (c.opening.y0 + c.opening.y1 + 1) / 2);
  const knobs = cfg.sets[set];
  // the ring, cropped to its own box so nothing hangs off the canvas
  const ringBuf = await fromRaw(c.img).extract({ left: c.body.x0, top: c.body.y0, width: c.body.x1 - c.body.x0 + 1, height: c.body.y1 - c.body.y0 + 1 }).png().toBuffer();
  const ringLayer = { input: ringBuf, left: ox + c.body.x0, top: oy + c.body.y0 };
  // side gem centres, canvas pixels: on the band (half way between the ring's outer and inner edge), `at` of the
  // way down the ring
  const sideRow = Math.round(c.body.y0 + knobs.sideGem.at * (c.body.y1 - c.body.y0 + 1));
  const r = c.row(sideRow);
  const sideY = oy + sideRow + knobs.sideGem.dy;
  const leftX = ox + (r.o0 + r.i0) / 2 - knobs.sideGem.dx;
  const rightX = ox + (r.i1 + 1 + r.o1 + 1) / 2 + knobs.sideGem.dx;
  const gem = (tribe) => raw(join(SRC, 'minion', set, `side-${cfg.gemColour[tribe]}.png`));
  const stone = stoneMask(await raw(join(SRC, 'minion', set, 'side-green.png')));
  if (!stone.height) fail(`${set}: no stone found in side-green.png`);

  /** One look: `tribe2` null = a single gem each side; else a pair, `tribe` above `tribe2`, centred on the same point. */
  const compose = async (name, tribe, tribe2, label) => {
    const side = tribe2 ? gemStack(await gem(tribe), await gem(tribe2), stone) : await gem(tribe);
    const layers = [
      ringLayer,
      await layerAt(side, leftX, sideY, knobs.sideGem.scale, `${set} left side gem`),
      await layerAt(side, rightX, sideY, knobs.sideGem.scale, `${set} right side gem`),
    ];
    const file = join(OUT, `${set}-${name}.webp`);
    await blank().composite(layers).webp(WEBP).toFile(file);
    built.push({ set, name, label, file });
  };
  // the inner shadow: traced from this set's own ring on the shared canvas (the two rings differ by a few pixels)
  await writeShadow(await raw(await blank().composite([ringLayer]).png().toBuffer()), join(OUT, `shadow-${set}.webp`));

  for (const t of TRIBES) await compose(t, t, null, `${set} ${t}`);
  for (const [a, b] of cfg.pairs) await compose(`${a}-${b}`, a, b, `${set} ${a} / ${b}`);

  openings.push({ w: c.opening.x1 - c.opening.x0 + 1, h: c.opening.y1 - c.opening.y0 + 1 });
  if (set === SETS[0]) {
    const yb = oy + c.body.y1 + 1;
    const frameW = 1.481 * OLD_RING_W * CW / c.maxW;
    measured = {
      aspect: `${CW} / ${CH}`,
      frameW: r4(frameW),
      frameLeft: r4(frameW * CX / CW),
      frameTop: r4((yb / CW) * frameW - OLD_BOTTOM),
      // the opening's centre, in --sh units below the frame's anchor line (add --frameY for the on-card offset)
      openCy: r4(OLD_BOTTOM - ((yb - CY) / CW) * frameW),
    };
    // the TIER BADGE's seat: the middle of the ring's top band on the centre line, in --sh units ABOVE the anchor
    // line (the stylesheet's `--tier`). The badge is centred on it.
    measured.tierSeat = r4(measured.frameTop - ((oy + bandMid(c)) / CW) * frameW);
    measured.scale = frameW / CW; // filled in below with the widest / tallest opening across sets
  }
  console.log(`${set}: ring ${c.body.x1 - c.body.x0 + 1}x${c.body.y1 - c.body.y0 + 1}, opening ${c.opening.x1 - c.opening.x0 + 1}x${c.opening.y1 - c.opening.y0 + 1}, widest ${c.maxW}px, placed at (${ox}, ${oy})`);
}

// ---- the tier badges: each source trimmed to its shield, one small image per tier and metal ---------------------
{
  /** Every shield is drawn on one template: this box in the source, give or take a couple of pixels. */
  const BOX = { x: 133, y: 43, w: 1010, h: 1138 };
  mkdirSync(join(FRAMES, 'tier'), { recursive: true });
  for (const set of SETS) for (let n = 1; n <= 7; n++) {
    const img = await raw(join(SRC, 'tier', `${set}-${n}.png`));
    let x0 = img.w, x1 = -1, y0 = img.h, y1 = -1;
    for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (img.data[(y * img.w + x) * 4 + 3] > SOLID) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const got = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    for (const k of ['x', 'y', 'w', 'h']) if (Math.abs(got[k] - BOX[k]) > 2) fail(`tier/${set}-${n}.png: the shield's box is ${JSON.stringify(got)}, expected about ${JSON.stringify(BOX)}`);
    await fromRaw(img).extract({ left: BOX.x, top: BOX.y, width: BOX.w, height: BOX.h }).resize({ width: cfg.tier.outWidth }).webp(WEBP).toFile(join(FRAMES, 'tier', `${set}-${n}.webp`));
  }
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
  measured.openW = r4(Math.max(...openings.map((o) => o.w)) * k);
  measured.openH = r4(Math.max(...openings.map((o) => o.h)) * k);
}

// ---- the spell arch (owner 2026-12-01): bare silver, built and measured like the oval --------------------------
// spell/gold.png is stored for a gilded spell but not built (no golden spells today).
{
  const SPELL = join(FRAMES, 'spell');
  mkdirSync(SPELL, { recursive: true });
  const c = cleanFrame(await raw(join(SRC, 'spell', 'silver.png')), 'spell silver');
  const { w: SW, h: SH } = c.img;
  // the arch, moved so the centre of its opening is the centre of its own canvas
  const ox = Math.round(SW / 2 - (c.opening.x0 + c.opening.x1 + 1) / 2);
  const oy = Math.round(SH / 2 - (c.opening.y0 + c.opening.y1 + 1) / 2);
  if (ox + c.body.x0 < 0 || oy + c.body.y0 < 0 || ox + c.body.x1 >= SW || oy + c.body.y1 >= SH) fail(`spell arch: centring its opening pushes it off its ${SW}x${SH} canvas`);
  const archBuf = await fromRaw(c.img).extract({ left: c.body.x0, top: c.body.y0, width: c.body.x1 - c.body.x0 + 1, height: c.body.y1 - c.body.y0 + 1 }).png().toBuffer();
  const placedPng = await blank(SW, SH).composite([{ input: archBuf, left: ox + c.body.x0, top: oy + c.body.y0 }]).png().toBuffer();
  await sharp(placedPng).webp(WEBP).toFile(join(SPELL, 'silver.webp'));
  const placed = await raw(placedPng);
  await writeShadow(placed, join(SPELL, 'shadow-silver.webp'));

  // the ART WINDOW: the opening grown by GROW px (so the art tucks under the metal), white, cropped to its own box
  const GROW = 6;
  const { open } = openingOf(placed);
  const win = new Uint8Array(SW * SH);
  let wx0 = SW, wx1 = -1, wy0 = SH, wy1 = -1;
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const p = y * SW + x;
    if (!open[p]) continue;
    // only the opening's edge pixels need stamping; inner ones are covered by their neighbours' stamps
    const edge = !open[p - 1] || !open[p + 1] || !open[p - SW] || !open[p + SW];
    if (!edge) { win[p] = 1; continue; }
    for (let dy = -GROW; dy <= GROW; dy++) for (let dx = -GROW; dx <= GROW; dx++) {
      if (dx * dx + dy * dy > GROW * GROW) continue;
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < SW && yy < SH) win[yy * SW + xx] = 1;
    }
  }
  for (let y = 0; y < SH; y++) for (let x = 0; x < SW; x++) if (win[y * SW + x]) { if (x < wx0) wx0 = x; if (x > wx1) wx1 = x; if (y < wy0) wy0 = y; if (y > wy1) wy1 = y; }
  const ww = wx1 - wx0 + 1, wh = wy1 - wy0 + 1;
  const mask = { data: Buffer.alloc(ww * wh * 4), w: ww, h: wh };
  for (let y = 0; y < wh; y++) for (let x = 0; x < ww; x++) if (win[(y + wy0) * SW + x + wx0]) mask.data.fill(255, (y * ww + x) * 4, (y * ww + x) * 4 + 4);
  await fromRaw(mask).webp({ lossless: true }).toFile(join(SPELL, 'window.webp'));

  /** The OLD arch (spell-frame-arch.webp, 705x862, 701px of metal across) was 1.239 --sh wide on the card; the new
   *  arch's metal is fitted to the same width. */
  const frameW = 1.239 * (701 / 705) * SW / c.maxW;
  /** Where the old arch's bottom edge sat below the anchor line, in --sh units: its canvas is 1.239 x 862/705 tall,
   *  its metal ends on row 860 of 862, and its top was 0.8517 above the line: 1.239 x (862/705) x (860/862) - 0.8517.
   *  The new arch's bottom lands on the same line, so --dy / --frameY and the Spell medallion keep their seat. */
  const OLD_ARCH_BOTTOM = 1.239 * (862 / 705) * (860 / 862) - 0.8517;
  const px = frameW / SW; // --sh units per canvas pixel
  const yb = oy + c.body.y1 + 1;
  const frameTop = (yb * px) - OLD_ARCH_BOTTOM;
  /** canvas row → --sh units below the anchor line */
  const below = (row) => row * px - frameTop;
  measured.spell = {
    aspect: `${SW} / ${SH}`,
    frameW: r4(frameW),
    frameLeft: r4(frameW / 2),
    frameTop: r4(frameTop),
    openCy: r4(below(oy + (c.opening.y0 + c.opening.y1 + 1) / 2)),
    openW: r4((c.opening.x1 - c.opening.x0 + 1) * px),
    openH: r4((c.opening.y1 - c.opening.y0 + 1) * px),
    winW: r4(ww * px),
    winH: r4(wh * px),
    winCy: r4(below(wy0 + wh / 2)),
    // the badge seat: the middle of the arch's top band on its centre line, in --sh units ABOVE the anchor line
    tierSeat: r4(-below(oy + bandMid(c))),
  };
  console.log(`spell: arch ${c.body.x1 - c.body.x0 + 1}x${c.body.y1 - c.body.y0 + 1}, opening ${c.opening.x1 - c.opening.x0 + 1}x${c.opening.y1 - c.opening.y0 + 1}, window ${ww}x${wh}, placed at (${ox}, ${oy})`);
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
  console.log(`wrote ${built.length} frames, outline.webp and tmp-frames-preview/minion-frames.png`);
}
