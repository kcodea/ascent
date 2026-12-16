/** R-DERENOR-01: Derenor (Set 2 Beast, T6 9/9): "When you play 5 minions, get a random Beast." (owner 2026-12-15; "buy 5 minions" from 2026-11-29, 4 before that). */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, poolFor } from '@game/content';
import { runeforgePool } from './reducer';
import { createRun, deserialize, reduce, serialize, type Action, type BoardCard, type RunState } from './index';

const act = (s: RunState, a: Action): RunState => reduce(s, a) as RunState;
const bc = (uid: string, over: Partial<BoardCard> = {}): BoardCard => ({ uid, cardId: 'b2_derenor', tribe: 'beast', attack: 9, health: 9, keywords: [], golden: false, ...over });
const FILL = 'sandbag'; // a plain body: no Shout, no aim
const SPELL = CARD_INDEX['quickstudy']!; // a Shop spell
const base = (over: Partial<RunState> = {}): RunState => ({
  ...createRun(7, 'warden', 'ascent', undefined, 'set2'), wave: 8, tier: 6, phase: 'recruit', embers: 99, maxEmbers: 99, hand: [], board: [bc('d')],
  tribes: ['beast', 'dwarf', 'dragon', 'demon', 'kobold'], shop: [], ...over,
} as RunState);
/** Play `n` minions one at a time. The played body leaves the board again so it never fills; granted cards stay in hand. */
function playN(s: RunState, n: number, cardId = FILL): RunState {
  for (let i = 0; i < n; i++) {
    const uid = `p${i}_${s.uidSeq}`;
    const def = CARD_INDEX[cardId]!;
    s = act({ ...s, embers: 99, hand: [...s.hand, { uid, cardId, tribe: def.tribe, attack: def.attack, health: def.health, keywords: [], golden: false } as BoardCard] } as RunState, { type: 'play', uid } as Action);
    s = { ...s, board: s.board.filter((c) => c.uid !== uid) } as RunState;
  }
  return s;
}
const beasts = (s: RunState) => s.hand.filter((c) => !c.uid.startsWith('h') && (CARD_INDEX[c.cardId]!.tribe === 'beast' || CARD_INDEX[c.cardId]!.tribe2 === 'beast' || CARD_INDEX[c.cardId]!.universalTribe));
const tick = (s: RunState, uid = 'd') => s.board.find((c) => c.uid === uid)!.playTick ?? 0;

describe('R-SOULTAXES-SET2-01: Soul Taxes left Set 2', () => {
  it('no Set 2 forge offers it, even with Undead rolled; Set 3 still does', () => {
    const forge = (setId: 'set2' | 'set3') => runeforgePool({ ...createRun(5, 'warden'), setId, tribes: ['undead', 'demon', 'kobold', 'dwarf', 'dragon'], runeforgeEpic: true } as RunState);
    expect(forge('set2')).not.toContain('rune_soul_taxes');
    expect(forge('set3')).toContain('rune_soul_taxes');
  });
});

describe('Derenor as content', () => {
  it('a buyable Set 2 Tier 6 9/9 Beast, not in Set 3, owner text', () => {
    const d = CARD_INDEX['b2_derenor']!;
    expect([d.name, d.tribe, d.tier, d.attack, d.health, !!d.token]).toEqual(['Derenor', 'beast', 6, 9, 9, false]);
    expect(d.text).toBe('When you play **5 minions**, get a random **Beast**.');
    expect(d.goldenText).toBe('When you play **5 minions**, get **2** random **Beasts**.');
    expect(d.effects).toEqual([{ on: 'cardsPlayed', do: 'goldSpentGrantTribeMinion', params: { every: 5, minionsOnly: true, tribe: 'beast', count: 1 } }]);
    expect(poolFor('set2').buyable.some((c) => c.id === 'b2_derenor')).toBe(true);
    expect(poolFor('set3').buyable.some((c) => c.id === 'b2_derenor')).toBe(false);
  });
});

describe('the meter', () => {
  it('four plays pay nothing; the fifth gets one Beast; it repeats', () => {
    let s = playN(base(), 4);
    expect(tick(s)).toBe(4);
    expect(beasts(s)).toHaveLength(0);
    s = playN(s, 1);
    expect(tick(s)).toBe(0);
    expect(beasts(s)).toHaveLength(1);
    s = playN({ ...s, hand: [] }, 5);
    expect(beasts(s)).toHaveLength(1);
  });
  it('a played spell does not count, and does not reset the count', () => {
    let s = playN(base(), 4);
    const before = s;
    s = playN(s, 1, SPELL.id);
    expect(s, 'the spell really was cast').not.toBe(before);
    expect(s.hand.some((c) => c.cardId === SPELL.id), 'it left the hand').toBe(false);
    expect(tick(s)).toBe(4);
    s = playN(s, 1);
    expect(beasts(s)).toHaveLength(1);
  });
  it('buying a minion no longer counts (owner 2026-12-15: play, not buy)', () => {
    const offer = poolFor('set2').buyable.find((c) => !c.spell && !c.ruby && c.tribe === 'dwarf')!;
    const s = act({ ...base(), shop: [{ uid: 'o1', cardId: offer.id }] } as RunState, { type: 'buy', uid: 'o1' } as Action);
    expect(s.hand.some((c) => c.cardId === offer.id), 'the minion really was bought').toBe(true);
    expect(tick(s)).toBe(0);
  });
  it('playing Derenor itself never counts for that copy; the count survives the turn and a save', () => {
    let s = act({ ...base({ board: [] }), hand: [bc('d')] } as RunState, { type: 'play', uid: 'd' } as Action);
    expect(tick(s)).toBe(0);
    s = playN(base(), 2);
    s = deserialize(serialize({ ...s, wave: s.wave + 1 } as RunState));
    expect(tick(s)).toBe(2);
    expect(beasts(playN(s, 2)), 'four so far').toHaveLength(0);
    expect(beasts(playN(s, 3))).toHaveLength(1);
  });
  it('only a Derenor on the board counts: one in hand does nothing', () => {
    const s = playN(base({ board: [], hand: [bc('g1')] }), 5);
    expect(s.hand.find((c) => c.uid === 'g1')!.playTick ?? 0).toBe(0);
  });
});

describe('the payout', () => {
  it('a full hand gets nothing, and the count still resets', () => {
    const full = Array.from({ length: 10 }, (_, i) => ({ ...bc(`h${i}`), cardId: 'quickstudy', tribe: 'neutral' }) as BoardCard);
    let s = playN(base(), 4);
    // the hand is full the moment the fifth minion lands: the Beast has no room
    s = playN({ ...s, hand: full } as RunState, 1);
    expect(s.hand).toHaveLength(10);
    expect(beasts(s)).toHaveLength(0);
    expect(tick(s)).toBe(0);
  });
  it('a Gilded one gets 2; two Derenors each pay', () => {
    expect(beasts(playN(base({ board: [bc('d', { golden: true })] }), 5))).toHaveLength(2);
    expect(beasts(playN(base({ board: [bc('d'), bc('e')] }), 5))).toHaveLength(2);
  });
  it('never above your Shop Tier, and the same seed gets the same Beast', () => {
    for (const tier of [1, 3, 6]) {
      const a = beasts(playN(base({ tier }), 5)), b = beasts(playN(base({ tier }), 5));
      expect(a).toHaveLength(1);
      expect(CARD_INDEX[a[0]!.cardId]!.tier).toBeLessThanOrEqual(tier);
      expect(a.map((c) => c.cardId)).toEqual(b.map((c) => c.cardId));
    }
  });
  it('the all-cards play meters are unchanged: Sunscale still counts a spell', () => {
    const k = { ...bc('k'), cardId: 'd2_sunscale', tribe: 'dragon' } as BoardCard;
    expect(tick(playN(base({ board: [k] }), 1, SPELL.id), 'k')).toBe(1);
  });
});
