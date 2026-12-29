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
      if (e.id === 'lasso') continue; // changed since (its own test below)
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
      if (id === 'lasso' && on === 'T') continue; // it is gone
      const p = poseAt(l.steps, on, l.ms, 0);
      expect([p.s, p.x, p.y, p.r, p.a], `${id} ${on}`).toEqual([1, 0, 0, 0, 1]);
      expect(lightAt(l.steps, on, l.ms, 0).a, `${id} ${on}`).toBe(0);
    }
  });
  it('a ribbon crosses in front of the cards', () => {
    for (const [id, l] of all) for (const s of l.steps) if (MOVES[s.move].kind === 'run') expect(s.p.over, `${id} ${s.move}`).toBe(1);
  });
  it('the lassoed card stands still in the shut rope, dissolves in a flash, and only then leaves the Shop', () => {
    const l = SPELL_LOOKS.lasso as Look, { steps } = l, tight = steps.find((s) => s.move === 'rope')!.p.tight!, gone = steps.find((s) => s.move === 'leave')!;
    expect(LASSO_CONTACT_MS).toBe(LASSO_HIT);
    expect(gone.at).toBeGreaterThan(tight);
    for (let t = 0; t <= LASSO_HIT; t += 20) { const p = poseAt(steps, 'T', t, 0); expect([p.x, p.y, p.r], `${t}`).toEqual([0, 0, 0]); }
    expect(poseAt(steps, 'T', tight, 0).a).toBe(1);
    expect(lightAt(steps, 'T', gone.at + 20, 0).a).toBeGreaterThan(0.7); // white hot as it goes
    expect(poseAt(steps, 'T', LASSO_HIT, 0).a).toBeCloseTo(0);
    expect(l.stays).toBe(true); // the flash plays out where the card was
  });
  it('a number waits for the light that brings it', () => {
    const lands = (id: keyof typeof SPELL_LOOKS, move: string): number => (SPELL_LOOKS[id] as Look).steps.find((s) => s.move === move)!.at;
    expect(SPELL_HIT).toEqual({ greatpot: lands('greatpot', 'coil'), w4_runebind: lands('runebind', 'bubble') });
    expect(src('Recruit.tsx').match(/SPELL_HIT\[/g)?.length).toBe(3); // the player's cast, a minion's or a rune's, End of Turn
    expect(src('useCombatReplay.ts')).toContain('SPELL_HIT[');
  });
});
