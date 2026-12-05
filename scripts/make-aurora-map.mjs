// Makes packages/ui/src/skinFinish/maps/aurora.webp: the tileable WISP map the Aurora foil is seen through
// (skinFinish.css, `data-sf-holo="aurora"`). White, with the wisps in the alpha channel: soft cloud streaks running
// lower-left to upper-right, over a low floor so the foil is never fully absent. Deterministic (a fixed seed), so a
// re-run writes the same file.   usage: node scripts/make-aurora-map.mjs [preview.png]
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const N = 512;
// a small seeded hash (no Math.random: the map must be reproducible)
const hash = (x, y, s) => { let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
// value noise, periodic in px by py lattice cells
const noise = (x, y, px, py, s) => {
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = fade(x - x0), fy = fade(y - y0);
  const w = (v, p) => ((v % p) + p) % p;
  const a = hash(w(x0, px), w(y0, py), s), b = hash(w(x0 + 1, px), w(y0, py), s);
  const c = hash(w(x0, px), w(y0 + 1, py), s), d = hash(w(x0 + 1, px), w(y0 + 1, py), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
};
// u runs ACROSS the streaks, v ALONG them. Both wrap when x or y moves by N, so the map tiles.
const fbm = (u, v, s) => {
  let sum = 0, amp = 0.5, tot = 0;
  for (let o = 0; o < 4; o++) { const fu = 5 << o, fv = 1 << o; sum += amp * noise(u * fu, v * fv, fu, fv, s + o); tot += amp; amp *= 0.5; }
  return sum / tot;
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const data = Buffer.alloc(N * N * 4);
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  let u = (x + y) / N, v = (x - y) / N;
  // bend the streaks (a periodic warp), so they read as drifting cloud, not ruled lines
  const wu = 0.16 * (noise(u * 2, v * 2, 2, 2, 90) - 0.5) + 0.07 * (noise(u * 5, v * 3, 5, 3, 91) - 0.5);
  const wv = 0.12 * (noise(u * 3, v * 2, 3, 2, 92) - 0.5);
  u += wu; v += wv;
  const body = smooth(0.3, 0.6, fbm(u, v, 11));                   // the broad cloud bands
  const ridge = Math.pow(1 - Math.abs(2 * fbm(u * 1, v, 47) - 1), 6); // thin bright filaments inside them
  const a = Math.min(1, 0.16 + 0.62 * body + 0.5 * ridge * (0.3 + 0.7 * body));
  const i = (y * N + x) * 4;
  data[i] = data[i + 1] = data[i + 2] = 255; data[i + 3] = Math.round(a * 255);
}

(async () => {
  const out = path.join(__dirname, '..', 'packages', 'ui', 'src', 'skinFinish', 'maps', 'aurora.webp');
  await sharp(data, { raw: { width: N, height: N, channels: 4 } }).webp({ quality: 80, alphaQuality: 80 }).toFile(out);
  console.log('wrote', out);
  if (process.argv[2]) {
    // a 2x2 tiling over navy, to see the wisps and check the seams
    const tile = await sharp(data, { raw: { width: N, height: N, channels: 4 } }).png().toBuffer();
    await sharp({ create: { width: N * 2, height: N * 2, channels: 4, background: '#141c33' } })
      .composite([{ input: tile, tile: true }]).resize(512, 512).png().toFile(process.argv[2]);
  }
})();
