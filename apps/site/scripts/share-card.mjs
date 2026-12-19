// Makes public/share.jpg, the picture shown when the site's link is pasted somewhere (1200x630): the top section's
// scene with the logo and the name, without the button, the pitch or the scroll cue.
//   node apps/site/scripts/share-card.mjs <address of a running copy of the site>
// Needs Chrome (set CHROME_PATH if it is not in the default place).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const url = process.argv[2];
if (!url) {
  console.error('Give the address of a running copy of the site, for example a preview deploy.');
  process.exit(2);
}
const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../public/share.jpg');
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' });
try {
  // A little taller than the card, so the marker at the foot of the section falls outside it.
  // Twice the size, then scaled down: crisper edges on the art and the name.
  const page = await browser.newPage({ viewport: { width: 1200, height: 660 }, deviceScaleFactor: 2 });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: '.top .download, .top__pitch, .top__more { display: none !important; } .top__inner { justify-content: center !important; padding-top: 0 !important; }' });
  await page.evaluate(() => Promise.all([...document.querySelectorAll('.top img')].map((i) => i.decode().catch(() => undefined))));
  await page.waitForTimeout(600);
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 1200, height: 630 } });
  const info = await sharp(png).resize(1200, 630).jpeg({ quality: 86, mozjpeg: true }).toFile(out);
  console.log(`share.jpg ${info.width}x${info.height} ${Math.round(info.size / 1024)} KB`);
} finally {
  await browser.close();
}
