/**
 * THE PHONE APPS' ICON AND OPENING SCREEN (owner 2026-12-15: "how can i add our icon to the app and stuff").
 *
 *   node scripts/mobile-icons.mjs
 *
 * Draws every size both apps need from the two pictures Mike picked (2026-12-15, the painterly gold A):
 *   apps/mobile/art/icon.png  the A on near-black with its glow, square and opaque: the iPhone icon, Android's older square icon and
 *                             the store icons
 *   apps/mobile/art/mark.png  the same A alone, transparent: Android's round and layered icons, the opening screen
 *
 * Change a picture, run this, commit the results. A new icon reaches players only with a new build of the app itself
 * (docs/mobile-release.md), never with a game update.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(ROOT, ...p);
const FULL = at('apps/mobile/art/icon.png');
const MARK = at('apps/mobile/art/mark.png');
const RES = at('apps/mobile/android/app/src/main/res');
const IOS = at('apps/mobile/ios/App/App/Assets.xcassets');
/** The boot page's and the app window's own background, so the opening screen runs into the first page. */
const BOOT_BG = '#070d1c';
/** The icon picture's own background colour, so the layered icon matches it. */
const ICON_BG = '#08080c';

const save = async (img, file) => { mkdirSync(path.dirname(file), { recursive: true }); writeFileSync(file, await img.png({ compressionLevel: 9 }).toBuffer()); };
const opaque = (size) => sharp(FULL).resize(size, size).flatten({ background: ICON_BG }).removeAlpha();

/** The gold A, trimmed to its own edges, `h` px tall, centred on a w x height canvas of `bg` (or transparent). */
async function mark(w, height, h, bg) {
  const a = await sharp(MARK).trim().resize({ height: Math.round(h) }).png().toBuffer();
  const base = sharp({ create: { width: w, height, channels: 4, background: bg ?? { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: a, gravity: 'centre' }]);
  return sharp(await base.png().toBuffer());
}
async function round(size) {
  const hole = Buffer.from(`<svg width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}"/></svg>`);
  // The A is smaller than on the square icon: its feet must clear the circle.
  return sharp(await (await mark(size, size, size * 0.6, ICON_BG)).png().toBuffer()).composite([{ input: hole, blend: 'dest-in' }]);
}

// iPhone: one 1024 icon, no transparency (Apple refuses it), square (Apple rounds it).
await save(opaque(1024), path.join(IOS, 'AppIcon.appiconset/AppIcon-512@2x.png'));
// The opening screen fills the window by its middle band, so the mark stays well inside it.
for (const n of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) await save((await mark(2732, 2732, 480, BOOT_BG)).flatten({ background: BOOT_BG }).removeAlpha(), path.join(IOS, 'Splash.imageset', n));

// Android: older phones use the flat icons; newer ones cut their own shape out of two layers (108dp, the middle 66dp safe).
for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
  await save(opaque(48 * k), path.join(RES, `mipmap-${d}/ic_launcher.png`));
  await save(await round(48 * k), path.join(RES, `mipmap-${d}/ic_launcher_round.png`));
  await save(await mark(108 * k, 108 * k, 43 * k), path.join(RES, `mipmap-${d}/ic_launcher_foreground.png`));
}
const bgFile = path.join(RES, 'values/ic_launcher_background.xml');
writeFileSync(bgFile, readFileSync(bgFile, 'utf8').replace(/(<color name="ic_launcher_background">)[^<]*/, `$1${ICON_BG}`));
// Each opening picture keeps the size it already has.
for (const dir of ['drawable', ...['land', 'port'].flatMap((o) => ['mdpi', 'hdpi', 'xhdpi', 'xxhdpi', 'xxxhdpi'].map((d) => `drawable-${o}-${d}`))]) {
  const f = path.join(RES, dir, 'splash.png');
  const { width, height } = await sharp(readFileSync(f)).metadata();
  await save((await mark(width, height, Math.min(width, height) * 0.36, BOOT_BG)).flatten({ background: BOOT_BG }).removeAlpha(), f);
}

// What the store listings ask for, beside the listing drafts.
await save(opaque(1024), at('docs/store/icon-apple-1024.png'));
await save(opaque(512), at('docs/store/icon-google-512.png'));
console.log('mobile icons written');
