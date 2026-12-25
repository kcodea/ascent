import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { embersFor } from './RuneforgeDialog';

/** R-PERF-LAYER-SIZE-01: opening the Runeforge on a phone adds no oversized layer and few small ones. */
describe('the Runeforge on a phone', () => {
  it('draws a quarter of the embers, big soft ones among them; a PC draws all 60', () => {
    expect(embersFor(false)).toHaveLength(60);
    const phone = embersFor(true);
    expect(phone).toHaveLength(15);
    expect(phone.some((e) => e.b)).toBe(true);
    expect(phone.some((e) => !e.b)).toBe(true);
  });

  it('the scrim overhangs the screen only by what the overlay scale takes away, and still covers it', () => {
    const css = readFileSync(join(__dirname, '../touchUi.css'), 'utf8');
    const rule = css.split('\n').find((l) => l.includes('.discover-ov.forge-ov::before')) ?? '';
    const m = /inset: min\(-2px, calc\(\(1 - 1 \/ \(var\(--pz-vfit, 1\) \* var\(--pz-forge-s, ([\d.]+)\)\)\) \* (\d+)% - 2px\)\)/.exec(rule);
    expect(m).not.toBeNull();
    const [forgeS, pct] = [Number(m![1]), Number(m![2]) / 100];
    for (const [w, h] of [[1911, 879], [1649, 928], [1902, 879], [2400, 760]]) {
      const s = Math.min(1, h! / 1080) * forgeS;
      // Percentages of `inset` resolve against the box's own width (left, right) and height (top, bottom).
      const over = (side: number): number => Math.max(2, (1 / s - 1) * pct * side + 2);
      const [ox, oy] = [0.5, 0.53];
      expect(ox * w! - s * (ox * w! + over(w!))).toBeLessThanOrEqual(0);
      expect(oy * h! - s * (oy * h! + over(h!))).toBeLessThanOrEqual(0);
      expect((1 - oy) * h! - s * ((1 - oy) * h! + over(h!))).toBeLessThanOrEqual(0);
      // …and the layer stays about one screen, never the 2.2 x 2.2 it was.
      expect((s * (w! + 2 * over(w!)) * s * (h! + 2 * over(h!))) / (w! * h!)).toBeLessThan(1.2);
    }
  });
});
