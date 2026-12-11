// Builds the site's browser tab icon and phone home-screen icon from the owner's logo file.
// Run by hand when the logo changes:
//   node scripts/build-icons.mjs "<logo file>"
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const LOGO = process.argv[2];
if (!LOGO) throw new Error('usage: node scripts/build-icons.mjs "<logo file>"');
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public');
const NIGHT = '#0d1220'; // --night in tokens.css

// The mark, trimmed, fitted inside a square of `size` with `inset` of clear room on every side.
async function mark(size, inset) {
  const box = Math.round(size * (1 - inset * 2));
  return sharp(LOGO).trim().resize(box, box, { fit: 'inside' }).png().toBuffer();
}

// Tab icon: the mark alone on a clear background, so it sits on a light or dark tab strip.
await sharp({ create: { width: 192, height: 192, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: await mark(192, 0.03) }])
  .png({ compressionLevel: 9 })
  .toFile(path.join(OUT, 'icon-192.png'));

// Home-screen icon: phones fill a clear background with black, so this one carries the page's night colour.
await sharp({ create: { width: 180, height: 180, channels: 4, background: NIGHT } })
  .composite([{ input: await mark(180, 0.16) }])
  .flatten({ background: NIGHT })
  .png({ compressionLevel: 9 })
  .toFile(path.join(OUT, 'apple-touch-icon.png'));

console.log('icon-192.png, apple-touch-icon.png');
