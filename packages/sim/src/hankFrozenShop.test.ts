import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatResult } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, poolOf, reduce, type BoardCard, type RunState, type ShopCard } from './index';
import { tierSlots } from './shop';

/**
 * RIGHT HAND HANK × A FROZEN SHOP (Discord report 2026-11-30, IonLime: froze the Shop with 2 minions left, Hank
 * died, the new Shop had no buff on the right-most minion). Owner ruling 2026-11-30: "the minion that fills the
 * empty slot on right-most should have the buff".
 *
 * The right-most SLOT enchant (Hank, Market Tormentor, Picnic, Showcase share the `rightmostSlotBuff` total) lands
 * AFTER the next Shop is fully assembled (frozen kept + gap fillers), on whatever sits in the right-most slot:
 *  - a gap filler there is a fresh offer and takes the full running total, like any fresh roll's right-most;
 *  - a frozen offer still there (a full frozen row) takes only what the slot grew by since (this fight's Echo).
 */

const SLOT = 'Market Tormentor'; // the slot enchant's buff source name on an offer
const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [], ...extra });

/** A fight in which `hanks` Right Hand Hanks die (the sandbag kills them, nothing kills the sandbag). */
function hankFight(hanks: { golden?: boolean }[]): CombatResult {
  return simulate(hanks.map((h, i) => bm('dm_hank', `H${i}`, 4, 1, h.golden ? { golden: true } : {})),
    [{ cardId: 'sandbag', attack: 9, health: 400 }], makeRng(3), CARD_INDEX,
    combatSide({ tier: 2 }), combatSide({ tier: 1 }));
}
const NO_HANK = (): CombatResult => simulate([bm('alley', 'A', 1, 1)],
  [{ cardId: 'sandbag', attack: 9, health: 400 }], makeRng(3), CARD_INDEX, combatSide({ tier: 2 }), combatSide({ tier: 1 }));

/** `n` real, distinct minion offers of the run's pool at or below `tier`, taken out of the pool like a real roll. */
function offers(s: RunState, n: number, tier: number): ShopCard[] {
  const defs = poolOf(s).buyable.filter((c) => !c.spell && !c.ruby && c.tier <= tier);
  return defs.slice(0, n).map((d, i) => {
    if (s.pool[d.id] !== undefined) s.pool[d.id] -= 1;
    return { uid: `f${i}`, cardId: d.id };
  });
}

/** A run sitting in combat at `tier`, about to leave the fight `fight` with `shopSize` offers on a (frozen?) row. */
function inCombat(o: { fight: CombatResult; tier?: number; shopSize: number; frozen: boolean; seed?: number; prior?: { attack: number; health: number } }): RunState {
  const base = createRun(o.seed ?? 3);
  const tier = o.tier ?? 3;
  const s = {
    ...base, tier, phase: 'combat', combatSettled: false, embers: 99, freeRolls: 99,
    board: [] as BoardCard[], hand: [] as BoardCard[], lastCombat: o.fight, frozen: o.frozen,
    rightmostSlotBuff: o.prior ? { ...o.prior } : undefined,
  } as unknown as RunState;
  s.shop = offers(s, o.shopSize, tier);
  // The slot's earlier total already sits on the right-most offer (it landed at that row's roll).
  if (o.prior && s.shop.length > 0) {
    const r = s.shop[s.shop.length - 1]!;
    r.atk = o.prior.attack; r.hp = o.prior.health;
    r.buffs = [{ source: SLOT, attack: o.prior.attack, health: o.prior.health, count: 1 }];
  }
  return s;
}

const minions = (s: RunState): ShopCard[] => s.shop.filter((o) => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell && !d.ruby; });
const rightmost = (s: RunState): ShopCard => { const m = minions(s); return m[m.length - 1]!; };
const slotBuff = (o: ShopCard): [number, number] =>
  (o.buffs ?? []).filter((b) => b.source === SLOT).reduce<[number, number]>((a, b) => [a[0] + b.attack, a[1] + b.health], [0, 0]);
const leave = (s: RunState): RunState => reduce(s, { type: 'resolveCombat' });

describe('Right Hand Hank: the right-most minion of the NEXT Shop takes the slot buff', () => {
  it('no freeze (ordinary turn-start roll): the right-most of the fresh row has +4/+3', () => {
    const s = leave(inCombat({ fight: hankFight([{}]), shopSize: 2, frozen: false }));
    expect(s.rightmostSlotBuff).toEqual({ attack: 4, health: 3 });
    expect(slotBuff(rightmost(s))).toEqual([4, 3]);
  });

  it('THE REPORT: frozen with 2 minions left, the filler in the right-most slot has +4/+3 and the frozen two have none', () => {
    const s0 = inCombat({ fight: hankFight([{}]), shopSize: 2, frozen: true });
    const frozen = s0.shop.map((o) => o.uid);
    const s = leave(s0);
    expect(s.shop.map((o) => o.uid).slice(0, 2), 'the frozen offers are kept in place').toEqual(frozen);
    expect(minions(s).length, 'the empty slots were refilled').toBe(tierSlots(3));
    const r = rightmost(s);
    expect(frozen, 'the right-most is a filler, not a frozen offer').not.toContain(r.uid);
    expect(slotBuff(r), 'the filler wears the buff').toEqual([4, 3]);
    for (const o of s.shop.filter((x) => frozen.includes(x.uid))) expect(slotBuff(o), `frozen ${o.uid} is not paid`).toEqual([0, 0]);
    expect(s.frozen, 'the freeze is spent').toBe(false);
  });

  it('frozen with 0 minions: every slot is a filler; the right-most has +4/+3, the rest none', () => {
    const s = leave(inCombat({ fight: hankFight([{}]), shopSize: 0, frozen: true }));
    expect(minions(s).length).toBe(tierSlots(3));
    expect(slotBuff(rightmost(s))).toEqual([4, 3]);
    for (const o of minions(s).slice(0, -1)) expect(slotBuff(o)).toEqual([0, 0]);
  });

  it('a FULL frozen row: the frozen right-most simply gets the +4/+3, once', () => {
    const s0 = inCombat({ fight: hankFight([{}]), shopSize: tierSlots(3), frozen: true });
    const uids = s0.shop.map((o) => o.uid);
    const s = leave(s0);
    expect(s.shop.map((o) => o.uid), 'nothing new: the row was full').toEqual(uids);
    expect(slotBuff(rightmost(s))).toEqual([4, 3]);
    for (const o of minions(s).slice(0, -1)) expect(slotBuff(o)).toEqual([0, 0]);
  });

  it('a full frozen row whose right-most already wore the slot total gets only this fight\'s growth (never paid twice)', () => {
    const s = leave(inCombat({ fight: hankFight([{}]), shopSize: tierSlots(3), frozen: true, prior: { attack: 3, health: 3 } }));
    expect(s.rightmostSlotBuff).toEqual({ attack: 7, health: 6 });
    expect(slotBuff(rightmost(s))).toEqual([7, 6]);
  });

  it('partial freeze with an earlier slot total: the filler takes the FULL total, the frozen offer keeps what it had', () => {
    const s0 = inCombat({ fight: hankFight([{}]), shopSize: 2, frozen: true, prior: { attack: 3, health: 3 } });
    const oldRight = s0.shop[1]!.uid;
    const s = leave(s0);
    expect(slotBuff(rightmost(s))).toEqual([7, 6]);
    expect(slotBuff(s.shop.find((o) => o.uid === oldRight)!)).toEqual([3, 3]);
  });

  it('a Gilded Hank doubles it (+8/+6), on a frozen partial row', () => {
    const s = leave(inCombat({ fight: hankFight([{ golden: true }]), shopSize: 2, frozen: true }));
    expect(slotBuff(rightmost(s))).toEqual([8, 6]);
  });

  it('two Hanks stack (+8/+6), on a frozen partial row and on a full one', () => {
    expect(slotBuff(rightmost(leave(inCombat({ fight: hankFight([{}, {}]), shopSize: 2, frozen: true }))))).toEqual([8, 6]);
    expect(slotBuff(rightmost(leave(inCombat({ fight: hankFight([{}, {}]), shopSize: tierSlots(3), frozen: true }))))).toEqual([8, 6]);
  });

  it('tier-up added a slot: a full frozen Tier 3 row opens at Tier 4 with a filler in the new right-most slot, which takes it', () => {
    const s0 = inCombat({ fight: hankFight([{}]), tier: 4, shopSize: tierSlots(3), frozen: true });
    const frozen = s0.shop.map((o) => o.uid);
    const s = leave(s0);
    expect(minions(s).length).toBe(tierSlots(4));
    expect(frozen).not.toContain(rightmost(s).uid);
    expect(slotBuff(rightmost(s))).toEqual([4, 3]);
    for (const o of s.shop.filter((x) => frozen.includes(x.uid))) expect(slotBuff(o)).toEqual([0, 0]);
  });

  it('a manual Refresh after the Shop opens: the buff stays with the SLOT, landing on the new right-most', () => {
    const opened = leave(inCombat({ fight: hankFight([{}]), shopSize: 2, frozen: true }));
    const was = rightmost(opened).uid;
    const s = reduce(opened, { type: 'roll' });
    expect(rightmost(s).uid).not.toBe(was);
    expect(slotBuff(rightmost(s))).toEqual([4, 3]);
  });

  it('Hank firing in the Shop (recruit Echo), then a frozen partial row: the new right-most filler still takes the slot total', () => {
    // In the Shop the Echo grows the total and lands the increment on the right-most offer at once.
    const s0 = inCombat({ fight: NO_HANK(), shopSize: 2, frozen: true, prior: { attack: 4, health: 3 } });
    const oldRight = s0.shop[1]!.uid;
    const s = leave(s0);
    expect(slotBuff(rightmost(s))).toEqual([4, 3]);
    expect(slotBuff(s.shop.find((o) => o.uid === oldRight)!), 'the frozen offer that wore it keeps it, once').toEqual([4, 3]);
  });

  it('a fight with no Hank adds nothing to a full frozen row', () => {
    const s = leave(inCombat({ fight: NO_HANK(), shopSize: tierSlots(3), frozen: true, prior: { attack: 4, health: 3 } }));
    expect(slotBuff(rightmost(s))).toEqual([4, 3]);
  });

  it('Rune of the Display Case\'s LEFT-most slot enchant follows the same rule on a frozen top-up', () => {
    const s0 = inCombat({ fight: NO_HANK(), shopSize: 0, frozen: true });
    s0.leftmostSlotBuff = { attack: 1, health: 2 };
    const s = leave(s0);
    expect(slotBuff(minions(s)[0]!), 'an all-filler row: the left-most filler takes it').toEqual([1, 2]);
    const k0 = inCombat({ fight: NO_HANK(), shopSize: 2, frozen: true });
    k0.leftmostSlotBuff = { attack: 1, health: 2 };
    const k = leave(k0);
    expect(slotBuff(minions(k)[0]!), 'a frozen left-most is never re-paid').toEqual([0, 0]);
  });
});
