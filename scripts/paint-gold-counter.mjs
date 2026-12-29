/**
 * THE GOLD COUNTER (R-GOLD-COUNTER-COIN-01): paints the coin behind the number, face on, as `packages/ui/src/goldFountain/counter.webp`.
 *
 *   node scripts/paint-gold-counter.mjs
 *
 * `goldFountain/coin.webp` beside it, the coin that flies, is 40 pictures (8 across, 128 px each) of half a turn of a 3D coin with the same
 * rim, plus the star of the game's Gold icon.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import sharp from 'sharp';

const paint = () => {
  const T = Math.PI * 2, R = 250, c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 512; g.translate(256, 256);
  const lin = (r, ...s) => { const l = g.createLinearGradient(-r * 0.6, -r, r * 0.6, r); s.forEach((k, i) => l.addColorStop(i / (s.length - 1), k)); return l; };
  const disc = (r, f) => { g.fillStyle = f; g.beginPath(); g.arc(0, 0, r, 0, T); g.fill(); };
  const line = (r, f) => { g.lineWidth = 5; g.strokeStyle = f; g.beginPath(); g.arc(0, 0, r, 0, T); g.stroke(); };
  // the rim: gold, with soft bands of light round it
  disc(R, '#6b3c06'); disc(R - 7, lin(R, '#fff3b8', '#ffd04a', '#e59a18', '#b06a0a'));
  const q = g.createConicGradient(-2.4, 0, 0);
  for (const [k, o] of [['#fffbe0', 0], ['#fffbe000', 0.09], ['#7a430400', 0.3], ['#7a430488', 0.42], ['#7a430400', 0.52], ['#fff0a8aa', 0.6], ['#fff0a800', 0.68], ['#7a430444', 0.82], ['#fffbe000', 0.92], ['#fffbe0', 1]]) q.addColorStop(o, k);
  disc(R - 7, q); disc(R - 46, '#7a4506');
  // the face, sunk into it
  const F = R - 52, v = g.createRadialGradient(0, 0, F * 0.5, 0, 0, F);
  disc(F, lin(F, '#d98f14', '#f3b22c', '#ffd65c', '#ffe792')); v.addColorStop(0, '#a55c0000'); v.addColorStop(1, '#a55c0077'); disc(F, v);
  line(R - 10, lin(R, '#fffbe8', '#fff3b800', '#6b3c0600', '#5d3503aa')); line(R - 48, lin(R, '#5d3503', '#8a520788', '#fff3b800', '#fff3b8'));
  return c.toDataURL('image/png');
};

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' });
const png = Buffer.from((await (await browser.newPage()).evaluate(paint)).split(',')[1], 'base64');
await browser.close();
writeFileSync(new URL('../packages/ui/src/goldFountain/counter.webp', import.meta.url), await sharp(png).resize(384).webp({ quality: 92, alphaQuality: 95 }).toBuffer());
