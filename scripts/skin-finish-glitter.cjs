/* eslint-disable @typescript-eslint/no-require-imports */
// SKIN FINISH GLITTER (spike): the tileable fleck texture the holo's glitter layer shows through
// (packages/ui/src/skinFinish/skinFinishHolo.css `.sf-pk-glit`). White, alpha = a fleck. Seeded, so it is the same
// file every run. Usage: node scripts/skin-finish-glitter.cjs packages/ui/src/skinFinish/maps
const sharp = require('sharp');
const path = require('path');
const OUT = process.argv[2];
if (!OUT) { console.error('usage: node scripts/skin-finish-glitter.cjs <outDir>'); process.exit(1); }
const N = 256;
let seed = 20261202;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const a = new Float32Array(N * N);
const put = (x, y, v) => { const i = (((y % N) + N) % N) * N + (((x % N) + N) % N); a[i] = Math.max(a[i], v); };
for (let k = 0; k < 520; k++) {
  const cx = rnd() * N, cy = rnd() * N;
  const big = rnd() < 0.12;
  const r = big ? 2.2 + rnd() * 1.6 : 0.7 + rnd() * 1.1;
  const peak = big ? 1 : 0.45 + rnd() * 0.55;
  const R = Math.ceil(r * 3);
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = Math.floor(cx) + dx, y = Math.floor(cy) + dy;
    const ddx = x + 0.5 - cx, ddy = y + 0.5 - cy;
    // a round core, plus (on the big ones) a faint four-point flare
    const d = Math.sqrt(ddx * ddx + ddy * ddy);
    let v = Math.max(0, 1 - d / r);
    if (big) v = Math.max(v, 0.7 * Math.max(0, 1 - Math.abs(ddx) / (r * 2.6)) * Math.max(0, 1 - Math.abs(ddy) / 0.9),
      0.7 * Math.max(0, 1 - Math.abs(ddy) / (r * 2.6)) * Math.max(0, 1 - Math.abs(ddx) / 0.9));
    if (v > 0) put(x, y, v * peak);
  }
}
const buf = Buffer.alloc(N * N * 4);
for (let i = 0; i < N * N; i++) { buf[i * 4] = 255; buf[i * 4 + 1] = 255; buf[i * 4 + 2] = 255; buf[i * 4 + 3] = Math.round(255 * Math.min(1, a[i])); }
sharp(buf, { raw: { width: N, height: N, channels: 4 } }).webp({ lossless: true }).toFile(path.join(OUT, 'glitter.webp'))
  .then((i) => console.log('glitter.webp', `${(i.size / 1024).toFixed(1)} KB`));
