import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * R-COMBAT-FOE-TALLY-SEAT-01 (owner 2026-12-04): in combat the OPPONENT's Avenge tally floats closer to its own card
 * (it hung into the gap where your minion's tier shield starts and got covered). Owner: raise it, do NOT draw it on
 * top of your row, so no foe-only z-index lift.
 */
const css = readFileSync(fileURLToPath(new URL('./styles.css', import.meta.url)), 'utf8');

describe('the opponent\'s Avenge tally seat in combat (R-COMBAT-FOE-TALLY-SEAT-01)', () => {
  it('sits closer to the foe card than the default seat', () => {
    const def = /\.card:not\(\.plated\) \.stepcounter\.cseat \{ top: calc\(100% \+ var\(--ccw, 100px\) \* ([\d.]+)\)/.exec(css);
    const foe = /\.unit\.foe \.card:not\(\.plated\) \.stepcounter\.cseat \{ top: calc\(100% \+ var\(--ccw, 100px\) \* ([\d.]+)\)/.exec(css);
    expect(def, 'default seat rule').not.toBeNull();
    expect(foe, 'foe seat rule').not.toBeNull();
    expect(Number(foe![1])).toBeLessThan(Number(def![1]));
  });

  it('does not lift foe units over yours (the owner asked for a raise, not drawing on top)', () => {
    expect(css).not.toMatch(/\.unit\.foe[^{]*\{[^}]*z-index/);
  });
});
