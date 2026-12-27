/**
 * SEASON 1, third planner pass (set 6, owner planner board 2026-12-22): the five rune reward minions and their Equipment,
 * the Engrave spell, eight new runes, and the re-tuned Open Appetite, Five Banners and Strange Caravan, all through the real
 * reducer / `simulate`. R-S6-REWARD-MINIONS-01, R-S6-NEW-RUNES-02, R-S6-ENGRAVE-SPELL-01.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { CARD_INDEX, CardDefSchema, EPIC_RUNES, EQUIPMENT_INDEX, RUNES, RUNE_INDEX, SETS, poolFor, runeOfferedIn } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { equipmentCostOf, equipmentState } from './equipment';
import { equipmentAimLegal, equipmentHasLegalAim } from './equipmentAim';
import { fireEquipmentFree } from './recruit';

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, tribe2: c.tribe2, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', tier: 6, embers: 60, board: [], hand: [], shop: [], discover: undefined, discoverQueue: undefined, ...over } as unknown as RunState);
/** Buys the runes at a forge, then puts `over` on the run. */
function held(ids: string[], over: Partial<RunState> = {}): RunState {
  let s = run();
  for (const id of ids) s = act({ ...s, embers: 60, runeforgeOffer: [id] } as RunState, { type: 'buyRune', index: 0 });
  return { ...s, embers: 60, ...over };
}
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const stats = (s: RunState, uid: string): [number, number] => [at(s, uid).attack, at(s, uid).health];
const use = (s: RunState, targetUid?: string): RunState => act(s, { type: 'activateEquipment', ...(targetUid ? { targetUid } : {}) } as Action);
const play = (s: RunState, uid: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length });
const hand = (s: RunState): string[] => s.hand.map((c) => c.cardId);
/** Serves a harmless board for this wave, so the turn can end. */
const served = (s: RunState, attack = 0): RunState => ({ ...s, servedBoards: { [s.wave]: { v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [{ cardId: 'nanobot', attack, health: 400, keywords: [], golden: false }] } } } as unknown as RunState);
const fightTurn = (s: RunState, attack = 0): RunState => act(served(s, attack), { type: 'faceOmen' } as Action);

const bm = (cardId: string, attack: number, health: number, over: Record<string, unknown> = {}): BoardMinion =>
  ({ cardId, attack, health, keywords: [], golden: false, ...over }) as unknown as BoardMinion;
const side = () => combatSide({ tier: 6, tribes: [...SETS.set6.tribes] });
const fight = (p: BoardMinion[], e: BoardMinion[] = [bm('nanobot', 0, 400)]) => simulate(p, e, makeRng(4), CARD_INDEX, side(), side());
const start = (r: ReturnType<typeof fight>, i: number): [string, number, number] => [r.initial.player[i]!.cardId, r.initial.player[i]!.attack, r.initial.player[i]!.health];

const REWARDS = ['s6_n_everything', 's6_n_wick', 's6_n_ngin1', 's6_eldershrieker', 's6_recycler'];
const RUNE_COST: Record<string, [number, boolean]> = {
  s6_rune_everything: [3, true], s6_rune_elder_shrieker: [3, true], s6_rune_wick: [4, true], s6_rune_ngin1: [4, true], s6_rune_recycler: [3, false],
  s6_rune_carved_fate: [3, true], s6_rune_s_tier_pot: [2, true], s6_rune_carnegie_hall: [2, true], s6_rune_open_appetite: [2, false], s6_rune_five_banners: [2, false],
};

describe('what the season offers', () => {
  it('the reward minions are real cards the Shop never sells', () => {
    for (const id of REWARDS) {
      expect(() => CardDefSchema.parse(CARD_INDEX[id]), id).not.toThrow();
      expect(poolFor('set6').buyable.some((c) => c.id === id), id).toBe(false);
    }
  });
  it.each(Object.entries(RUNE_COST))('%s: cost and Basic/Epic, only in Season 1', (id, [cost, epic]) => {
    expect(RUNE_INDEX[id]).toMatchObject({ cost });
    expect((epic ? EPIC_RUNES : RUNES).some((r) => r.id === id)).toBe(true);
    expect(runeOfferedIn(RUNE_INDEX[id]!, 'set6')).toBe(true);
    expect(runeOfferedIn(RUNE_INDEX[id]!, 'set5')).toBe(false);
  });
  it('eight Cascades runes come along unchanged', () => {
    for (const x of ['roost', 'pawn_ticket', 'sharpened', 'loose_change', 'questie', 'sleight_of_hand', 'bounty_board', 'tool_belt']) {
      expect(runeOfferedIn(RUNE_INDEX[`rune_${x}`]!, 'set6'), x).toBe(true);
      expect(runeOfferedIn(RUNE_INDEX[`rune_${x}`]!, 'set5'), x).toBe(true);
    }
  });
  it('each reward rune hands over its minion', () => {
    for (const [rune, id] of [['everything', 's6_n_everything'], ['elder_shrieker', 's6_eldershrieker'], ['wick', 's6_n_wick'], ['ngin1', 's6_n_ngin1'], ['recycler', 's6_recycler']] as const)
      expect(hand(held([`s6_rune_${rune}`])), rune).toEqual([id]);
  });
});

describe('Everything: Equip Disperse (3)', () => {
  const s = (golden = false): RunState => play(run({ board: [card('pup', 'p', { attack: 1, health: 2 })], hand: [card('s6_n_everything', 'e', { golden, attack: 10, health: 7 })] }), 'e');
  it('gives its current stats, keeps its own, costs 3', () => {
    const a = s();
    expect(equipmentCostOf(a, EQUIPMENT_INDEX['s6_disperse']!)).toBe(3);
    const b = use(a, 'p');
    expect(stats(b, 'p')).toEqual([11, 9]);
    expect(stats(b, 'e')).toEqual([10, 7]);
    expect(b.embers).toBe(a.embers - 3);
  });
  it('Gilded gives double', () => expect(stats(use(s(true), 'p'), 'p')).toEqual([21, 16]));
  // R-EQUIP-DISPERSE-01 (owner 2026-12-27): "a different friendly minion".
  it('never itself: refused, nothing paid, and the picker does not light it', () => {
    const a = s();
    expect(use(a, 'e')).toBe(a);
    expect(equipmentAimLegal(a, 'e')).toBe(false);
    expect(equipmentAimLegal(a, 'p')).toBe(true);
  });
  it('never another Everything either, and alone it has nothing to aim at', () => {
    const two = play({ ...s(), hand: [card('s6_n_everything', 'e2')] }, 'e2');
    expect([equipmentAimLegal(two, 'e'), equipmentAimLegal(two, 'e2'), equipmentAimLegal(two, 'p')]).toEqual([false, false, true]);
    expect(equipmentHasLegalAim(play(run({ hand: [card('s6_n_everything', 'e')] }), 'e'))).toBe(false);
  });
  it('a free fire (Counterrotation) never lands on an Everything', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const a = structuredClone({ ...s(), rngCursor: seed });
      expect(fireEquipmentFree(a, EQUIPMENT_INDEX['s6_disperse']!, 'plain', at(a, 'e'))).toEqual({ targetUid: 'p' });
      expect(stats(a, 'e')).toEqual([10, 7]);
    }
  });
});

describe('Elder Shrieker: Equip Shriek (3)', () => {
  const s = (golden = false, runes: string[] = ['s6_rune_five_banners']): RunState =>
    play(held(runes, { board: [card('pup', 'p', { attack: 1, health: 1 })], hand: [card('s6_eldershrieker', 'e', { golden })] }), 'e');
  it('triggers the End of Turn effects now, Gilded twice', () => {
    expect(equipmentState(s()).available.map((g) => g.equipmentId)).toEqual(['s6_shriek']);
    expect(stats(use(s()), 'p')).toEqual([6, 6]);
    expect(stats(use(s(true)), 'p')).toEqual([11, 11]);
  });
  it('with no End of Turn effect it cannot be used, so no Gold is spent', () => {
    const a = s(false, []);
    expect(use(a).embers).toBe(a.embers);
  });
});

describe('Wick: Start of Combat, a copy of the minion to its left', () => {
  it('copies stats, keywords and the Gilded state; Gilded Wick doubles the stats', () => {
    const r = fight([bm('pup', 7, 9, { keywords: ['T'], golden: true }), bm('s6_n_wick', 1, 1)]);
    expect(start(r, 1)).toEqual(['pup', 7, 9]);
    expect(r.initial.player[1]!.keywords).toContain('T');
    expect(r.initial.player[1]!.golden).toBe(true);
    expect(start(fight([bm('pup', 7, 9), bm('s6_n_wick', 2, 2, { golden: true })]), 1)).toEqual(['pup', 14, 18]);
  });
  it('a second Wick copies what the first became; the leftmost one stays itself', () => {
    const r = fight([bm('pup', 7, 9), bm('s6_n_wick', 1, 1), bm('s6_n_wick', 1, 1)]);
    expect(start(r, 2)).toEqual(['pup', 7, 9]);
    expect(start(fight([bm('s6_n_wick', 1, 1), bm('pup', 7, 9)]), 0)).toEqual(['s6_n_wick', 1, 1]);
  });
  it('works for both sides and the run keeps its Wick', () => {
    expect(fight([bm('nanobot', 0, 400)], [bm('pup', 7, 9), bm('s6_n_wick', 1, 1)]).initial.enemy[1]!.cardId).toBe('pup');
    const s = act(fightTurn(run({ board: [card('pup', 'p', { attack: 5, health: 5 }), card('s6_n_wick', 'w')] })), { type: 'resolveCombat' } as Action);
    expect(at(s, 'w')).toMatchObject({ cardId: 's6_n_wick', attack: 1, health: 1 });
  });
});

describe('N-Gin 1: Start of Combat, gains the stats of adjacent minions', () => {
  const gain = (golden: boolean): [number, number] => {
    const r = fight([bm('pup', 3, 4), bm('s6_n_ngin1', 8, 8, { golden }), bm('pup', 5, 6), bm('pup', 90, 90)]);
    const uid = r.initial.player[1]!.uid;
    const b = r.events.find((e) => e.type === 'buff' && e.target === uid) as { attack: number; health: number };
    return [b.attack, b.health];
  };
  it('both neighbours, Gilded doubled', () => { expect(gain(false)).toEqual([8, 10]); expect(gain(true)).toEqual([16, 20]); });
});

describe('Recycler: Sell a Tier 2 minion, get a Tier 1 minion', () => {
  const T2 = poolFor('set6').buyable.find((c) => c.tier === 2 && c.effects.length === 0 || c.tier === 2 && c.tribe === 'beast')!.id;
  const sell = (golden: boolean, id: string): number[] =>
    act(run({ board: [card('s6_recycler', 'r', { golden }), card(id, 'x')] }), { type: 'sell', uid: 'x' } as Action).hand.map((c) => CARD_INDEX[c.cardId]!.tier);
  it('one, Gilded two, other Tiers nothing', () => {
    expect(sell(false, T2)).toEqual([1]);
    expect(sell(true, T2)).toEqual([1, 1]);
    expect(sell(false, 's6_n_ngin1')).toEqual([]);
  });
});

describe('Engrave (spell, Tier 6, 4 Gold)', () => {
  it('what the minion gains in the next fight stays, and only from that fight', () => {
    expect(poolFor('set6').spells.some((c) => c.id === 's6_sp_engrave')).toBe(true);
    expect(CARD_INDEX.s6_sp_engrave!.cost).toBe(4); // the planner, owner 2026-12-22
    const board = (): BoardCard[] => [card('pup', 'p', { attack: 0, health: 60, keywords: ['T'] }), card('s6_b_phil', 'ph', { attack: 0, health: 60 })];
    const cast = act(run({ board: board(), hand: [card('s6_sp_engrave', 'k')] }), { type: 'play', uid: 'k', targetUid: 'p' } as Action);
    expect(cast.pendingCombatKeywords).toEqual([{ uid: 'p', keyword: 'EG' }]);
    const after = act(fightTurn(cast, 1), { type: 'resolveCombat' } as Action);
    expect(at(after, 'p').attack).toBeGreaterThan(0);
    expect(at(after, 'p').keywords).not.toContain('EG');
    expect(after.pendingCombatKeywords ?? []).toEqual([]);
    const plain = act(fightTurn(run({ board: board() }), 1), { type: 'resolveCombat' } as Action);
    expect(at(plain, 'p').attack).toBe(0);
  });
});

describe('the new and changed runes', () => {
  it('Carved Fate: a Gilded Fatecarver that gives no Triple Reward', () => {
    const s = held(['s6_rune_carved_fate']);
    expect(s.hand[0]).toMatchObject({ cardId: 's6_n2_fatecarver', golden: true });
    expect(hand(play(s, s.hand[0]!.uid)).filter((id) => id === 'discoverspell')).toEqual([]);
  });
  it('S Tier Pot: a Great Pot now and each turn', () => {
    const s = held(['s6_rune_s_tier_pot'], { board: [card('pup', 'p')] });
    expect(hand(s)).toEqual(['greatpot']);
    const next = act(fightTurn({ ...s, hand: [] }), { type: 'resolveCombat' } as Action);
    expect(hand(next)).toContain('greatpot');
  });
  it('Carnegie Hall: a Symphony for every 3 cards bought', () => {
    let s = held(['s6_rune_carnegie_hall'], { shop: ['pup', 'knit', 'nanobot'].map((id, i) => card(id, `s${i}`)) as unknown as RunState['shop'] });
    for (const uid of ['s0', 's1']) s = act(s, { type: 'buy', uid } as Action);
    expect(hand(s)).not.toContain('s6_n_symphony');
    s = act(s, { type: 'buy', uid: 's2' } as Action);
    expect(hand(s).filter((id) => id === 's6_n_symphony')).toHaveLength(1);
  });
  it('Five Banners gives +5/+5 at End of Turn', () => {
    const s = fightTurn(held(['s6_rune_five_banners'], { board: [card('pup', 'p', { attack: 1, health: 1 })] }));
    expect(at(s, 'p').buffs?.find((b) => b.source === 'Five Banners')).toMatchObject({ attack: 5, health: 5 });
  });
  it('Strange Caravan pays at End of Turn, not at Start of Turn', () => {
    const s = fightTurn(held(['s6_rune_strange_caravan'], { board: [card('pup', 'p')] }));
    expect(s.hand).toHaveLength(1);
    expect(CARD_INDEX[s.hand[0]!.cardId]!.tribe).not.toBe('beast');
    expect(act(s, { type: 'resolveCombat' } as Action).hand).toHaveLength(1);
  });
});
