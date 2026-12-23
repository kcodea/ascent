/**
 * Bakes the three soft lights of the DRIFT COALESCE (`packages/ui/src/coalesceDrift.ts`, R-PLAY-FREE-FALL-01):
 *
 *   frames/coalesce-wire.webp   the plate's own lines, glowing
 *   frames/coalesce-halo.webp   the breath of light round the plate
 *   frames/coalesce-ring.webp   the breath of light round the minion's oval
 *
 * They are blurs and hundreds of soft puffs over FIXED art, so they are drawn once here (in headless Chrome, for its
 * canvas `filter`) and the game only moves, scales and fades them. Re-run after changing the plate art:
 *
 *   npm run glow:coalesce        (CHROME_PATH picks the browser)
 *
 * Each picture is the shape's box plus half its width on every side (`COALESCE_PAD` in the module).
 */
import fs from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const FRAMES = resolve(dirname(fileURLToPath(import.meta.url)), '../apps/web/public/frames');
const chrome = process.env.CHROME_PATH ?? ['C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
if (!chrome) throw new Error('No Chrome found: set CHROME_PATH.');
const uri = (f) => `data:image/webp;base64,${fs.readFileSync(resolve(FRAMES, f)).toString('base64')}`;

const browser = await chromium.launch({ executablePath: chrome, headless: true });
try {
  const page = await browser.newPage();
  const out = await page.evaluate(async ({ plateSrc, wireSrc }) => {
    const PAD = 0.5;
    const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
    const [plate, wire] = [await load(plateSrc), await load(wireSrc)];
    const rnd = (i, s) => { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); };
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

    /** The breath: wide, faint puffs laid along the shape's edge, hollow in the middle. */
    const breath = (shape) => {
      const P = { core: '#f4fbff', mid: '#a4dcff', deep: '#3a97f0' };
      const w = 200, h = Math.round(w * (shape === 'plate' ? 1.555 : 1.27)), W = w * (1 + 2 * PAD), H = h + w * 2 * PAD;
      const sil = (col, s) => {
        const [c, g] = canvas(W, H);
        if (shape === 'plate') g.drawImage(plate, W / 2 - (w * s) / 2, H / 2 - (h * s) / 2, w * s, h * s);
        else { g.beginPath(); g.ellipse(W / 2, H / 2, (w / 2) * s, (h / 2) * s, 0, 0, 7); g.fill(); }
        g.globalCompositeOperation = 'source-in'; g.fillStyle = col; g.fillRect(0, 0, W, H);
        return c;
      };
      const px = sil('#fff', 1).getContext('2d').getImageData(0, 0, W, H).data;
      const rim = (a) => {
        let r = Math.hypot(w, h) * 0.55;
        for (; r > 20; r -= 1.5) if (px[(((H / 2 + Math.sin(a) * r) | 0) * W + ((W / 2 + Math.cos(a) * r) | 0)) * 4 + 3] > 128) break;
        return r;
      };
      const [c, g] = canvas(W, H);
      g.filter = 'blur(16px)'; g.globalAlpha = 0.5; g.drawImage(sil(P.deep, 1.02), 0, 0); g.filter = 'none';
      for (let i = 0; i < 70; i++) {
        const a = ((i + rnd(i, 2)) / 70) * Math.PI * 2, r = rim(a) + w * (-0.03 + 0.1 * rnd(i, 3));
        const x = W / 2 + Math.cos(a) * r, y = H / 2 + Math.sin(a) * r, z = w * (0.07 + 0.15 * rnd(i, 4));
        const q = g.createRadialGradient(x, y, 0, x, y, z);
        q.addColorStop(0, rnd(i, 6) > 0.45 ? P.mid : P.core); q.addColorStop(0.35, `${P.mid}8c`); q.addColorStop(1, `${P.deep}00`);
        g.globalAlpha = 0.1 + 0.34 * rnd(i, 5); g.fillStyle = q; g.fillRect(x - z, y - z, 2 * z, 2 * z);
      }
      g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.filter = 'blur(12px)';
      g.drawImage(sil('#000', 0.88), 0, 0); g.drawImage(sil('#000', 0.8), 0, 0);
      if (shape === 'plate') { // it leans to the open side of the hand
        g.filter = 'none'; g.globalCompositeOperation = 'destination-in';
        const q = g.createLinearGradient(w * PAD * 0.4, 0, w * PAD + w * 0.45, 0);
        q.addColorStop(0, 'rgba(0,0,0,.12)'); q.addColorStop(1, '#000'); g.fillStyle = q; g.fillRect(0, 0, W, H);
      }
      return c;
    };

    /** The plate's lines in the arcane gradient, with one wide glow. */
    const lines = () => {
      const w = 240, h = Math.round(w * 1.555), o = w * PAD, W = w + 2 * o, H = h + 2 * o;
      const [t, q] = canvas(W, H), p1 = (50 - 31 * 0.64) / 100, L = q.createLinearGradient(o, 0, o + w, 0);
      for (const [s, col] of [[0, '#75d6ff'], [p1, '#b3e2ff'], [0.5, '#c7e9ff'], [1 - p1, '#b3e2ff'], [1, '#75d6ff']]) L.addColorStop(s, col);
      q.drawImage(wire, o, o, w, h); q.globalCompositeOperation = 'source-in'; q.fillStyle = L; q.fillRect(0, 0, W, H);
      const [c, k] = canvas(W, H);
      k.filter = 'drop-shadow(0 0 94px #b3e2ffd9)'; k.drawImage(t, 0, 0);
      return c;
    };
    const b64 = (c) => c.toDataURL('image/webp', 0.9).split(',')[1];
    return { wire: b64(lines()), halo: b64(breath('plate')), ring: b64(breath('oval')) };
  }, { plateSrc: uri('cardplate-standard.webp'), wireSrc: uri('cardplate-wire.webp') });
  for (const [k, v] of Object.entries(out)) {
    const file = resolve(FRAMES, `coalesce-${k}.webp`), buf = Buffer.from(v, 'base64');
    fs.writeFileSync(file, buf);
    console.log(`${file}  ${(buf.length / 1024).toFixed(1)} KB`);
  }
} finally { await browser.close(); }
