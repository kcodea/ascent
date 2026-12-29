import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from '@game/sim';
import { sharesTribeGift, tribeGift } from './tribeGift';

/** R-FX-SALE-GIVER-01 (owner 2026-12-29: "it shoudl be the tribe buff animation, the shine one"). */
const SAILSEY = 's6_dw3_salezarsails';
const card = (id: string, uid: string): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false } as BoardCard;
};
const sell = (...ids: string[]): RunState => reduce({
  ...createRun(11, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', embers: 5, hand: [],
  board: [...ids.map((id, i) => card(id, `m${i}`)), card('pack', 'sold')],
} as RunState, { type: 'sell', uid: 'sold' });

describe('Sailsey\'s sale buff is one Dwarf shine', () => {
  it('every other Dwarf gets the Dwarf effect from her, and her own gain is part of it', () => {
    const fx = sell(SAILSEY, 'dw_brewer', 'dw_recruiter').recruitBuffFx;
    expect(fx.map((e) => [e.targetUid, tribeGift(e)])).toEqual([['m1', 'dwarf'], ['m2', 'dwarf']]);
    expect(sharesTribeGift('m0', SAILSEY, fx)).toBe(true);
    expect(sharesTribeGift('m1', 'dw_brewer', fx)).toBe(false);
  });
  it('alone, she only buffs herself, and keeps the self-buff effect', () => {
    expect(sharesTribeGift('m0', SAILSEY, sell(SAILSEY).recruitBuffFx)).toBe(false);
  });
  it('the self-buff cue asks', () => {
    expect(readFileSync(new URL('../Recruit.tsx', import.meta.url), 'utf8')).toContain('sharesTribeGift(uid, cardId, run.recruitBuffFx)) continue;');
  });
});
