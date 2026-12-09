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
 *         apps/web/public/frames/taunt/<set>-<tribe>[-<tribe2>].webp  the Taunt shield with its gems (assets-src/card-frames/taunt/)
 *         apps/web/public/frames/taunt/shadow-<set>.webp, outline.webp  its inner shadow and glow-rim silhouette
 *         tmp-frames-preview/taunt-frames.png                         the Taunt review sheet (never shipped or committed)
 *         packages/ui/src/minionFrame/minionFrame.measured.json       the numbers styles.css uses
 *         tmp-frames-preview/minion-frames.png                        the review sheet (never shipped or committed)
 *
 * Every output of one frame (oval, arch or shield) sits on that frame's shared canvas with the centre of its opening
 * on the canvas centre line, so every set shares one set of stylesheet numbers per frame. Re-running is safe and repeatable: nudge a number in the JSON, run again.
 * The inner shadow is NOT baked into the frame images: glows are cast from the frame image's own alpha, so a baked
 * shadow would glow too (see docs/superpowers/specs/2026-11-30-minion-frames-gems-design.md). The recipes live in
 * scripts/frames/ so they can be unit-tested (packages/ui/src/minionFrame/framesBuild.test.ts).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { SOLID, cleanFrame, defringe, fail, fromRaw, outlinePolygon, raw, tameHighlights } from './frames/lib.mjs';
import { gemStack, stoneMask } from './frames/gems.mjs';
import { openingOf, tracedBubble, tracedEmboss, tracedGlass, tracedShadow } from './frames/shadow.mjs';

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
/** The metal's highlights curve (owner 2026-12-02), applied to every frame's bare metal only; absent = as painted. */
const METAL_HL = cfg.metalHighlights ?? { knee: 1, amount: 0 };
/** Every two-tribe look, as [upper gem, lower gem] (owner 2026-12-02: a tribe GAINED in play shows on the side gems,
 *  R-FRAME-GEMS-GAINED-01): each printed pairing in its printed order, then one image, in `gemColour` order, for every
 *  two named tribes no card prints together. MIRRORS `builtPairs` in packages/ui/src/minionFrame/minionFrame.ts. */
const LOOK_PAIRS = (() => {
  const out = cfg.pairs.map(([a, b]) => [a, b]);
  const has = new Set(out.map(([a, b]) => `${a}-${b}`));
  const named = TRIBES.filter((t) => t !== 'neutral');
  for (let i = 0; i < named.length; i++) for (let j = i + 1; j < named.length; j++) {
    const a = named[i], b = named[j];
    if (!has.has(`${a}-${b}`) && !has.has(`${b}-${a}`)) out.push([a, b]);
  }
  return out;
})();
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
const writeShadow = (img, file, recipe = cfg.shadow) => fromRaw(tracedShadow(img, recipe)).blur(recipe.blur).webp(WEBP).toFile(file);
/** The oval minion ring's own recipe: the shared one with `minionShadow` laid over it (thin-ring trial, 2026-12-08:
 *  a shadow sized for the old 80px band reads as a vignette under the 31px one). Taunt and spell keep `shadow`. */
const minionShadow = { ...cfg.shadow, ...(cfg.minionShadow ?? {}) };

/** A raw image as a layer centred on (cxPx, cyPx) of a canvas (the shared oval one unless `canvas` says), scaled
 *  by `scale`. */
async function layerAt(img, cxPx, cyPx, scale, what, canvas = { w: CW, h: CH }) {
  const gw = Math.round(img.w * scale), gh = Math.round(img.h * scale);
  const left = Math.round(cxPx - gw / 2), top = Math.round(cyPx - gh / 2);
  if (left < 0 || top < 0 || left + gw > canvas.w || top + gh > canvas.h) fail(`${what} falls outside the ${canvas.w}x${canvas.h} canvas (left ${left}, top ${top}, ${gw}x${gh})`);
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

/** A frame's ART WINDOW: its opening grown by `grow` px (so the art tucks under the metal), as a mask on the frame's
 *  canvas plus its box. */
function grownWindow(placed, grow) {
  const { w: W, h: H } = placed;
  const { open } = openingOf(placed);
  const win = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const p = y * W + x;
    if (!open[p]) continue;
    // only the opening's edge pixels need stamping; inner ones are covered by their neighbours' stamps
    const edge = !open[p - 1] || !open[p + 1] || !open[p - W] || !open[p + W];
    if (!edge) { win[p] = 1; continue; }
    for (let dy = -grow; dy <= grow; dy++) for (let dx = -grow; dx <= grow; dx++) {
      if (dx * dx + dy * dy > grow * grow) continue;
      const xx = x + dx, yy = y + dy;
      if (xx >= 0 && yy >= 0 && xx < W && yy < H) win[yy * W + xx] = 1;
    }
  }
  let x0 = W, x1 = -1, y0 = H, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (win[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { win, open, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

/** A frame placed so the centre of its opening is the centre of its own `W` x `H` canvas: the layer and the
 *  offset from the source image to the canvas. */
async function centred(c, W, H, what) {
  const ox = Math.round(W / 2 - (c.opening.x0 + c.opening.x1 + 1) / 2);
  const oy = Math.round(H / 2 - (c.opening.y0 + c.opening.y1 + 1) / 2);
  if (ox + c.body.x0 < 0 || oy + c.body.y0 < 0 || ox + c.body.x1 >= W || oy + c.body.y1 >= H) fail(`${what}: centring its opening pushes it off its ${W}x${H} canvas`);
  const buf = await fromRaw(c.img).extract({ left: c.body.x0, top: c.body.y0, width: c.body.x1 - c.body.x0 + 1, height: c.body.y1 - c.body.y0 + 1 }).png().toBuffer();
  return { ox, oy, layer: { input: buf, left: ox + c.body.x0, top: oy + c.body.y0 } };
}

mkdirSync(OUT, { recursive: true });
mkdirSync(PREVIEW_DIR, { recursive: true });

const built = []; // { set, name, label, file }
let measured = null;
const openings = []; // every set's opening, canvas pixels

// ---- the minion oval: the ring with a tribe gem (or a two-tribe pair) on each side -----------------------------
for (const set of SETS) {
  const c = cleanFrame(await raw(join(SRC, 'minion', set, 'ring.png')), `${set} ring`);
  tameHighlights(c.img, METAL_HL); // the bare ring, before its gems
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
    // "minionGems": false in minionFrames.json builds the bare ring for every tribe (thin-ring trial, 2026-12-08)
    const layers = cfg.minionGems === false ? [ringLayer] : [
      ringLayer,
      await layerAt(side, leftX, sideY, knobs.sideGem.scale, `${set} left side gem`),
      await layerAt(side, rightX, sideY, knobs.sideGem.scale, `${set} right side gem`),
    ];
    const file = join(OUT, `${set}-${name}.webp`);
    await blank().composite(layers).webp(WEBP).toFile(file);
    built.push({ set, name, label, file });
  };
  // the inner shadow: traced from this set's own ring on the shared canvas (the two rings differ by a few pixels)
  const ringOnly = await raw(await blank().composite([ringLayer]).png().toBuffer());
  // the silver ring's opening as a small mask (255 = open, 128 = ring metal, 0 = outside), so the DEV Glass Edge tuner
  // can repaint the glass live in the browser with the same painter the build uses (packages/ui/src/glassEdge.ts)
  if (set === 'silver') {
    const o = openingOf(ringOnly), m = Buffer.alloc(ringOnly.w * ringOnly.h);
    for (let p = 0; p < m.length; p++) m[p] = o.open[p] ? 255 : ringOnly.data[p * 4 + 3] > SOLID ? 128 : 0;
    await sharp(m, { raw: { width: ringOnly.w, height: ringOnly.h, channels: 1 } }).png({ compressionLevel: 9 }).toFile(join(OUT, 'opening.png'));
  }
  // "minionEmboss".on swaps the inset shadow for a dome emboss on the oval ring only (thin-ring trial, 2026-12-08)
  // "minionGlass".on: the layered glass dome (scripts/frames/shadow.mjs tracedGlass); it wins over the earlier trials
  if (cfg.minionGlass?.on) await fromRaw(tracedGlass(ringOnly, cfg.minionGlass)).webp(WEBP).toFile(join(OUT, `shadow-${set}.webp`));
  else if (cfg.minionBubble?.on) await fromRaw(tracedBubble(ringOnly, cfg.minionBubble)).blur(cfg.minionBubble.blur).webp(WEBP).toFile(join(OUT, `shadow-${set}.webp`));
  else if (cfg.minionEmboss?.on) await fromRaw(tracedEmboss(ringOnly, cfg.minionEmboss)).blur(cfg.minionEmboss.blur).webp(WEBP).toFile(join(OUT, `shadow-${set}.webp`));
  else await writeShadow(ringOnly, join(OUT, `shadow-${set}.webp`), minionShadow);

  for (const t of TRIBES) await compose(t, t, null, `${set} ${t}`);
  for (const [a, b] of LOOK_PAIRS) await compose(`${a}-${b}`, a, b, `${set} ${a} / ${b}`);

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
  tameHighlights(c.img, METAL_HL);
  const { w: SW, h: SH } = c.img;
  // the arch, moved so the centre of its opening is the centre of its own canvas
  const { ox, oy, layer } = await centred(c, SW, SH, 'spell arch');
  const placedPng = await blank(SW, SH).composite([layer]).png().toBuffer();
  await sharp(placedPng).webp(WEBP).toFile(join(SPELL, 'silver.webp'));
  const placed = await raw(placedPng);
  await writeShadow(placed, join(SPELL, 'shadow-silver.webp'));

  // the ART WINDOW: the opening grown by 6px, white, cropped to its own box
  const { win, x0: wx0, y0: wy0, w: ww, h: wh } = grownWindow(placed, 6);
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
// ---- the Taunt shield (owner 2026-12-01): silver and gilded, with the tribe gems on its side blocks --------------
const TAUNT = join(FRAMES, 'taunt');
const tauntBuilt = []; // { set, label, file }
{
  mkdirSync(TAUNT, { recursive: true });
  /** The shield art is 1024 x 1536; its canvas is 96px wider, because the tribe gems overhang the side blocks. */
  const TW = 1120, TH = 1536;
  /** The OLD shield (taunt-shield.png, 1086x1448, 1036px of metal across) was 1.527 --sh wide; the new metal, side
   *  blocks included, is fitted to the same width. */
  const OLD_TAUNT = { w: 1.527 * (1036 / 1086) };
  /** Where the old shield's point sat below the anchor line, in --sh units: its canvas is 1.527 x 1448/1086 tall,
   *  its metal ends on row 1420 of 1448, and its top was 1.086 above the line: 1.527 x (1448/1086) x (1420/1448) - 1.086.
   *  The new point lands on the same line. */
  const OLD_TAUNT_BOTTOM = 1.527 * (1448 / 1086) * (1420 / 1448) - 1.086;
  for (const set of SETS) {
    const src = await raw(join(SRC, 'taunt', `${set}.png`));
    if (src.w !== 1024 || src.h !== TH) fail(`taunt/${set}.png is ${src.w}x${src.h}, expected 1024x${TH}`);
    const c = cleanFrame(src, `${set} taunt`);
    const fringe = defringe(c.img);
    tameHighlights(c.img, METAL_HL); // the bare shield, before its gems
    const { ox, oy, layer } = await centred(c, TW, TH, `${set} taunt`);
    const placedPng = await blank(TW, TH).composite([layer]).png().toBuffer();
    const placed = await raw(placedPng);
    await writeShadow(placed, join(TAUNT, `shadow-${set}.webp`));
    const frameW = OLD_TAUNT.w * TW / c.maxW;
    const knobs = cfg.sets[set].tauntGem;
    // the gems are the size they are on the oval: canvas pixels per card width here over the same on the oval
    const gemScale = (TW / (frameW * cfg.sh.taunt)) / (CW / (measured.frameW * cfg.sh.oval)) * knobs.scale;
    // the SIDE BLOCK: the rows where the shield's left edge is within 14px of its leftmost point; the gems sit on
    // the middle of that run, half way between the outer and inner edge
    const { data, w } = c.img;
    const leftAt = (y) => { let x = 0; while (x < w && data[(y * w + x) * 4 + 3] <= SOLID) x++; return x; };
    let minL = w;
    for (let y = c.body.y0; y <= c.body.y1; y++) minL = Math.min(minL, leftAt(y));
    const rows = [];
    for (let y = c.body.y0; y <= c.body.y1; y++) if (leftAt(y) - minL <= 14) rows.push(y);
    const mid = Math.round((rows[0] + rows[rows.length - 1]) / 2);
    const r = c.row(mid);
    const gy = oy + mid + knobs.dy;
    const leftX = ox + (r.o0 + r.i0) / 2 - knobs.dx;
    const rightX = ox + (r.i1 + 1 + r.o1 + 1) / 2 + knobs.dx;
    const gem = (tribe) => raw(join(SRC, 'minion', set, `side-${cfg.gemColour[tribe]}.png`));
    const stone = stoneMask(await raw(join(SRC, 'minion', set, 'side-green.png')));
    const canvas = { w: TW, h: TH };
    const compose = async (name, tribe, tribe2, label) => {
      const side = tribe2 ? gemStack(await gem(tribe), await gem(tribe2), stone) : await gem(tribe);
      const file = join(TAUNT, `${set}-${name}.webp`);
      await blank(TW, TH).composite([
        layer,
        await layerAt(side, leftX, gy, gemScale, `${set} taunt left gem`, canvas),
        await layerAt(side, rightX, gy, gemScale, `${set} taunt right gem`, canvas),
      ]).webp(WEBP).toFile(file);
      tauntBuilt.push({ set, label, file });
    };
    for (const t of TRIBES) await compose(t, t, null, `${set} taunt ${t}`);
    for (const [a, b] of LOOK_PAIRS) await compose(`${a}-${b}`, a, b, `${set} taunt ${a} / ${b}`);
    console.log(`${set} taunt: shield ${c.body.x1 - c.body.x0 + 1}x${c.body.y1 - c.body.y0 + 1}, opening ${c.opening.x1 - c.opening.x0 + 1}x${c.opening.y1 - c.opening.y0 + 1}, ${fringe} edge px repainted, side block rows ${rows[0]}-${rows[rows.length - 1]}, gem scale ${gemScale.toFixed(4)}`);

    if (set !== SETS[0]) continue;
    // ---- measured from the first set: the frame box, the window, the heater clip and the badge seat ----
    const win = grownWindow(placed, 6);
    const pts = outlinePolygon(win.win, TW, TH, TW / 2, TH / 2, 24, 32);
    // every pixel of the opening must be inside the clip, or a sliver of empty window shows
    const inside = (x, y) => { let k = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i], [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k; } return k; };
    let outside = 0;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (win.open[y * TW + x] && !inside(x, y)) outside++;
    if (outside) fail(`taunt heater clip leaves ${outside} opening px outside it`);
    const pct = (v, o, n) => `${Math.round(((v + 0.5 - o) / n) * 1000) / 10}%`;
    const px = frameW / TW;
    const yb = oy + c.body.y1 + 1;
    const frameTop = yb * px - OLD_TAUNT_BOTTOM;
    const below = (row) => row * px - frameTop;
    measured.taunt = {
      aspect: `${TW} / ${TH}`,
      frameW: r4(frameW),
      frameLeft: r4(frameW / 2),
      frameTop: r4(frameTop),
      openCy: r4(below(oy + (c.opening.y0 + c.opening.y1 + 1) / 2)),
      openW: r4((c.opening.x1 - c.opening.x0 + 1) * px),
      openH: r4((c.opening.y1 - c.opening.y0 + 1) * px),
      winW: r4(win.w * px),
      winH: r4(win.h * px),
      winCy: r4(below(win.y0 + win.h / 2)),
      tierSeat: r4(-below(oy + bandMid(c))),
      heater: `polygon(${pts.map(([x, y]) => `${pct(x, win.x0, win.w)} ${pct(y, win.y0, win.h)}`).join(', ')})`,
    };
    // the BODY: the drawn shield with its single side gems (the neutral look), as a box in --sh units: its size, and
    // its centre right of the card's centre line and below the anchor line. The Ward shell, Resilient Ward and the
    // Immune shield are seated on it (owner 2026-12-02), so they enclose the gems.
    const look = await raw(join(TAUNT, `${set}-neutral.webp`));
    let bx0 = TW, by0 = TH, bx1 = -1, by1 = -1;
    for (let y = 0; y < TH; y++) for (let x = 0; x < TW; x++) if (look.data[(y * TW + x) * 4 + 3] > 24) { if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y; }
    Object.assign(measured.taunt, {
      bodyW: r4((bx1 - bx0 + 1) * px),
      bodyH: r4((by1 - by0 + 1) * px),
      bodyCx: r4(((bx0 + bx1 + 1) / 2 - TW / 2) * px),
      bodyCy: r4(below((by0 + by1 + 1) / 2)),
    });
  }
  // the outline: the first set's neutral shield as a white silhouette (glow rim mask)
  const img = await raw(join(TAUNT, `${SETS[0]}-neutral.webp`));
  for (let p = 0; p < img.w * img.h; p++) { const i = p * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = img.data[i + 3] ? 255 : 0; }
  await fromRaw(img).webp(WEBP).toFile(join(TAUNT, 'outline.webp'));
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
  const ell = Buffer.from(`<svg width="${CW}" height="${CH}"><ellipse cx="${CX}" cy="${CY}" rx="498" ry="645" fill="#fff"/></svg>`);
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

// the Taunt review sheet: every built shield over a portrait clipped to its window, with its shadow
{
  const T = measured.taunt;
  const TW = 1120, TH = 1536, CELL = 200, PAD = 16, LABEL = 28, COLS = 10;
  const cellH = Math.round(CELL * TH / TW);
  const shadows = {};
  for (const set of SETS) shadows[set] = await sharp(join(TAUNT, `shadow-${set}.webp`)).png().toBuffer();
  // the window box on the canvas, from the measured numbers (--sh units -> canvas px)
  const k = TW / T.frameW;
  const ww = Math.round(T.winW * k), wh = Math.round(T.winH * k);
  const wl = Math.round(TW / 2 - ww / 2), wt = Math.round((T.winCy + T.frameTop) * k - wh / 2);
  const pts = T.heater.replace(/^polygon\(|\)$/g, '').split(',').map((p) => p.trim().split(' ').map((v) => parseFloat(v) / 100));
  const clip = Buffer.from(`<svg width="${ww}" height="${wh}"><polygon fill="#fff" points="${pts.map(([x, y]) => `${x * ww},${y * wh}`).join(' ')}"/></svg>`);
  const art = await sharp(PREVIEW_ART).resize(ww, wh, { fit: 'cover' }).composite([{ input: clip, blend: 'dest-in' }]).png().toBuffer();
  const layers = [];
  for (let i = 0; i < tauntBuilt.length; i++) {
    const b = tauntBuilt[i];
    const full = await blank(TW, TH).composite([{ input: art, left: wl, top: wt }, { input: shadows[b.set] }, { input: await sharp(b.file).png().toBuffer() }]).png().toBuffer();
    const x = (i % COLS) * (CELL + PAD) + PAD, y = Math.floor(i / COLS) * (cellH + LABEL + PAD) + PAD;
    layers.push({ input: await sharp(full).resize(CELL, cellH).png().toBuffer(), left: x, top: y });
    const text = `<svg width="${CELL}" height="${LABEL}"><text x="0" y="20" font-family="Segoe UI, Arial, sans-serif" font-size="15" fill="#e8e8e8">${b.label.replace(' taunt', '')}</text></svg>`;
    layers.push({ input: Buffer.from(text), left: x, top: y + cellH + 2 });
  }
  const rows = Math.ceil(tauntBuilt.length / COLS);
  await sharp({ create: { width: COLS * (CELL + PAD) + PAD, height: rows * (cellH + LABEL + PAD) + PAD, channels: 4, background: '#1e1e1e' } })
    .composite(layers).png().toFile(join(PREVIEW_DIR, 'taunt-frames.png'));
  console.log(`wrote ${tauntBuilt.length} Taunt shields and tmp-frames-preview/taunt-frames.png`);
}
