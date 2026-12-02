import { describe, expect, it } from 'vitest';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defringe, raw, tameHighlights } from '../../../../scripts/frames/lib.mjs';
import { gemStack, stoneMask } from '../../../../scripts/frames/gems.mjs';
import { darknessAt, tracedShadow } from '../../../../scripts/frames/shadow.mjs';
import cfg from './minionFrames.json';

// Unit tests of the frame BUILD's recipes (`npm run frames:build`, scripts/build-minion-frames.mjs). The build's
// outputs are checked on disk by minionFrame.test.ts; these pin HOW the non-obvious ones are made.
const here = dirname(fileURLToPath(import.meta.url));
const SRC = join(here, '../../../../assets-src/card-frames');

describe('defringe', () => {
  /** A 9x9 image: a solid grey block (alpha 255, rgb 200) on columns 0-4, a column of soft purple edge pixels
   *  (alpha 120, rgb 255,0,255) on column 5, and a lone soft pixel far from any metal at (8, 8). */
  function sample() {
    const w = 9, h = 9, data = Buffer.alloc(w * h * 4);
    const put = (x: number, y: number, r: number, g: number, b: number, a: number) => { const i = (y * w + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = a; };
    for (let y = 0; y < 6; y++) { for (let x = 0; x < 5; x++) put(x, y, 200, 200, 200, 255); put(5, y, 255, 0, 255, 120); }
    put(8, 8, 255, 0, 255, 90);
    return { data, w, h };
  }
  it('repaints soft edges from the solid metal beside them, keeping their alpha', () => {
    const img = sample();
    expect(defringe(img)).toBeGreaterThan(0);
    const edge = (2 * img.w + 5) * 4;
    expect([img.data[edge], img.data[edge + 1], img.data[edge + 2]]).toEqual([200, 200, 200]);
    expect(img.data[edge + 3]).toBe(120);
  });
  it('clears a soft pixel with no metal near it, and leaves solid pixels alone', () => {
    const img = sample();
    defringe(img);
    expect(img.data[(8 * img.w + 8) * 4 + 3]).toBe(0);
    expect([...img.data.subarray(0, 4)]).toEqual([200, 200, 200, 255]);
  });
});

describe('two-tribe gem pair', () => {
  it('finds the stone in the green gem', async () => {
    const stone = stoneMask(await raw(join(SRC, 'minion/silver/side-green.png')));
    expect(stone.height).toBe(150);
  });

  it('stacks the second gem one stone-height below, without covering the first stone', async () => {
    const green = await raw(join(SRC, 'minion/silver/side-green.png'));
    const white = await raw(join(SRC, 'minion/silver/side-white.png'));
    const stone = stoneMask(green);
    const pair = gemStack(green, white, stone);
    expect([pair.w, pair.h]).toEqual([green.w, green.h + stone.height]);
    // every stone pixel of the upper gem is unchanged in the pair
    let checked = 0;
    for (let p = 0; p < green.w * green.h; p++) {
      if (!stone.mask[p]) continue;
      checked++;
      for (let k = 0; k < 4; k++) if (pair.data[p * 4 + k] !== green.data[p * 4 + k]) throw new Error(`upper stone changed at pixel ${p}, channel ${k}`);
    }
    expect(checked).toBeGreaterThan(5000);
    // and the lower gem's own stone is there, one stone-height down
    const mid = (stone.top + Math.floor(stone.height / 2) + stone.height) * pair.w + Math.floor(pair.w / 2);
    expect(pair.data[mid * 4 + 3]).toBeGreaterThan(240);
  });
});

/** A solid rectangular outline `band` px thick, `w` x `h`, with `pad` px of nothing round it. */
function outline(w: number, h: number, band: number, pad = 0): { data: Buffer; w: number; h: number } {
  const W = w + pad * 2, H = h + pad * 2;
  const data = Buffer.alloc(W * H * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (x >= band && x < w - band && y >= band && y < h - band) continue;
    const i = ((y + pad) * W + x + pad) * 4;
    data[i] = data[i + 1] = data[i + 2] = 180; data[i + 3] = 255;
  }
  return { data, w: W, h: H };
}

describe('traced inner shadow', () => {
  const shadowCfg = cfg.shadow;

  it('reads the darkness table', () => {
    expect(darknessAt(shadowCfg, 'side', 2)).toBe(145);
    expect(darknessAt(shadowCfg, 'side', 22.5)).toBeCloseTo(58.5, 1);   // between 66 at 20 and 51 at 25
    expect(darknessAt(shadowCfg, 'bottom', 200)).toBe(0);
    expect(darknessAt(shadowCfg, 'top', 0.2)).toBe(68);                 // closer than the first column: its value
  });

  it('is darkest at the metal, fades to nothing, and is lighter at the top than the bottom', () => {
    const s = tracedShadow(outline(400, 500, 40), shadowCfg);
    const a = (x: number, y: number) => s.data[(y * s.w + x) * 4 + 3]!;
    expect([s.w, s.h]).toEqual([400, 500]);
    expect(a(200, 250)).toBe(0);                             // the middle of the opening
    expect(a(45, 250)).toBeGreaterThan(a(70, 250));          // side: nearer the metal is darker
    expect(a(70, 250)).toBeGreaterThan(0);
    expect(a(200, 45)).toBeLessThan(a(200, 455));            // top lighter than bottom
    expect(a(20, 250)).toBeGreaterThan(a(45, 250));          // under the metal: full strength, no gap
    expect(a(2, 2)).toBeGreaterThan(0);                      // the frame's own corner is metal too
    expect([s.data[0], s.data[1], s.data[2]]).toEqual([0, 0, 0]);
  });

  it('is nothing outside the frame', () => {
    const s = tracedShadow(outline(400, 500, 40, 30), shadowCfg);
    expect(s.data[3]).toBe(0);
    expect(s.data[(280 * s.w + 15) * 4 + 3]).toBe(0);        // in the margin, beside the frame
  });
});

describe('tameHighlights', () => {
  // owner 2026-12-02: "instead of reducing contrast of the frames ... just reduce the highlight levels a bit". A
  // highlights curve on the bare metal: anything brighter than the knee is pulled toward it; darks and mids keep their
  // values; each pixel keeps its hue (all three channels scale together). Runs before any gem is composed.
  const px = (rgba: number[][]) => ({ data: Buffer.from(rgba.flat()), w: rgba.length, h: 1 });
  it('leaves pixels at or below the knee alone', () => {
    const img = px([[40, 40, 40, 255], [140, 140, 140, 255]]);
    tameHighlights(img, { knee: 0.6, amount: 0.5 });
    expect([...img.data]).toEqual([40, 40, 40, 255, 140, 140, 140, 255]);
  });
  it('pulls a highlight toward the knee by the amount', () => {
    const img = px([[255, 255, 255, 255]]);
    tameHighlights(img, { knee: 0.6, amount: 0.5 });
    expect([...img.data]).toEqual([204, 204, 204, 255]); // 0.6 + (1 - 0.6) * 0.5 = 0.8
  });
  it('keeps the hue of a coloured highlight and leaves alpha and clear pixels alone', () => {
    const img = px([[255, 210, 90, 180], [255, 255, 255, 0]]);
    tameHighlights(img, { knee: 0.5, amount: 0.4 });
    const [r, g, b, a] = [...img.data.subarray(0, 4)];
    expect(r).toBeLessThan(255);
    expect(g! / r!).toBeCloseTo(210 / 255, 1);
    expect(b! / r!).toBeCloseTo(90 / 255, 1);
    expect(a).toBe(180);
    expect([...img.data.subarray(4)]).toEqual([255, 255, 255, 0]);
  });
  it('is configured in minionFrames.json, in place of the old contrast cut', () => {
    const c = cfg as unknown as { metalHighlights?: { knee: number; amount: number }; metalContrast?: number };
    expect(c.metalContrast).toBeUndefined();
    expect(c.metalHighlights!.knee).toBeGreaterThan(0);
    expect(c.metalHighlights!.knee).toBeLessThan(1);
    expect(c.metalHighlights!.amount).toBeGreaterThan(0);
    expect(c.metalHighlights!.amount).toBeLessThan(1);
  });
});
