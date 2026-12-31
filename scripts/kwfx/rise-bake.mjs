#!/usr/bin/env node
/**
 * THE RISE, EXECUTE AND REBIRTH BAKE (R-PERF-KEYWORD-AURA-01): paints one loop of `riseLook.mjs` in each colour, of `executeLook.mjs`, and of `rebirthLook.mjs` (a card's oval and the
 * Taunt shield), and packs it as
 * `capture.mjs` packs the other auras: one animated AVIF at 60 pictures a second, one WebP still, one manifest entry.
 * No browser and no build: it is a drawing, not a capture, so a run gives the same pictures on any machine.
 *
 *   node scripts/kwfx/rise-bake.mjs [--only rise,rise-blue,execute,rebirth,rebirth-shield] [--crf 40] [--sheet out.png (a contact sheet, no encoding)]
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import ffmpeg from 'ffmpeg-static';
import sharp from 'sharp';
import { arg } from './lib.mjs';
import { auraSignature } from './signature.mjs';
import { LOOP, RISE_RAMPS, risePainter } from './riseLook.mjs';
import { REBIRTH_RAMP, SHIELD_WINDOW, rebirthPainter } from './rebirthLook.mjs';
import { EXECUTE_RAMP, executePainter } from './executeLook.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'apps/web/public/kwfx'), MANIFEST = path.join(ROOT, 'packages/ui/src/kwfx/manifest.json');
const FPS = 60, N = (LOOP / 1000) * FPS, KEY = 30;
/** Where the loop starts, in ms: its first picture is also the still, so it starts where the glow over the painting is faintest. */
const START = 1250;
/** Card-art widths (`--ccw`) to concept px: the frame is 1.6914 x 0.73 art widths and 190 concept px wide. */
const CCW = 190 / (1.6914 * 0.73);
/** Picture px per concept px: 138 px a card-art width, the size a card has at 1920 x 1080, as the other auras. */
const PX = Number(arg('density', '138')) / CCW;

/** Where the card is: its frame and everything inside it. `shield`: the Taunt frame (its box measured on a card, in concept px). */
async function cardMask({ W, H }, shield) {
  const [file, bw, bh, bx, by] = shield ? ['taunt', 188.1, 257.96, 1.3, 1.75] : ['minion', 190, (190 * 1500) / 1240, 1.3, -2.2], fw = Math.round(bw * PX), fh = Math.round(bh * PX);
  const { data } = await sharp(path.join(ROOT, `apps/web/public/frames/${file}/silver-neutral.webp`)).resize(fw, fh, { fit: 'fill' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const m = new Float32Array(W * H), left = Math.round(W / 2 + bx * PX - fw / 2), top = Math.round(H / 2 + by * PX - fh / 2);
  const grow = shield ? 0.965 : 1; // the window's edge lies under the frame's, or a line of fire shows between them
  const inside = shield ? (X, Y) => SHIELD_WINDOW.reduce((on, [x1, y1], i, all) => { const [x2, y2] = all[(i + 1) % all.length]; return (y1 > Y) !== (y2 > Y) && X < x1 + ((Y - y1) * (x2 - x1)) / (y2 - y1) ? !on : on; }, false) : (X, Y) => Math.hypot((X - 1.3) / 77, (Y - 4.7) / 100) < 1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = x - left, j = y - top, a = i >= 0 && j >= 0 && i < fw && j < fh ? data[(j * fw + i) * 4 + 3] / 255 : 0;
    m[y * W + x] = inside(((x + 0.5 - W / 2) / PX) * grow, ((y + 0.5 - H / 2) / PX) * grow) ? 1 : a;
  }
  return m;
}

/** Every picture: its colours, its painter, half its size in concept px, and a Taunt shield's own (`ccw`: a card-art width on it). */
const SOULS = { half: [150, 176] };
const LOOKS = {
  ...Object.fromEntries(Object.entries(RISE_RAMPS).map(([id, ramp]) => [id, { ramp, painter: risePainter, ...SOULS }])),
  execute: { ramp: EXECUTE_RAMP, painter: executePainter, ...SOULS },
  rebirth: { ramp: REBIRTH_RAMP, painter: rebirthPainter, half: [160, 188] },
  'rebirth-shield': { ramp: REBIRTH_RAMP, painter: (...a) => rebirthPainter(...a, true), half: [160, 188], shield: true, ccw: 156.9 },
};
const only = arg('only', '') ? new Set(arg('only').split(',')) : null, sheet = arg('sheet', '');
/** A look's painter at the picture's size. */
async function open({ ramp, painter, half, shield }) {
  const size = { W: 2 * Math.round(half[0] * PX), H: 2 * Math.round(half[1] * PX) };
  return { ...size, paint: painter(ramp, size.W, size.H, PX, await cardMask(size, shield)), raw: { raw: { width: size.W, height: size.H, channels: 4 } } };
}
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
if (sheet) {
  const pics = [], shown = Object.entries(LOOKS).filter(([id]) => !only || only.has(id)), CW = 2 * Math.round(160 * PX), CH = 2 * Math.round(188 * PX);
  for (const [c, [, look]] of shown.entries()) { const { paint, raw } = await open(look); for (let i = 0; i < 5; i++) pics.push({ input: await sharp(paint((i * LOOP) / 5), raw).png().toBuffer(), left: i * CW, top: c * CH }); }
  await sharp({ create: { width: CW * 5, height: CH * shown.length, channels: 4, background: '#5a4a3a' } }).composite(pics).png().toFile(sheet);
  process.exit(0);
}
for (const [id, look] of Object.entries(LOOKS)) {
  if (only && !only.has(id)) continue;
  const { ramp, ccw = CCW } = look, { W, H, paint, raw } = await open(look), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kwfx-rise-'));
  const mean = [1, 3, 5].map((i) => parseInt(ramp[2].slice(i, i + 2), 16));
  for (let i = 0; i < N; i++) {
    const f = paint(START + (i * LOOP) / N);
    // An all but transparent pixel carries no hue, only noise that costs bytes: it takes the look's own colour.
    for (let p = 0; p < f.length; p += 4) if (f[p + 3] <= 4) { f[p] = mean[0]; f[p + 1] = mean[1]; f[p + 2] = mean[2]; }
    if (i === 0) await sharp(f, raw).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(path.join(OUT, `${id}-still.webp`));
    await sharp(f, raw).png({ compressionLevel: 1 }).toFile(path.join(tmp, `${String(i).padStart(4, '0')}.png`));
  }
  // A whole picture every KEY frames: a browser that has dropped its decoder must decode from the last one to catch up, and with a single
  // one at the start that held a fight for up to 150 ms (traced 2026-12-22). They are not smoothed over time, so none of them reads as a blink.
  const file = path.join(OUT, `${id}.avif`);
  execFileSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', path.join(tmp, '%04d.png'),
    '-filter_complex', '[0:v]split[c0][a0];[c0]scale=out_color_matrix=bt709:out_range=full,format=yuv444p[c];[a0]alphaextract,scale=out_range=full,format=gray[a]',
    '-map', '[c]', '-map', '[a]', '-c:v', 'libaom-av1', '-crf', arg('crf', '40'), '-b:v', '0', '-g', String(KEY), '-keyint_min', String(KEY), '-aom-params', 'enable-keyframe-filtering=0', '-cpu-used', arg('cpu-used', '4'), '-row-mt', '1', '-threads', '4',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'iec61966-2-1', '-color_range', 'pc', '-loop', '0', '-f', 'avif', file], { stdio: 'inherit' });
  fs.rmSync(tmp, { recursive: true, force: true });
  const kb = (f) => fs.statSync(f).size;
  manifest.auras[id] = { w: +(W / PX / ccw).toFixed(4), h: +(H / PX / ccw).toFixed(4), px: [W, H], frames: N, fps: FPS, loopSec: LOOP / 1000, maxSpeedChangePct: 0, bytes: kb(file), stillBytes: kb(path.join(OUT, `${id}-still.webp`)) };
  console.log(`${id}: ${W} x ${H} px, ${N} frames, ${(kb(file) / 1024).toFixed(0)} KB`);
}
manifest.signature = auraSignature();
fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
