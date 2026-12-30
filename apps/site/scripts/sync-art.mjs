// Copies the game's art into apps/site/public/art/ per src/artManifest.json. An entry is either a source path (copied
// as is) or { src, width, format } (resized to that width and re-encoded with sharp, for art shown far smaller than
// its source). `cut: [width, at]` then keeps only that wide a strip of it, `at` of the way across (0 left, 1 right): what a
// tall phone screen shows of a wide painting drawn with `object-position: <at>`.
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const SITE = fileURLToPath(new URL('..', import.meta.url));
const REPO = resolve(SITE, '../..');
const manifest = JSON.parse(readFileSync(resolve(SITE, 'src/artManifest.json'), 'utf8'));

let written = 0;
for (const [key, entry] of Object.entries(manifest)) {
  const src = typeof entry === 'string' ? entry : entry.src;
  const from = resolve(REPO, src);
  if (!existsSync(from)) {
    console.error(`sync-art: missing source for "${key}": ${src}`);
    process.exit(1);
  }
  const to = resolve(SITE, 'public/art', key);
  if (existsSync(to) && statSync(to).mtimeMs >= statSync(from).mtimeMs) continue;
  mkdirSync(dirname(to), { recursive: true });
  if (typeof entry === 'string') copyFileSync(from, to);
  else {
    let art = sharp(from).resize({ width: entry.width });
    if (entry.cut) {
      const { data, info } = await art.png().toBuffer({ resolveWithObject: true });
      const [width, at] = entry.cut;
      art = sharp(data).extract({ left: Math.round((info.width - width) * at), top: 0, width, height: info.height });
    }
    await art.toFormat(entry.format).toFile(to);
  }
  written++;
}
console.log(`sync-art: ${written} written, ${Object.keys(manifest).length - written} up to date`);
