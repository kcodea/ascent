/**
 * Bakes Reinforcing Ale's crystal gauntlet (packages/ui/src/aleFist/fist.webp) from its cut-out off the mug (scripts/ale-fist-cutout.webp).
 * Run: node scripts/bake-ale-fist.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
const src = 'scripts/ale-fist-cutout.webp', out = 'packages/ui/src/aleFist/fist.webp';
const b = await chromium.launch({ channel: 'chrome' });
try {
  const p = await b.newPage();
  const url = await p.evaluate(async (d) => {
    const im = new Image(); im.src = d; await im.decode();
    const S = 512, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
    const [src, a] = mk(), k = Math.min(S / im.width, S / im.height) ; a.imageSmoothingQuality='high'; a.drawImage(im, (S - im.width * k) / 2, (S - im.height * k) / 2, im.width * k, im.height * k);
    const [out, g] = mk(), [rim, h] = mk();
    h.drawImage(src, 0, 0); h.globalCompositeOperation = 'source-in'; h.fillStyle = '#fff'; h.fillRect(0, 0, S, S);
    h.globalCompositeOperation = 'destination-out'; h.filter = 'blur(7px)'; h.drawImage(src, 0, 0);
    g.filter = 'blur(20px)'; g.globalAlpha = .6; g.drawImage(src, 0, 0); g.filter = 'blur(6px)'; g.globalAlpha = .5; g.drawImage(src, 0, 0);
    g.filter = 'none'; g.globalAlpha = .92; g.drawImage(src, 0, 0); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .5; g.drawImage(rim, 0, 0);
    return out.toDataURL('image/webp', .92);
  }, 'data:image/webp;base64,' + readFileSync(src).toString('base64'));
  writeFileSync(out, Buffer.from(url.split(',')[1], 'base64'));
} finally { await b.close(); }
