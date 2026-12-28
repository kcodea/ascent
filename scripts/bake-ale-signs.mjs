/**
 * THE CRYSTAL SIGNS (R-FX-GOLDEN-ALE-01): paints the symbol on an Ale's mug as magic gone hard (a see-through body, facets inside it, a
 * bright rim, light bleeding out) into one picture, 512 px a sign, side by side: `packages/ui/src/aleSigns/signs.webp`.
 *
 *   node scripts/bake-ale-signs.mjs
 *
 * Baked, not painted in the game: it needs the canvas blur filter, which Safari (the iPhone app) does not have.
 * A NEW SIGN: add its painter to `SIGNS` below and its name, in the same order, to `SIGNS` in `aleSigns/signMesh.ts`.
 */
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const OUT = new URL('../packages/ui/src/aleSigns/signs.webp', import.meta.url);

const paint = async () => {
  const S = 512, TAU = Math.PI * 2;
  const rnd = (n) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; };
  const R = (a, b) => rnd(a * 7919 + b * 104729 + 17);
  const canvas = (w = S) => { const c = document.createElement('canvas'); c.width = w; c.height = S; return [c, c.getContext('2d')]; };

  /** Each sign: its glow colour, and a painter that draws it flat. */
  const SIGNS = {
    /** Golden Ale: a four-point star inside a double ring. */
    mine: {
      glow: '#ffb300',
      paint(g, ink) {
        const [hi, mi, lo] = ['#fffbe0', '#ffd23c', '#f08a00'], cx = 315, cy = 360, k = 1.12;
        const p = (x, y) => [S / 2 + (x - cx) * k, S / 2 + (y - cy) * k];
        const poly = (L, f) => { g.beginPath(); L.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...p(...q))); g.closePath(); g.fillStyle = f; g.fill(); };
        const ring = (r, w, s) => { g.beginPath(); g.arc(S / 2, S / 2, r * k, 0, TAU); g.lineWidth = w * k; g.strokeStyle = s; g.stroke(); };
        ring(174, 46, 'rgba(255,150,10,.55)');
        ink(() => { ring(194, 10, mi); ring(154, 8, mi); });
        ring(194, 4, hi); ring(154, 3, hi);
        const T = [[315, 217], [455, 360], [315, 503], [175, 360]], N = [[352, 323], [352, 397], [278, 397], [278, 323]];
        ink(() => poly([T[0], N[0], T[1], N[1], T[2], N[2], T[3], N[3]], mi));
        for (let i = 0; i < 4; i++) { poly([[cx, cy], T[i], N[i]], [mi, lo, lo, hi][i]); poly([[cx, cy], T[i], N[(i + 3) % 4]], [hi, mi, lo, mi][i]); }
      },
    },
    /** Defensive Ale: a shield with a spark at its heart. */
    health: {
      glow: '#12c776',
      paint(g, ink) {
        const [hi, mi] = ['#ffffff', '#c8ffd9'], cx = 330, cy = 338, k = 1.08;
        const p = (x, y) => [S / 2 + (x - cx) * k, S / 2 + (y - cy) * k];
        const O = (j) => {
          const P = (x, y) => p(cx + (x - cx) * j, cy + (y - cy) * j);
          g.moveTo(...P(330, 133)); g.quadraticCurveTo(...P(385, 205), ...P(487, 222));
          g.bezierCurveTo(...P(490, 370), ...P(430, 480), ...P(330, 543)); g.bezierCurveTo(...P(230, 480), ...P(170, 370), ...P(173, 222));
          g.quadraticCurveTo(...P(275, 205), ...P(330, 133)); g.closePath();
        };
        const frame = (f) => { g.beginPath(); O(1); O(0.82); g.fillStyle = f; g.fill('evenodd'); };
        const glass = g.createLinearGradient(0, 90, 0, 430);
        glass.addColorStop(0, 'rgba(70,240,160,.42)'); glass.addColorStop(1, 'rgba(16,150,100,.22)');
        g.beginPath(); O(0.84); g.fillStyle = glass; g.fill();
        ink(() => frame(mi));
        g.save(); g.beginPath(); g.rect(0, 0, S / 2, S); g.clip(); frame(hi); g.restore();
        ink(() => { g.beginPath(); [[330, 290], [336, 330], [364, 338], [336, 346], [330, 392], [324, 346], [296, 338], [324, 330]].forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...p(...q))); g.closePath(); g.fillStyle = hi; g.fill(); });
      },
    },
  };

  /** The treatment every sign gets. */
  const crystal = (src, glow) => {
    const [out, g] = canvas(), [rim, h] = canvas(), [facets, q] = canvas();
    h.drawImage(src, 0, 0); h.globalCompositeOperation = 'source-in'; h.fillStyle = '#fff'; h.fillRect(0, 0, S, S);
    h.globalCompositeOperation = 'destination-out'; h.filter = 'blur(7px)'; h.drawImage(src, 0, 0);
    q.drawImage(src, 0, 0); q.globalCompositeOperation = 'source-atop';
    for (let k = 0; k < 46; k++) {
      const x = S * R(k, 3), y = S * R(k, 4), a = TAU * R(k, 5), z = 40 + 90 * R(k, 6);
      q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * z, y + Math.sin(a) * z); q.lineTo(x + Math.cos(a + 0.9) * z * 0.7, y + Math.sin(a + 0.9) * z * 0.7); q.closePath();
      q.globalAlpha = 0.10 + 0.16 * R(k, 7); q.fillStyle = k % 2 ? '#fff' : glow; q.fill();
    }
    g.filter = 'blur(20px)'; g.globalAlpha = 0.6; g.drawImage(src, 0, 0);
    g.filter = 'blur(6px)'; g.globalAlpha = 0.5; g.drawImage(src, 0, 0);
    g.filter = 'none'; g.globalAlpha = 0.62; g.drawImage(facets, 0, 0);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.9; g.drawImage(rim, 0, 0);
    return out;
  };

  const names = Object.keys(SIGNS), [sheet, s] = canvas(S * names.length);
  names.forEach((name, i) => {
    const { glow, paint: draw } = SIGNS[name], [flat, g] = canvas();
    draw(g, (f) => { g.save(); g.shadowColor = glow; g.shadowBlur = 26; f(); g.shadowBlur = 9; f(); g.restore(); f(); });
    s.drawImage(crystal(flat, glow), i * S, 0);
  });
  return sheet.toDataURL('image/webp', 0.94);
};

const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const url = await page.evaluate(paint);
  const bytes = Buffer.from(url.split(',')[1], 'base64');
  writeFileSync(OUT, bytes);
  console.log(`signs.webp: ${(bytes.length / 1024).toFixed(0)} KB`);
} finally { await browser.close(); }
