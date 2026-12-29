// Makes the pictures shown when a link to the site is pasted somewhere (1200x630), from a running copy of the site.
//   node apps/site/scripts/share-card.mjs <address of a running copy>            the home page, to public/share.jpg
//   node apps/site/scripts/share-card.mjs <address of a running copy> <update>   an update page, to public/share/<update>.jpg
// Each is the page's own top section without its buttons and small text.
// Needs Chrome (set CHROME_PATH if it is not in the default place).
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const [url, update] = process.argv.slice(2);
if (!url) {
  console.error('Give the address of a running copy of the site, for example a preview deploy.');
  process.exit(2);
}
const HOME = '.top .download, .top__pitch, .top__more { display: none !important; } .top__inner { justify-content: center !important; padding-top: 0 !important; }';
// A link's picture is often seen three inches wide, so an update's card is the name and the faces, as big as they fit.
// It leaves out the "Coming soon" tag: apps keep an old picture long after the update is out.
const UPDATE = `
  main, .bar, .cover__tag, .cover__summary, .cover__lede, .cover__soon, .cast span { display: none !important; }
  .cover { height: 660px !important; min-height: 0 !important; overflow: hidden !important; }
  .cover__in { padding: 34px 0 0 !important; }
  .cover__title { z-index: 3 !important; transform: none !important; }
  .lockup { font-size: 218px !important; }
  .cast { grid-template-columns: 1.45fr 1.45fr repeat(6, 1fr) !important; width: 1240px !important; margin: -34px -20px 0 !important; gap: 8px !important; }
  .cast li { grid-column: auto !important; }
  .cast a { height: 330px !important; padding: 6px !important; }
  .cast img { object-position: 50% 12% !important; }`;
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public', update ? `share/${update}.jpg` : 'share.jpg');
mkdirSync(path.dirname(out), { recursive: true });
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
try {
  // A little taller than the card, so the marker at the foot of the section falls outside it.
  // Twice the size, then scaled down: crisper edges on the art and the name.
  const page = await browser.newPage({ viewport: { width: 1200, height: 660 }, deviceScaleFactor: 2 });
  await page.goto(update ? new URL(`/patch-notes/${update}/`, url).href : url, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: update ? UPDATE : HOME });
  await page.evaluate((top) => Promise.all([...document.querySelectorAll(`${top} img`)].map((i) => i.decode().catch(() => undefined))), update ? '.cover' : '.top');
  await page.waitForTimeout(600);
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 630 } });
  const info = await sharp(png).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile(out);
  console.log(`${path.basename(out)} ${info.width}x${info.height} ${Math.round(info.size / 1024)} KB`);
} finally {
  await browser.close();
}
