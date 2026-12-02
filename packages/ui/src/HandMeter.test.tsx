import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { handMeterLevel } from './HandMeter';

describe('hand meter warning levels', () => {
  it('warms by slots left against the normal 10-card cap', () => {
    expect([0, 3, 6].map((n) => handMeterLevel(n, 10))).toEqual(['calm', 'calm', 'calm']);
    expect(handMeterLevel(7, 10)).toBe('warn');
    expect(handMeterLevel(8, 10)).toBe('high');
    expect(handMeterLevel(9, 10)).toBe('crit');
    expect(handMeterLevel(10, 10)).toBe('full');
  });

  it('warms at the same distance from the raised rune-turn cap', () => {
    expect(handMeterLevel(10, 20)).toBe('calm');
    expect(handMeterLevel(17, 20)).toBe('warn');
    expect(handMeterLevel(19, 20)).toBe('crit');
    expect(handMeterLevel(20, 20)).toBe('full');
  });

  it('never loops: nearing capacity THICKENS the line (same length), no blink or pulse (owner 2026-12-02)', () => {
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    const meterRules = css.split('\n').filter((l) => l.startsWith('.handmeter'));
    expect(meterRules.length).toBeGreaterThan(0);
    expect(meterRules.filter((l) => /\binfinite\b/.test(l))).toEqual([]);
    const scale = (lvl: string): number => Number(css.match(new RegExp(`\\.handmeter\\[data-level='${lvl}'\\] \\{ --hm-t: ([\\d.]+);`))?.[1]);
    const sizes = ['warn', 'high', 'crit', 'full'].map(scale);
    expect(sizes.every((v) => v > 1)).toBe(true);
    expect([...sizes].sort((x, y) => x - y)).toEqual(sizes);
  });
});
