import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createRun, reduce, type RunState } from '@game/sim';

/** R-FX-SPELL-REFUSED-01 — a refused cast hands back the SAME run, and that is what keeps its effect from playing. */
const holdingMend = (armor: number): RunState => ({
  ...createRun(7), phase: 'recruit', armor,
  hand: [{ uid: 'm1', cardId: 'mend', attack: 0, health: 1, keywords: [], golden: false }],
} as unknown as RunState);

describe('a refused spell plays no cast effect', () => {
  it('Mend at 5 Armor or more is refused: the very same run comes back, the card still in hand', () => {
    for (const armor of [5, 8]) { const run = holdingMend(armor); expect(reduce(run, { type: 'play', uid: 'm1' })).toBe(run); }
  });
  it('Mend under 5 Armor is cast', () => {
    const run = holdingMend(2), next = reduce(run, { type: 'play', uid: 'm1' });
    expect(next).not.toBe(run);
    expect(next.armor).toBe(5);
  });
  it('every cast from hand asks whether it happened before it shows anything', () => {
    const src = readFileSync(new URL('./Recruit.tsx', import.meta.url), 'utf8');
    const casts = src.split("presentAction({ kind: 'cast'").slice(0, -1);
    expect(casts.length).toBe(4); // two drops, and the pick and the aim of a Choose One
    expect(casts.filter((b) => /if \(!cast\((targetUid)?\)\) return false;/.test(b.slice(-250))).length).toBe(2);
    expect(casts.filter((b) => /const cast = castByChoice\(before, useGame\.getState\(\)\.run\);[^;]*(;[^;]*)?;?\s*if \(cast\) $/.test(b.slice(-450))).length).toBe(2);
  });
});
