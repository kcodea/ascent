/**
 * THE ASCENT LOGO, EVERYWHERE THE GAME AND THE PC APP SHOW IT (owner 2026-12-15: "i want to use this for our logo").
 *
 *   node scripts/logo-art.mjs && node scripts/make-icon.mjs
 *
 * Draws each picture from the two sources in apps/mobile/art (icon.png: the A on near-black with its glow; mark.png:
 * the same A alone). Every picture keeps its file name, its size and the place the A sits in it, so no screen moves.
 * The phone apps: scripts/mobile-icons.mjs. The website: apps/site/scripts/build-icons.mjs and build-hero-art.mjs.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (p) => path.join(ROOT, p);
const FULL = at('apps/mobile/art/icon.png');
const MARK = at('apps/mobile/art/mark.png');
const CLEAR = { r: 0, g: 0, b: 0, alpha: 0 };

/** The A alone on a clear w x h canvas, filling the box [left, top, right, bottom] by height, centred across it. */
async function inBox(w, h, [l, t, r, b]) {
  const a = await sharp(MARK).resize(r - l + 1, b - t + 1, { fit: 'inside' }).png().toBuffer({ resolveWithObject: true });
  const left = Math.round(l + (r - l + 1 - a.info.width) / 2);
  return sharp(await sharp({ create: { width: w, height: h, channels: 4, background: CLEAR } }).composite([{ input: a.data, left, top: b + 1 - a.info.height }]).png().toBuffer());
}
const png = async (img, file) => writeFileSync(at(file), await img.png({ compressionLevel: 9 }).toBuffer());
const webp = async (img, file) => writeFileSync(at(file), await img.webp({ quality: 90, alphaQuality: 100 }).toBuffer());

// The loading screen, and the title screen with hero select. Same picture, two files (they load at different times).
// A palette keeps them near the old download size: both are on the first-paint path.
for (const f of ['apps/web/public/ascenticon.png', 'apps/web/public/frames/title-logo.png']) {
  const img = await inBox(1254, 1254, [127, 104, 1127, 1141]);
  writeFileSync(at(f), await img.png({ compressionLevel: 9, palette: true, quality: 95, effort: 10, dither: 1 }).toBuffer());
}
// The emblem between the launcher and the menu; the backs of the cards in pack opening.
await webp(await inBox(1044, 1080, [0, 0, 1043, 1079]), 'apps/web/public/enter-logo.webp');
await webp(await inBox(617, 640, [0, 0, 616, 639]), 'apps/web/public/packs/ascent-logo.webp');
// Browser tab and home-screen icons of the web build.
for (const [size, f] of [[512, 'icon-512.png'], [192, 'icon-192.png'], [180, 'apple-touch-icon.png']]) await png(sharp(FULL).resize(size, size).removeAlpha(), `apps/web/public/${f}`);
// The PC app's window and taskbar icon (make-icon.mjs turns it into icon.ico), and the launcher's own mark.
await png(sharp(FULL).resize(1024, 1024).removeAlpha(), 'apps/desktop/icon.png');
await webp(await inBox(160, 160, [16, 13, 143, 145]), 'apps/desktop/launcher/art/logo-icon.webp');
console.log('logo art written');
