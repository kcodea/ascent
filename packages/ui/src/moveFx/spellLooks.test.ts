import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LASSO_CONTACT_MS } from '../lassoHolds';
import type { Look } from './look';
import { lightAt, poseAt } from './moveFx';
import { MOVES } from './moves';
import { LASSO_HIT, SPELL_HIT, SPELL_LOOKS } from './spellLooks';

const src = (f: string): string => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const all = Object.entries(SPELL_LOOKS) as [string, Look][];
const approved = JSON.parse(readFileSync(new URL('../../../../docs/fx-overhaul/approved.json', import.meta.url), 'utf8')) as {
  effects: { id: string; group: string; colour: string; moves: [string, number, { ms?: number }?][] }[];
};
const mine = approved.effects.filter((e) => e.group === 'spell' || e.group === 'ruby');

describe('R-FX-SPELL-LOOKS-01: the spell and Ruby effects as Mike picked them', () => {
  it('all eleven are here, each with the approved colour, moves and times', () => {
    expect(all.map(([id]) => id).sort()).toEqual(mine.map((e) => e.id).sort());
    for (const e of mine) {
      const l = SPELL_LOOKS[e.id as keyof typeof SPELL_LOOKS] as Look;
      expect(l.c, e.id).toBe(e.colour);
      // The ale's rim is silk: `band` is the page's `rim` drawn that way.
      expect(l.steps.map((s) => [s.move === 'band' ? 'rim' : s.move, s.at]), e.id).toEqual(e.moves.map(([m, at]) => [m, at]));
      e.moves.forEach(([, , set], i) => { if (set?.ms) expect(l.steps[i]!.p.ms, `${e.id} ${i}`).toBe(set.ms); });
    }
  });
  it('a spell with no target plays at half size where it was let go', () => {
    expect(all.filter(([, l]) => l.bare !== undefined).map(([id, l]) => [id, l.bare])).toEqual([['spell-sparks', 0.5]]);
    expect(src('moveFx/moveFx.ts')).toContain('(end.k ?? boardScale()) * scale * (look.bare ?? 1)'); // the bare place only: a card has its own size
  });
  it('whatever moves is back at rest at the end, and its light is out', () => {
    for (const [id, l] of all) for (const on of ['S', 'T'] as const) {
      const p = poseAt(l.steps, on, l.ms, 0);
      expect([p.s, p.x, p.y, p.r, p.a], `${id} ${on}`).toEqual([1, 0, 0, 0, 1]);
      expect(lightAt(l.steps, on, l.ms, 0).a, `${id} ${on}`).toBe(0);
    }
  });
  it('a ribbon crosses in front of the cards', () => {
    for (const [id, l] of all) for (const s of l.steps) if (MOVES[s.move].kind === 'run') expect(s.p.over, `${id} ${s.move}`).toBe(1);
  });
  it('the lassoed card leaves as the rope tugs: tight, and pulled toward the thrower', () => {
    const { steps } = SPELL_LOOKS.lasso as Look, tight = steps.find((s) => s.move === 'rope')!.p.tight!;
    expect(LASSO_CONTACT_MS).toBe(LASSO_HIT);
    expect(LASSO_HIT).toBeGreaterThan(tight);
    expect(poseAt(steps, 'T', LASSO_HIT, 0).x).toBeLessThan(-40);
  });
  it('a number waits for the light that brings it', () => {
    const lands = (id: keyof typeof SPELL_LOOKS, move: string): number => (SPELL_LOOKS[id] as Look).steps.find((s) => s.move === move)!.at;
    expect(SPELL_HIT).toEqual({ greatpot: lands('greatpot', 'coil'), w4_runebind: lands('runebind', 'bubble') });
    expect(src('Recruit.tsx').match(/SPELL_HIT\[/g)?.length).toBe(3); // the player's cast, a minion's or a rune's, End of Turn
    expect(src('useCombatReplay.ts')).toContain('SPELL_HIT[');
  });
});
