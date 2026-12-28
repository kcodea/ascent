/**
 * BLOODY ALE, its sword (R-FX-BLOODY-ALE-01): paints the sword on the mug as magic gone hard into `packages/ui/src/bloodyAle/sword.webp`,
 * 512 px, point DOWN as it is on the mug (the game turns it over).
 *
 *   node scripts/bake-bloody-ale.mjs
 *
 * The outline is traced from the painting, half of it, mirrored about x = 510. The glow is built from a pure RED silhouette: blurring the
 * white blade made a pink haze. The groove, the ring round the middle diamond and the gaps at the guard are cut through every layer, so
 * the minion shows through them.
 * Baked, not painted in the game: it needs the canvas blur filter, which Safari (the iPhone app) does not have.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const OUT = new URL('../packages/ui/src/bloodyAle/sword.webp', import.meta.url);

const paint = async () => {
  const S = 512, TAU = Math.PI * 2, [HI, MID, LOW] = ['#ffffff', '#ffe9df', '#ffc4b4'], GLOW = '#ff0a0a';
  const rnd = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
  const R = (a, b) => rnd(a * 7919 + b * 104729 + 17);
  const canvas = () => { const c = document.createElement('canvas'); c.width = c.height = S; return [c, c.getContext('2d')]; };
  const grip = [[510, 160], [568, 235], [537, 262], [542, 409], [510, 386]];
  const guard = [[510, 402], [553, 439], [634, 463], [652, 432], [686, 498], [662, 548], [648, 514], [628, 497], [558, 478], [510, 521]];
  const blade = [[521, 533], [556, 494], [564, 506], [567, 700], [575, 850], [510, 960], [510, 852], [521, 800]];
  const outline = [[510, 160], [568, 235], [537, 262], [542, 420], [553, 439], [634, 463], [652, 432], [686, 498], [662, 548], [648, 514], [628, 497], [560, 482], [564, 506], [567, 700], [575, 850], [510, 960]];
  const other = (L) => L.map(([x, y]) => [1020 - x, y]), whole = (L) => [...L, ...other(L).reverse()];
  const trace = (g, L) => { g.beginPath(); L.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](S / 2 + (x - 510) * 0.56, S / 2 + (y - 560) * 0.56)); g.closePath(); };
  const fill = (g, L, f) => { trace(g, L); g.fillStyle = f; g.fill(); };

  // what is open: everything inside the outline that is not metal, and the ring round the diamond
  const [open, o] = canvas();
  const cut = (L, op) => { o.globalCompositeOperation = op; fill(o, L, '#000'); };
  cut(whole(outline), 'source-over');
  for (const L of [whole(grip), whole(guard), blade, other(blade)]) cut(L, 'destination-out');
  cut([[510, 424], [542, 460], [510, 496], [478, 460]], 'source-over');
  cut([[510, 440], [528, 460], [510, 480], [492, 460]], 'destination-out');
  const hollow = (g) => { g.save(); g.globalAlpha = 1; g.filter = 'none'; g.shadowColor = 'transparent'; g.globalCompositeOperation = 'destination-out'; g.drawImage(open, 0, 0); g.restore(); };

  // the sword, flat
  const [flat, f] = canvas();
  f.shadowColor = GLOW;
  for (const b of [26, 9]) { f.shadowBlur = b; fill(f, whole(outline), MID); }
  f.shadowColor = 'transparent';
  fill(f, whole(outline), MID); fill(f, whole(grip), MID); fill(f, whole(guard), MID); fill(f, blade, MID); fill(f, other(blade), HI);
  fill(f, [[510, 160], [452, 235], [483, 262], [510, 240]], HI); fill(f, [[510, 240], [483, 262], [478, 409], [510, 386]], HI);
  fill(f, [[510, 402], [467, 439], [386, 463], [392, 497], [462, 478], [510, 460]], HI); fill(f, [[368, 432], [334, 498], [386, 463]], HI);
  fill(f, [[652, 432], [686, 498], [634, 463]], HI); fill(f, [[510, 850], [575, 850], [510, 960]], LOW); fill(f, [[510, 852], [557, 815], [575, 850]], HI);
  hollow(f);

  const dyed = (src, colour) => { const [c, g] = canvas(); g.drawImage(src, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = colour; g.fillRect(0, 0, S, S); return c; };
  // its bright rim
  const [rim, h] = canvas();
  h.drawImage(dyed(flat, '#fff'), 0, 0); h.globalCompositeOperation = 'destination-out'; h.filter = 'blur(7px)'; h.drawImage(flat, 0, 0);
  // facets inside it
  const [facets, q] = canvas();
  q.drawImage(flat, 0, 0); q.globalCompositeOperation = 'source-atop';
  for (let k = 0; k < 46; k++) {
    const x = S * R(k, 3), y = S * R(k, 4), a = TAU * R(k, 5), z = 40 + 90 * R(k, 6);
    q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); q.lineTo(x + Math.cos(a + 0.9) * z * 0.7, y + Math.sin(a + 0.9) * z * 0.7); q.closePath();
    q.globalAlpha = 0.10 + 0.16 * R(k, 7); q.fillStyle = k % 2 ? '#fff' : '#ffd2c4'; q.fill();
  }
  // a thin red line hugging the metal
  const [line, l] = canvas(), red = dyed(flat, '#ff1408');
  for (let k = 0; k < 12; k++) l.drawImage(red, Math.cos((k / 12) * TAU) * 3, Math.sin((k / 12) * TAU) * 3);
  l.globalCompositeOperation = 'destination-out'; l.drawImage(red, 0, 0);
  const [edge, e] = canvas();
  e.shadowColor = '#ff1a10';
  for (const b of [14, 5]) { e.shadowBlur = b; e.drawImage(line, 0, 0); }
  hollow(e);

  const [out, g] = canvas(), light = dyed(flat, '#ff0808');
  for (const [blur, alpha] of [[20, 0.95], [6, 1], [16, 0.8], [9, 0.7]]) { g.filter = `blur(${blur}px)`; g.globalAlpha = alpha; g.drawImage(light, 0, 0); }
  g.filter = 'none'; g.globalAlpha = 0.95; g.drawImage(facets, 0, 0);
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.9; g.drawImage(rim, 0, 0);
  hollow(g);
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 0.5; g.drawImage(edge, 0, 0);
  return out.toDataURL('image/webp', 0.94);
};

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const url = await page.evaluate(paint);
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(OUT, bytes);
  console.log(`sword.webp: ${(bytes.length / 1024).toFixed(0)} KB`);
} finally { await browser.close(); }
