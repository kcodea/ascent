import { describe, it, expect } from 'vitest';
import { CARD_INDEX, RUNE_INDEX, SETS, poolFor } from '@game/content';
import { CONFIG, createRun, reduce, type Action, type RunState } from './index';

// R-HAND-ORDER-01 (owner 2026-12-02): a card a purchase's Gold grants (Rune of Dragon Hoard's Dragonflame, …) goes to the
// RIGHT of the card that was bought, never the left.
const act = (s: RunState, a: Action): RunState => reduce(s, a) as RunState;
function hoardRun(): RunState {
  let s = {
    ...createRun(3, 'runesmith', 'ascent', CONFIG.defaultLine, 'set2'),
    tribes: [...SETS.set2.tribes], wave: 7, tier: 6, phase: 'recruit', embers: 60, hand: [], board: [], recruitBuffFx: [],
    pool: Object.fromEntries(poolFor('set2').buyable.map((c) => [c.id, 5])),
  } as RunState;
  s = act({ ...s, runeforgeOffer: ['rune_dragon_hoard'], runeforgeEpic: !!RUNE_INDEX['rune_dragon_hoard']!.epic }, { type: 'buyRune', index: 0 });
  s.runeThresholds = (s.runeThresholds ?? []).map((t) => ({ ...t, tick: 0 }));
  return { ...s, hand: [] };
}

describe('a card granted by a purchase lands to the right of the bought card', () => {
  it('Dragon Hoard: buying a 3 Gold minion puts the minion first, then the Dragonflame', () => {
    const minion = poolFor('set2').buyable.find((c) => !c.spell && !c.ruby && c.tribe === 'beast')!;
    let s = hoardRun();
    s = { ...s, shop: [{ uid: 'o1', cardId: minion.id, cost: 3 }] };
    s = act(s, { type: 'buy', uid: 'o1' });
    expect(s.hand.map((c) => c.cardId)).toEqual([minion.id, 'sp_dragonflame']);
  });

  it('Dragon Hoard: buying a spell from the spell slot also puts the bought spell left of the Dragonflame', () => {
    const spell = poolFor('set2').all.find((c) => c.spell && !c.token && !c.gift && !c.ruby && c.id !== 'sp_dragonflame' && (c.cost ?? 0) >= 3)!;
    let s = hoardRun();
    s = { ...s, spell: { uid: 'sp1', cardId: spell.id, cost: spell.cost ?? 3 } as RunState['spell'] };
    s = act(s, { type: 'buy', uid: 'sp1' });
    const ids = s.hand.map((c) => c.cardId);
    expect(ids[0]).toBe(spell.id);
    expect(ids).toContain('sp_dragonflame');
    expect(CARD_INDEX[ids[0]!]).toBeTruthy();
  });
});
