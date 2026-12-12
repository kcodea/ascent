import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type CombatResult } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';
import { improvingRubyGrantText, summonBuffText, summonEscalatingText } from '../../ui/src/cardText';

/**
 * R-GILD-SUM-02 — OWNER RULING 2026-12-01 (supersedes R-GILD-SUM-01's "two highest copies"): improving values follow
 * Battlegrounds logic too. Asked: "Text-scaling cards like Kennelmaster would need the same decision: sum all three
 * copies' growth instead of the best two (rule R-GILD-SUM-01). Say if you want it." Answer: "yes". The Gilded copy pays
 * its printed Gilded value PLUS the growth EVERY combined copy earned, summed, never doubled. The two-copy examples
 * below are unchanged by it (the third copy is fresh, so it earned nothing); the three-copy ones changed.
 *
 * History, R-GILD-SUM-01 — OWNER RULING 2026-10-25. (Kennelmaster's numbers below follow its 2026-11-14 rework, R-KENNEL-01:
 * +1 Attack improving +1, golden +2 improving +2; the ruling's +16 / +10 -> +26 example is unchanged.) Asked: "Kennelmaster has improved twice (now +6 Attack: base +2, plus +2 per
 * Avenge) and you make it Gilded. What should the Gilded one give?" Answer: "it should be at the sum of the 2 highest
 * buff values. so if you had a +16 and a +10 and gilded it, it should be at +26."
 *
 * Before: the triple stored `base + sb1 + sb2` and `scBeastAura` doubled the WHOLE grant at read time, so the golden
 * doubled the copies' earned improvements (and even a fresh triple read +8, not the printed +4). Now every card whose
 * payout is `(base + step x accrual) x golden` (GOLD_SCALED_ACCRUAL_CARDS) stores the HALF-SUM of the two best copies'
 * accruals: the x2 read lands on copy A + copy B exactly, and later improves run at the golden step.
 */

const ALL_TRIBES = ['beast', 'dragon', 'undead', 'mech', 'demon', 'kobold', 'dwarf'];
const mk = (cardId: string, uid: string, summonBonus?: number): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...(summonBonus ? { summonBonus } : {}) };
};
/** Three copies in hand, played in turn — the real triple path. */
const tripleOf = (cardId: string, bonuses: (number | undefined)[], setId = 'set1'): BoardCard => {
  let s: RunState = { ...createRun(1), setId, phase: 'recruit', embers: 60, board: [], tier: 6,
    hand: bonuses.map((b, i) => mk(cardId, `c${i}`, b)) } as RunState;
  for (let i = 0; i < bonuses.length; i++) s = reduce(s, { type: 'play', uid: `c${i}` });
  const g = [...s.hand, ...s.board].find((c) => c.cardId === cardId && c.golden);
  expect(g, 'the triple produced a golden').toBeDefined();
  return g!;
};
/** Kennelmaster's printed grant for an accrual (the copy's current value, as the card prints it). Since the owner rework
 *  2026-11-14 (R-KENNEL-01) it is "+1 Attack, Avenge (4): Improve this by +1 Attack" (golden x2). */
const kennelGrant = (sb: number, golden: boolean): number => (1 + sb) * (golden ? 2 : 1);
const liveKennel = (c: BoardCard): string =>
  summonBuffText('kennel', c.summonBonus ?? 0, c.golden) ?? (c.golden ? CARD_INDEX['kennel']!.goldenText! : CARD_INDEX['kennel']!.text);

const bm = (cardId: string, uid: string, attack = 2, health = 900, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], ...extra });
const sim = (p: BoardMinion[], e: BoardMinion[], seed = 3) =>
  simulate(p, e, makeRng(seed), CARD_INDEX, combatSide({ tier: 6, tribes: ALL_TRIBES }), combatSide({ tier: 6, tribes: ALL_TRIBES }));
const buffs = (r: CombatResult) => r.events.filter((e): e is Extract<CombatEvent, { type: 'buff' }> => e.type === 'buff');

describe('R-GILD-SUM-02: a Gilded Kennelmaster is its Gilded base plus every copy\'s growth', () => {
  /** The Kennelmaster grants on summoned Pups (Mama Pup dies -> two Pups), in log order. */
  const pupGrants = (r: CombatResult, side: 'player' | 'enemy' = 'player'): number[] => {
    const k = r.initial[side][0]!.uid;
    return buffs(r).filter((b) => b.source === k).map((b) => b.attack);
  };

  it('+16 and +10 copies gild to +26 (the owner example)', () => {
    expect(kennelGrant(15, false)).toBe(16);
    expect(kennelGrant(9, false)).toBe(10);
    const g = tripleOf('kennel', [15, 9, undefined]);
    expect(kennelGrant(g.summonBonus ?? 0, true)).toBe(26);
    expect(liveKennel(g)).toContain('{{+26 Attack}}');
  });

  it('two fresh copies gild to the printed Gilded +2', () => {
    const g = tripleOf('kennel', [undefined, undefined, undefined]);
    expect(g.summonBonus ?? 0).toBe(0);
    expect(kennelGrant(g.summonBonus ?? 0, true)).toBe(2);
    expect(liveKennel(g)).toContain('**+2 Attack**');
  });

  it('three copies of different values: every copy\'s growth counts (was: only the top two, +7)', () => {
    const g = tripleOf('kennel', [1, 3, 2]); // +2, +4, +3 -> Gilded +2 + 1 + 3 + 2
    expect(kennelGrant(g.summonBonus ?? 0, true)).toBe(8);
    expect(liveKennel(g)).toContain('{{+8 Attack}}');
  });

  it('owner example: +16, +10 and +4 copies gild to +2 + 15 + 9 + 3 = +29 (was +26)', () => {
    const g = tripleOf('kennel', [15, 9, 3]);
    expect(g.summonBonus).toBe(13.5);
    expect(kennelGrant(g.summonBonus ?? 0, true)).toBe(29);
    expect(liveKennel(g)).toContain('{{+29 Attack}}');
  });

  it('the Set 2 Kennelmaster follows the same rule', () => {
    const g = tripleOf('kennel', [15, 9, 0], 'set2');
    expect(kennelGrant(g.summonBonus ?? 0, true)).toBe(26);
  });

  it('combat applies exactly the printed +26, and one Avenge then makes it +28 (the golden step, not a doubling)', () => {
    const g = tripleOf('kennel', [15, 9, undefined]);
    const r = sim([bm('kennel', 'K', 0, 900, { golden: true, summonBonus: g.summonBonus }), bm('pack', 'P', 1, 1)],
      [{ cardId: 'sandbag', attack: 5, health: 90000 }]);
    expect(pupGrants(r)).toEqual([26, 26]);

    // Four friendly deaths -> Avenge (4) fires once -> the carry-back is one golden step (+2).
    const fodder = (i: number) => bm('sandbag', `F${i}`, 0, 1);
    const r2 = sim([bm('kennel', 'K', 0, 900, { golden: true, summonBonus: g.summonBonus }), fodder(1), fodder(2), fodder(3), fodder(4)],
      [{ cardId: 'sandbag', attack: 5, health: 90000 }]);
    const carried = (r2.playerSummonBonus ?? []).find((x) => x.sourceUid === 'K')?.bonus ?? 0;
    expect(kennelGrant(carried, true)).toBe(28);
    expect(summonBuffText('kennel', carried, true)).toContain('{{+28 Attack}}');
    const r3 = sim([bm('kennel', 'K', 0, 900, { golden: true, summonBonus: carried }), bm('pack', 'P', 1, 1)],
      [{ cardId: 'sandbag', attack: 5, health: 90000 }]);
    expect(pupGrants(r3)).toEqual([28, 28]);
  });

  it('both combat sides pay the same grant (symmetry)', () => {
    const g = tripleOf('kennel', [15, 9, undefined]);
    const r = sim([{ cardId: 'sandbag', attack: 5, health: 90000 }],
      [bm('kennel', 'K', 0, 900, { golden: true, summonBonus: g.summonBonus }), bm('pack', 'P', 1, 1)]);
    expect(pupGrants(r, 'enemy')).toEqual([26, 26]);
  });
});

describe('R-GILD-SUM-02: the other improvers', () => {
  it('Trophy Stalker: +15/+15 and +10/+10 copies gild to +25/+25', () => {
    // (5 + sb) per copy: sb 10 -> +15, sb 5 -> +10.
    const g = tripleOf('trophystalker', [10, 5, undefined]);
    expect((5 + (g.summonBonus ?? 0)) * 2).toBe(25);
    expect(summonBuffText('trophystalker', g.summonBonus ?? 0, true)).toContain('{{+25/+25}}');
  });

  it('Beardsley: +8/+4, +6/+3 and +4/+2 copies gild to +4/+2 + 6/3 + 4/2 + 2/1 = +16/+8 (was +14/+7)', () => {
    // Base +2/+1 (owner balance 2026-11-06), improving +2/+1 per counted Beast (owner balance 2026-11-18).
    const g = tripleOf('b2_beardsley', [3, 2, 1], 'set2');
    expect((2 + 2 * (g.summonBonus ?? 0)) * 2).toBe(16);
    expect((1 + (g.summonBonus ?? 0)) * 2).toBe(8);
    expect(summonEscalatingText('b2_beardsley', true, g.summonBonus)).toContain('+16/+8');
  });

  // Vicious is +3/+4 improving +3/+4 since 2026-11-29 (owner card notes, every set): the copies were +20/+20 and +10/+10.
  it('Vicious: +12/+16 and +6/+8 copies gild to +18/+24', () => {
    const g = tripleOf('b2_florida', [3, 1, 0], 'set2');
    expect((3 + 3 * (g.summonBonus ?? 0)) * 2).toBe(18);
    expect((4 + 4 * (g.summonBonus ?? 0)) * 2).toBe(24);
    expect(summonEscalatingText('b2_florida', true, g.summonBonus)).toContain('+18/+24');
  });

  it('Alchemist Brisbane: +4/+4 and +2/+2 copies gild to +6/+6', () => {
    const g = tripleOf('k_alchemist', [3, 1, 0], 'set2');
    expect((1 + (g.summonBonus ?? 0)) * 2).toBe(6);
    expect(improvingRubyGrantText('k_alchemist', true, g.summonBonus ?? 0)).toContain('+6/+6');
  });

  it('face-value improvers (Thundeer, Muster General) sum every copy (was the top two, 5)', () => {
    expect(tripleOf('n2_muster', [3, 2, 1], 'set2').summonBonus).toBe(6);
  });
});

/**
 * THE PER-CARD TABLE (R-GILD-SUM-02). Each row is one improver, its grant as the card reads it (`grant(accrual,
 * golden)`, the factory's own formula), and three grown copies. The Gilded copy must pay exactly
 * `grant(0, golden) + sum over every copy of (grant(copy) - grant(0))`: the printed Gilded value plus all earned growth,
 * never doubled. `was` is the old top-two (or highest-copy) result, so the table doubles as the before/after record.
 * The copies sit in the HAND and an unrelated buy runs the triple, so no copy's own trigger moves another's accrual.
 */
type Row = { id: string; field?: 'summonBonus' | 'overflowBonus' | 'hpGrantBonus'; copies: number[]; grant: (acc: number, golden: boolean, g?: BoardCard) => number; was: number };
const x2 = (golden: boolean): number => (golden ? 2 : 1);
const ROWS: Row[] = [
  { id: 'kennel', copies: [15, 9, 3], grant: (a, g) => (1 + a) * x2(g), was: 26 },
  { id: 'd2_sovereign', copies: [4, 2, 2], grant: (a, g) => (1 + 2 * a) * x2(g), was: 14 },
  { id: 'b2_groveweaver', copies: [6, 4, 2], grant: (a, g) => (3 + a) * x2(g), was: 16 },
  { id: 'dm_broodwright', copies: [6, 4, 2], grant: (a, g) => (2 + a) * x2(g), was: 14 },
  { id: 'b2_florida', copies: [3, 2, 1], grant: (a, g) => (3 + 3 * a) * x2(g), was: 21 },
  { id: 'b2_beardsley', copies: [3, 2, 1], grant: (a, g) => (2 + 2 * a) * x2(g), was: 14 },
  { id: 'trophystalker', copies: [15, 10, 5], grant: (a, g) => (5 + a) * x2(g), was: 35 },
  { id: 'k_alchemist', copies: [3, 2, 1], grant: (a, g) => (1 + a) * x2(g), was: 7 },
  { id: 'packleader', copies: [9, 3, 3], grant: (a, g) => (0 + a) * x2(g), was: 18 },
  { id: 'mamabear', copies: [6, 2, 2], grant: (a, g) => (2 + a) * x2(g), was: 16 },
  { id: 'hunter', copies: [6, 2, 2], grant: (a, g) => (1 + a) * x2(g), was: 14 },
  { id: 'dm_chancellor', copies: [4, 2, 2], grant: (a, g) => (3 + a) * x2(g), was: 18 },
  { id: 'd2_sunscale', copies: [6, 4, 2], grant: (a, g) => (2 + a) * x2(g), was: 24 },
  { id: 'karthus', copies: [9, 6, 3], grant: (a, g) => 3 * x2(g) + a, was: 21 },
  { id: 'cryptdrake', copies: [6, 4, 2], grant: (a, g) => 2 * x2(g) + a, was: 14 },
  { id: 'thundeer', copies: [30, 20, 10], grant: (a, g) => 10 * x2(g) + a, was: 70 },
  { id: 'n2_muster', copies: [3, 2, 1], grant: (a) => a, was: 5 },
  // Flowing Monk: base 2 x (1 + floor(overflows / 5)), plus the triple's flat top-up. Copies at 10, 5, 5 overflows
  // grant +6, +4, +4; the Gilded copy's countdown starts fresh, so its grant is 4 + overflowBonus.
  { id: 'monk', copies: [10, 5, 5], grant: (a, g, c) => 2 * (1 + Math.floor((c ? 0 : a) / 5)) * x2(g) + (c?.overflowBonus ?? 0), was: 10 },
  // Sergey: the HP grant is `2 x golden + hpGrantBonus` (each improve already x golden).
  { id: 'sergeant', field: 'hpGrantBonus', copies: [4, 2, 2], grant: (a, g) => 2 * x2(g) + a, was: 8 },
];

const tripleInHand = (id: string, field: Row['field'], copies: number[]): BoardCard => {
  const s0 = { ...createRun(1), phase: 'recruit', embers: 60, board: [], tier: 6, shop: [{ uid: 'o1', cardId: 'alley' }],
    hand: copies.map((v, i) => ({ ...mk(id, `c${i}`), [field ?? 'summonBonus']: v })) } as RunState;
  const s = reduce(s0, { type: 'buy', uid: 'o1' });
  const g = [...s.hand, ...s.board].find((c) => c.cardId === id && c.golden);
  expect(g, `${id}: the triple produced a golden`).toBeDefined();
  return g!;
};

describe('R-GILD-SUM-02: every improver pays its Gilded value plus all earned growth', () => {
  for (const r of ROWS) {
    it(`${r.id}: copies ${r.copies.join(', ')}`, () => {
      const g = tripleInHand(r.id, r.field, r.copies);
      const earned = r.copies.reduce((n, a) => n + r.grant(a, false) - r.grant(0, false), 0);
      const want = r.grant(0, true) + earned;
      const acc = (g[r.field ?? 'summonBonus'] as number | undefined) ?? 0;
      const got = r.id === 'monk' ? r.grant(0, true, g) : r.grant(acc, true);
      expect(got, `${r.id}: Gilded base ${r.grant(0, true)} + earned ${earned}`).toBe(want);
      expect(got, `${r.id}: changed from the old merge`).not.toBe(r.was);
    });
  }
});
