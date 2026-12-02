/**
 * Shared helpers for the card-frame build (`npm run frames:build`, scripts/build-minion-frames.mjs).
 * Plain functions over raw RGBA images, `{ data, w, h }`, so the recipes can be unit-tested
 * (packages/ui/src/minionFrame/framesBuild.test.ts).
 */
import sharp from 'sharp';

/** A pixel counts as part of the art above this alpha. */
export const SOLID = 128;

export const fail = (msg) => { console.error(`frames:build FAILED: ${msg}`); process.exit(1); };

/** Load an image as raw RGBA. */
export const raw = async (file) => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
export const fromRaw = (img) => sharp(img.data, { raw: { width: img.w, height: img.h, channels: 4 } });

/** Connected regions (4-neighbour) of pixels where `pred(alpha)` holds, biggest first. */
export function regions(img, pred) {
  const { data, w, h } = img;
  const lab = new Int32Array(w * h).fill(-1);
  const out = [];
  const stack = [];
  for (let s = 0; s < w * h; s++) {
    if (lab[s] !== -1 || !pred(data[s * 4 + 3])) continue;
    const r = { id: out.length, n: 0, x0: w, y0: h, x1: -1, y1: -1, border: false };
    lab[s] = r.id; stack.push(s);
    while (stack.length) {
      const p = stack.pop();
      const x = p % w, y = (p - x) / w;
      r.n++;
      if (x < r.x0) r.x0 = x; if (x > r.x1) r.x1 = x;
      if (y < r.y0) r.y0 = y; if (y > r.y1) r.y1 = y;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) r.border = true;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, y > 0 ? p - w : -1, y < h - 1 ? p + w : -1]) {
        if (q >= 0 && lab[q] === -1 && pred(data[q * 4 + 3])) { lab[q] = r.id; stack.push(q); }
      }
    }
    out.push(r);
  }
  return { list: out.sort((a, b) => b.n - a.n), lab };
}

/**
 * Clean a frame IN PLACE and measure it: drop stray specks and smudges (everything but the biggest solid piece,
 * grown 2px so its soft antialiased edge survives), make the piece fully solid, and find its enclosed opening.
 * `what` names the frame in a failure message.
 */
export function cleanFrame(img, what) {
  const { data, w, h } = img;
  const solid = regions(img, (a) => a > SOLID);
  const body = solid.list[0];
  if (!body) fail(`${what}: the image has no solid pixels`);
  const solidTotal = solid.list.reduce((s, r) => s + r.n, 0);
  if (body.n < solidTotal * 0.99) fail(`${what}: cleaning would drop ${solidTotal - body.n} solid pixels (over 1% of the frame)`);
  const keep = new Uint8Array(w * h);
  for (let p = 0; p < w * h; p++) if (solid.lab[p] === body.id) keep[p] = 1;
  for (let pass = 0; pass < 2; pass++) {
    const prev = keep.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const p = y * w + x;
      if (prev[p]) continue;
      if ((x > 0 && prev[p - 1]) || (x < w - 1 && prev[p + 1]) || (y > 0 && prev[p - w]) || (y < h - 1 && prev[p + w])) keep[p] = 1;
    }
  }
  for (let p = 0; p < w * h; p++) {
    const i = p * 4;
    if (!keep[p]) { data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0; } else if (data[i + 3] >= 250) data[i + 3] = 255;
  }
  const opening = regions(img, (a) => a <= SOLID).list.find((r) => !r.border);
  if (!opening) fail(`${what}: the frame has no enclosed opening`);
  /** First and last solid x on a row, and where the opening starts and ends on it. */
  const row = (y) => {
    let o0 = -1, o1 = -1, i0 = -1, i1 = -1;
    for (let x = 0; x < w; x++) if (data[(y * w + x) * 4 + 3] > SOLID) { if (o0 < 0) o0 = x; o1 = x; }
    for (let x = o0; x <= o1; x++) if (data[(y * w + x) * 4 + 3] <= SOLID) { if (i0 < 0) i0 = x; i1 = x; }
    return { o0, o1, i0, i1 };
  };
  let maxW = 0;
  for (let y = body.y0; y <= body.y1; y++) { const r = row(y); maxW = Math.max(maxW, r.o1 - r.o0 + 1); }
  return { img, body, opening, row, maxW };
}

/**
 * Repaint a frame's SOFT EDGE from its own metal (owner 2026-12-01, the Taunt shields): a painted frame's
 * anti-aliased edge carries the colour of whatever it was painted over, which shows as a coloured fringe on the board.
 * Every pixel with alpha 1 to 200 takes the average colour of the solid pixels (alpha > 240) within 4 px and keeps its
 * own alpha; one with no solid pixel that near is cleared. Repaints `img` in place; returns how many pixels changed.
 */
export function defringe(img) {
  const { data, w, h } = img;
  const src = Buffer.from(data);
  const R = 4;
  let changed = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, a = src[i + 3];
    if (a < 1 || a > 200) continue;
    let r = 0, g = 0, b = 0, n = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > R * R) continue;
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = (yy * w + xx) * 4;
      if (src[j + 3] > 240) { r += src[j]; g += src[j + 1]; b += src[j + 2]; n++; }
    }
    if (n) { data[i] = Math.round(r / n); data[i + 1] = Math.round(g / n); data[i + 2] = Math.round(b / n); }
    else data[i] = data[i + 1] = data[i + 2] = data[i + 3] = 0;
    changed++;
  }
  return changed;
}

/**
 * The outline of a filled region (`mask`, 1 inside) as a closed polygon of `min` to `max` points on its edge, starting
 * at the top of the region straight above (cx, cy) and going clockwise on screen. The region must be star-shaped
 * from (cx, cy) (every ray from it leaves the region once), which a frame's window is. The edge is sampled densely
 * by rays and simplified (Douglas-Peucker), so corners survive and every point lies on the edge.
 */
export function outlinePolygon(mask, w, h, cx, cy, min = 24, max = 32) {
  const N = 1440, dense = [];
  for (let k = 0; k < N; k++) {
    const t = -Math.PI / 2 + (k / N) * 2 * Math.PI;
    const dx = Math.cos(t), dy = Math.sin(t);
    let s = 0;
    while (true) {
      const x = Math.round(cx + dx * (s + 1)), y = Math.round(cy + dy * (s + 1));
      if (x < 0 || y < 0 || x >= w || y >= h || !mask[y * w + x]) break;
      s++;
    }
    dense.push([cx + dx * s, cy + dy * s]);
  }
  /** Douglas-Peucker on the closed ring, keeping the first point. */
  const simplify = (eps) => {
    const ring = [...dense, dense[0]], keep = new Uint8Array(ring.length);
    keep[0] = keep[ring.length - 1] = 1;
    // a closed ring starts and ends on the same point, so split it first at the point farthest from that one
    let opp = 1;
    for (let i = 1; i < ring.length - 1; i++) if (Math.hypot(ring[i][0] - ring[0][0], ring[i][1] - ring[0][1]) > Math.hypot(ring[opp][0] - ring[0][0], ring[opp][1] - ring[0][1])) opp = i;
    keep[opp] = 1;
    const stack = [[0, opp], [opp, ring.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      const [ax, ay] = ring[a], [bx, by] = ring[b];
      const len = Math.hypot(bx - ax, by - ay) || 1;
      let far = -1, fd = eps;
      for (let i = a + 1; i < b; i++) {
        const d = Math.abs((bx - ax) * (ay - ring[i][1]) - (ax - ring[i][0]) * (by - ay)) / len;
        if (d > fd) { fd = d; far = i; }
      }
      if (far >= 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
    }
    return ring.slice(0, -1).filter((_, i) => keep[i]);
  };
  let lo = 0.05, hi = 50, pts = simplify(hi);
  for (let it = 0; it < 40; it++) {
    const mid = (lo + hi) / 2;
    pts = simplify(mid);
    if (pts.length > max) lo = mid; else if (pts.length < min) hi = mid; else break;
  }
  if (pts.length < min || pts.length > max) fail(`outlinePolygon: could not land between ${min} and ${max} points (${pts.length})`);
  return pts;
}

/** Lower the METAL's contrast in place (owner 2026-12-02: the highlights read too hot): every channel of every visible
 *  pixel is pulled toward the alpha-weighted mean colour by `k` (1 = unchanged, 0.85 = 15% less contrast), so the
 *  overall tone stays and only the spread shrinks. Alpha is untouched. Run on the bare metal BEFORE any gem is
 *  composed, so the gems keep their own contrast. */
export function softenMetal(img, k) {
  if (k === 1) return;
  const d = img.data, sum = [0, 0, 0];
  let wsum = 0;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (!a) continue; wsum += a; for (let c = 0; c < 3; c++) sum[c] += d[i + c] * a; }
  if (!wsum) return;
  const mean = sum.map((s) => s / wsum);
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    for (let c = 0; c < 3; c++) d[i + c] = Math.max(0, Math.min(255, Math.round(mean[c] + (d[i + c] - mean[c]) * k)));
  }
}
