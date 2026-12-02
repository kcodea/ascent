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

  it('loops only compositor properties (CLAUDE.md perf rule)', () => {
    const css = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');
    for (const name of ['hmswell', 'hmhalo', 'hmblink']) {
      const m = css.match(new RegExp(`@keyframes ${name} \\{([^\\n]*)\\}\\n`));
      expect(m, name).toBeTruthy();
      const props = [...m![1].matchAll(/([a-z-]+):/g)].map((x) => x[1]);
      expect(props.every((p) => p === 'transform' || p === 'opacity'), `${name}: ${props.join(',')}`).toBe(true);
    }
  });
});
