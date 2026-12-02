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
