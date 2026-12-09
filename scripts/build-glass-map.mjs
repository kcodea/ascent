// SPIKE (2026-12-09): the refraction map for the minion oval's glass edge (packages/ui/src/glassEdge.ts).
// One small PNG laid over the art window (`.card.compact.stdframe .art`): red = how far to pull the picture sideways,
// green = how far to pull it vertically, mid grey (128) = leave it alone. The pull points at the middle of the oval and
// grows from nothing at the inner edge of the band to its full strength at the ring, so the picture bends in toward
// the rim the way it does through a bevelled glass edge.
//   node scripts/build-glass-map.mjs
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = 256, H = 332;                 // the art window's own shape (1 : 1.295)
const RX = 0.4784 * W, RY = 0.4833 * H; // the ring opening inside that window (see `.artwarp` in styles.css)
const BAND = 0.2;                       // how far in from the ring the bend reaches, as a share of the radius ("splay")
const CURVE = 1.6;                      // >1 keeps the inner part of the band gentle and piles the bend up at the ring

const buf = Buffer.alloc(W * H * 3);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  const dx = x + 0.5 - W / 2, dy = y + 0.5 - H / 2;
  const r = Math.hypot(dx / RX, dy / RY);
  const t = Math.max(0, Math.min(1, (r - (1 - BAND)) / BAND)) ** CURVE;
  let nx = dx / (RX * RX), ny = dy / (RY * RY);
  const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
  const i = (y * W + x) * 3;
  buf[i] = Math.round(127.5 - 127.5 * nx * t);     // sample from further in: the offset points at the centre
  buf[i + 1] = Math.round(127.5 - 127.5 * ny * t);
  buf[i + 2] = 128;
}
const out = path.join(root, 'apps/web/public/frames/minion/refract.png');
await sharp(buf, { raw: { width: W, height: H, channels: 3 } }).png({ compressionLevel: 9 }).toFile(out);
console.log('wrote', out);
