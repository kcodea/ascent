import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HIT_CLATTER_DEFAULTS, HIT_CLATTER_RANGES, type HitClatterConfig } from './hitClatterConfig';
import { SPEC } from '../HitClatterTuner';

const src = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

describe('the Hit Clatter tuner', () => {
  it('has one control per dial, on that dial\'s range', () => {
    const keys = Object.keys(HIT_CLATTER_DEFAULTS) as (keyof HitClatterConfig)[];
    expect(SPEC.controls.map((c) => c.key).sort()).toEqual([...keys].sort());
    for (const c of SPEC.controls) {
      expect([c.min, c.max, c.step], c.key).toEqual(HIT_CLATTER_RANGES[c.key]);
      expect(c.label.length, c.key).toBeGreaterThan(0);
      expect(c.hint?.length ?? 0, c.key).toBeGreaterThan(0);
    }
    expect(SPEC.defaults).toBe(HIT_CLATTER_DEFAULTS);
  });
  it('has a test button per tier', () => {
    expect(SPEC.actions?.map((a) => a.label)).toEqual(['▶ Small (20)', '▶ Medium (100)', '▶ Large (300)', '▶ Massive (2000)', 'Clatter Lab']);
  });
  it('is in the dev menu, the reset-all list and the emblem table', () => {
    expect(src('DevMenu.tsx')).toMatch(/key: 'hitclatter', icon: '🪨', label: 'Hit Clatter', C: HitClatterTuner/);
    expect(src('tunerAll.ts')).toMatch(/SPEC as HitClatterSpec[\s\S]*HitClatterSpec,/);
    expect(src('tunerSchema.ts')).toContain("hitclatter: '🪨'");
  });
});
