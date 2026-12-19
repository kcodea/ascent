/**
 * GRIFF RESOLVES AFTER THE DYING MINION'S RETURN (owner 2026-11-30: "griff is summoning ahead of rise which is wrong,
 * the rise should resolve first"; R-GRIFF-01).
 *
 * A friendly Beast dies with Griff in hand. The order is: the death, the dying minion's own Echo, its own return
 * (Rise or Rebirth), THEN Griff, which lands immediately to the right of the returned body. Before the fix the hand
 * summon ran between the Echo and the return, so Griff took the room first (on a full board the Rise then overflowed
 * and the Beast stayed dead).
 *
 * Every case drives the real `simulate()` and reads the order off its event log.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type CombatSideState, type QuestCombatMods, type Side } from '@game/core';
import { CARD_INDEX } from '@game/content';

const bm = (cardId: string, uid: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId, attack, health, sourceUid: uid, keywords: [...(CARD_INDEX[cardId]?.keywords ?? [])], ...extra } as BoardMinion);
type Hand = NonNullable<CombatSideState['handMinions']>;
const griff = (uid = 'g', over: Partial<Hand[number]> = {}): Hand[number] =>
  ({ uid, cardId: 'b2_griff', attack: 3, health: 3, keywords: [], golden: false, ...over });
/** Board uid -> the name the test gave that body (`sourceUid`), for both sides' starting rows. */
const NAMES = new WeakMap<object, Map<string, string>>();
const fight = (ours: BoardMinion[], theirs: BoardMinion[], mine: Partial<CombatSideState> = {}, side: Side = 'player', seed = 5) => {
  const a = combatSide({ tier: 6, tribes: ['beast'], ...mine });
  const b = combatSide({ tier: 1 });
  const r = side === 'player' ? simulate(ours, theirs, makeRng(seed), CARD_INDEX, a, b) : simulate(theirs, ours, makeRng(seed), CARD_INDEX, b, a);
  const names = new Map<string, string>();
  (side === 'player' ? r.initial.player : r.initial.enemy).forEach((m, i) => names.set(m.uid, ours[i]!.sourceUid ?? m.cardId));
  NAMES.set(r, names);
  return r;
};
const wall = (attack = 5): BoardMinion[] => [bm('nanobot', 'w', attack, 5000)];

/**
 * One side's deaths, returns and summons as a readable story, in log order. Board uids are named by the body's source
 * (`p1`) or, for a summoned body, its card id; a hand summon is tagged with the hand card it came from.
 */
function story(r: ReturnType<typeof fight>, side: Side = 'player'): string[] {
  const names = new Map(NAMES.get(r));
  const mine = new Set(names.keys());
  const out: string[] = [];
  for (const e of r.events as readonly CombatEvent[]) {
    if (e.type === 'summon' && e.side === side) {
      mine.add(e.minion.uid);
      names.set(e.minion.uid, e.minion.cardId);
      out.push(e.fromHandUid ? `hand-summon ${e.minion.cardId} from ${e.fromHandUid} @${e.index}` : `summon ${e.minion.cardId} @${e.index}`);
    } else if (e.type === 'death' && mine.has(e.target)) out.push(`death ${names.get(e.target)}${e.rise ? ' (returns)' : ''}`);
    else if (e.type === 'reborn' && mine.has(e.target)) out.push(`${(e as { rebirth?: boolean }).rebirth ? 'rebirth' : 'rise'} ${names.get(e.target)}`);
  }
  return out;
}
/** The side's living row, left to right, right after the event at `at` (folded from the log's own indices). */
function rowAfter(r: ReturnType<typeof fight>, pred: (e: CombatEvent) => boolean, side: Side = 'player'): string[] {
  const row = (side === 'player' ? r.initial.player : r.initial.enemy).map((m) => ({ uid: m.uid, name: NAMES.get(r)!.get(m.uid)! }));
  const gone = new Set<string>();
  for (const e of r.events as readonly CombatEvent[]) {
    if (e.type === 'summon' && e.side === side) {
      // `index` counts every body in the engine's row, the dead ones still in it included.
      row.splice(e.index, 0, { uid: e.minion.uid, name: e.minion.cardId });
    } else if (e.type === 'death') gone.add(e.target);
    else if (e.type === 'reborn') {
      gone.delete(e.target);
      const i = row.findIndex((x) => x.uid === e.target);
      if (i >= 0 && e.after) {
        const [b] = row.splice(i, 1);
        row.splice(row.findIndex((x) => x.uid === e.after) + 1, 0, b!);
      }
    }
    if (pred(e)) return row.filter((x) => !gone.has(x.uid)).map((x) => x.name);
  }
  throw new Error('event not found');
}
const isGriffSummon = (e: CombatEvent, side: Side = 'player'): boolean => e.type === 'summon' && e.side === side && e.minion.cardId === 'b2_griff';
const firstIndex = (s: string[], needle: string): number => s.findIndex((x) => x.startsWith(needle));

describe('Griff resolves after the dying minion\'s Echo and its return (R-GRIFF-01)', () => {
  it('a Rise Beast dies: the Rise returns first, then Griff lands immediately to its right', () => {
    const r = fight([bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff()] });
    const s = story(r);
    expect(s.slice(0, 3)).toEqual(['death p1 (returns)', 'rise p1', 'hand-summon b2_griff from g @1']);
    expect(rowAfter(r, (e) => isGriffSummon(e))).toEqual(['p1', 'b2_griff', 'k']);
  });

  it('a Beast with Echo and Rise: death, Echo, Rise, then Griff, right of the risen body', () => {
    const r = fight([bm('pack', 'm', 3, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff()] });
    const s = story(r);
    expect(s.slice(0, 5)).toEqual(['death m (returns)', 'summon pup @1', 'summon pup @1', 'rise m', 'hand-summon b2_griff from g @3']);
    // Mama Pup's two Pups took the freed slot, the risen Mama Pup returned to their right, Griff beside her.
    expect(rowAfter(r, (e) => isGriffSummon(e))).toEqual(['pup', 'pup', 'm', 'b2_griff', 'k']);
  });

  it('a Rebirth Beast dies: the Rebirth returns first, then Griff', () => {
    const r = fight([bm('pup', 'p1', 1, 1, { keywords: ['T', 'RB'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff()] });
    expect(story(r).slice(0, 3)).toEqual(['death p1 (returns)', 'rebirth p1', 'hand-summon b2_griff from g @1']);
    expect(rowAfter(r, (e) => isGriffSummon(e))).toEqual(['p1', 'b2_griff', 'k']);
  });

  it('a full board: the Rise takes the room, Griff is not spent and comes on the next Beast death', () => {
    // Seven bodies. The Rise Pup dies and returns (the board is full again), so Griff waits. Its second death frees a
    // slot for good and Griff lands in it.
    const board = [bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), ...Array.from({ length: 6 }, (_, i) => bm('nanobot', `k${i}`, 1, 5000))];
    const r = fight(board, wall(), { handMinions: [griff()] });
    const s = story(r);
    expect(s.slice(0, 4)).toEqual(['death p1 (returns)', 'rise p1', 'death p1', 'hand-summon b2_griff from g @1']);
    expect(s.filter((x) => x.startsWith('hand-summon'))).toHaveLength(1);
  });

  it('a Gilded Griff follows the Rise the same way and lands Gilded', () => {
    const r = fight([bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff('g', { golden: true, attack: 6, health: 6 })] });
    expect(story(r).slice(0, 3)).toEqual(['death p1 (returns)', 'rise p1', 'hand-summon b2_griff from g @1']);
    const ev = (r.events as readonly CombatEvent[]).find((e) => isGriffSummon(e)) as Extract<CombatEvent, { type: 'summon' }>;
    // Owner balance 2026-12-15: a Gilded Griff is summoned "with double stats" (the hand card's 6/6, doubled).
    expect([ev.minion.golden, ev.minion.attack, ev.minion.health]).toEqual([true, 12, 12]);
    const plain = fight([bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff('g', { attack: 6, health: 6 })] });
    const pe = (plain.events as readonly CombatEvent[]).find((e) => isGriffSummon(e)) as Extract<CombatEvent, { type: 'summon' }>;
    expect([pe.minion.golden, pe.minion.attack, pe.minion.health], 'a plain Griff lands at its hand stats').toEqual([false, 6, 6]);
  });

  it('two Griffs in hand: both follow the Rise, in hand order, each landing beside the risen body', () => {
    const r = fight([bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff('g1'), griff('g2', { attack: 9, health: 9 })] });
    expect(story(r).slice(0, 4)).toEqual(['death p1 (returns)', 'rise p1', 'hand-summon b2_griff from g1 @1', 'hand-summon b2_griff from g2 @1']);
    const summons = (r.events as readonly CombatEvent[]).filter((e) => isGriffSummon(e)) as Extract<CombatEvent, { type: 'summon' }>[];
    const last = summons[1]!;
    // The second lands beside the body too, so it sits between the risen Pup and the first Griff.
    expect(rowAfter(r, (e) => e === last)).toEqual(['p1', 'b2_griff', 'b2_griff', 'k']);
    expect(summons.map((e) => e.minion.attack)).toEqual([3, 9]);
  });

  it("Griff's Nest: the first summon follows the first Rise, the second follows the next Beast death", () => {
    const r = fight([bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(),
      { handMinions: [griff()], questMods: { runeGriffsNest: true } as QuestCombatMods });
    const s = story(r).filter((x) => !x.includes('b2_griff') || x.startsWith('hand-summon'));
    expect(s.slice(0, 5)).toEqual(['death p1 (returns)', 'rise p1', 'hand-summon b2_griff from g @1', 'death p1', 'hand-summon b2_griff from g @1']);
    expect(s.filter((x) => x.startsWith('hand-summon'))).toHaveLength(2);
  });

  it("the summon says how many uses the card has left, so the hand card greys only when spent (Griff's Nest)", () => {
    const nest = fight([bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(),
      { handMinions: [griff()], questMods: { runeGriffsNest: true } as QuestCombatMods });
    const left = (r: ReturnType<typeof fight>) => (r.events as readonly CombatEvent[]).filter((e) => isGriffSummon(e)).map((e) => (e as { fromHandLeft?: number }).fromHandLeft);
    expect(left(nest)).toEqual([1, undefined]);
    const plain = fight([bm('pup', 'p1', 1, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff()] });
    expect(left(plain)).toEqual([undefined]);
  });

  it('several Beasts die in one step (Cleave): each death resolves whole, its Rise before its Griff', () => {
    // Our Beasts have 0 Attack, so the first thing that happens is the foe's Cleave felling three Rise Pups in one
    // swing. With Griff's Nest the one hand card answers the first two of those deaths.
    const ours = [bm('pup', 'p1', 0, 1, { keywords: ['R'] }), bm('pup', 'p2', 0, 1, { keywords: ['T', 'R'] }), bm('pup', 'p3', 0, 1, { keywords: ['R'] })];
    const foe = [bm('nanobot', 'c', 5, 5000, { keywords: ['C'] })];
    const r = fight(ours, foe, { handMinions: [griff()], questMods: { runeGriffsNest: true } as QuestCombatMods });
    const s = story(r).slice(0, 8).map((x) => x.replace(/p[123]/, 'P').replace(/ @\d+$/, ''));
    expect(s).toEqual([
      'death P (returns)', 'rise P', 'hand-summon b2_griff from g',
      'death P (returns)', 'rise P', 'hand-summon b2_griff from g',
      'death P (returns)', 'rise P',
    ]);
    // One swing: no attack sits between the three deaths.
    const ev = r.events as readonly CombatEvent[];
    const deaths = ev.map((e, i) => (e.type === 'death' ? i : -1)).filter((i) => i >= 0).slice(0, 3);
    expect(ev.slice(deaths[0], deaths[2]).some((e) => e.type === 'attack')).toBe(false);
  });

  it('a Beast that dies for good is unchanged: Echo, then Griff beside the fallen body', () => {
    const r = fight([bm('pack', 'm', 3, 1, { keywords: ['T'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff()] });
    expect(story(r).slice(0, 4)).toEqual(['death m', 'summon pup @1', 'summon pup @1', 'hand-summon b2_griff from g @1']);
  });

  it('both sides resolve it identically', () => {
    const ours = (): BoardMinion[] => [bm('pack', 'm', 3, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)];
    const mine = story(fight(ours(), wall(), { handMinions: [griff()] }, 'player'), 'player');
    const theirs = story(fight(ours(), wall(), { handMinions: [griff()] }, 'enemy'), 'enemy');
    expect(firstIndex(mine, 'rise m')).toBeLessThan(firstIndex(mine, 'hand-summon'));
    expect(theirs.slice(0, 5)).toEqual(mine.slice(0, 5));
  });

  it('is deterministic: the same seed gives the same log', () => {
    const go = () => fight([bm('pack', 'm', 3, 1, { keywords: ['T', 'R'] }), bm('nanobot', 'k', 1, 5000)], wall(), { handMinions: [griff('g1'), griff('g2')] }, 'player', 31);
    expect(JSON.stringify(go().events)).toBe(JSON.stringify(go().events));
  });
});
