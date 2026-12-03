/**
 * Side gems for the card-frame build: the stone inside a gem image, and the stacked PAIR a two-tribe minion wears
 * (owner 2026-12-01: first tribe above, second below, "the gems touch but not overlap", and the lower gem's metal
 * setting cut away wherever it would cover the upper stone: "yes row two is brilliant").
 * Images are raw RGBA, `{ data, w, h }`.
 */

/**
 * The stone of a side gem, measured from the GREEN gem (the stone is the same shape in every colour): a pixel is
 * stone when it is solid and clearly green, and each row is then filled between its first and last stone pixel.
 * Returns the mask in the gem image's own pixels, the stone's first row and its height.
 */
export function stoneMask(greenGem) {
  const { data, w, h } = greenGem;
  const mask = new Uint8Array(w * h);
  let top = -1, bottom = -1;
  for (let y = 0; y < h; y++) {
    let a = -1, b = -1;
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (data[i + 3] > 128 && data[i + 1] > data[i] * 1.18 && data[i + 1] > data[i + 2] * 1.18) { if (a < 0) a = x; b = x; }
    }
    if (a < 0) continue;
    for (let x = a; x <= b; x++) mask[y * w + x] = 1;
    if (top < 0) top = y;
    bottom = y;
  }
  return { mask, top, height: top < 0 ? 0 : bottom - top + 1 };
}

/**
 * Two gems as one image: `upper` at the top, `lower` one stone-height below it, so the two stones touch tip to tip.
 * The lower gem is drawn over the upper one, except where it would land on the upper gem's stone, which shows whole.
 * Both gems must be the same size (they are cut from one template).
 */
export function gemStack(upper, lower, stone) {
  const { w, h } = upper;
  if (lower.w !== w || lower.h !== h) throw new Error(`gemStack: the two gems differ in size (${w}x${h} against ${lower.w}x${lower.h})`);
  const d = stone.height;
  const out = { data: Buffer.alloc(w * (h + d) * 4), w, h: h + d };
  upper.data.copy(out.data, 0, 0, w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const a = lower.data[i + 3];
    if (!a) continue;
    if (y + d < h && stone.mask[(y + d) * w + x]) continue;      // the upper stone shows through here
    const j = ((y + d) * w + x) * 4;
    const ia = a / 255, da = out.data[j + 3] / 255, oa = ia + da * (1 - ia);
    for (let k = 0; k < 3; k++) out.data[j + k] = Math.round((lower.data[i + k] * ia + out.data[j + k] * da * (1 - ia)) / oa);
    out.data[j + 3] = Math.round(oa * 255);
  }
  return out;
}
