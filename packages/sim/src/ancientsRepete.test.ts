/**
 * ANCIENTS × RE-PETE (owner pairings 2026-10-02). Second Hand (passive): "At the end of every 3rd turn, get a plain copy
 * of the left-most card in your hand." Every pairing in the phase(s) it fires in.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';
import {
  ANCIENT_IDS, ancientCombatMods, ancientOfferText, ancientSecondHandCountdown, createRun, enableAncients, handCap, heroPowerArmed, heroPowerText, reduce,
  type AncientId, type BoardCard, type BoardSnapshot, type RunState, type ShopCard,
} from './index';

const BASE = 'At the end of every 3rd turn, get a plain copy of the left-most card in your hand.';
const plain = (c: (typeof CARD_INDEX)[string]) => !!c && !c.spell && !c.ruby && !c.token && c.effects.length === 0 && c.keywords.length === 0 && !c.universalTribe;
const NEUTRALS = Object.values(CARD_INDEX).filter((c) => plain(c) && c.tribe === 'neutral' && !c.tribe2 && !c.henchman).map((c) => c.id);
const N = (i: number) => NEUTRALS[i % NEUTRALS.length]!;
/** Shop spells with no target and no Discover of their own: safe to hold, buy and lock. */
const SPELLS = Object.values(CARD_INDEX).filter((c) => !!c && c.spell && !c.token && !c.gift && !c.ruby && !(c.chooseOne?.length) && (c.cost ?? 0) <= 3).map((c) => c.id);

const card = (uid: string, cardId: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...extra };
};
const base = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'repete'), phase: 'recruit', embers: 99, hand: [], ...over } as RunState);
const picked = (id: AncientId, over: Partial<RunState> = {}): RunState => {
  let s = enableAncients(base(over));
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: [id, ...ANCIENT_IDS.filter((a) => a !== id).slice(0, 2)] } };
  s = reduce(s, { type: 'pickAncient', id });
  expect(s.ancients!.picked).toBe(id);
  return s;
};
const foes = (wave: number, attack: number, health: number): BoardSnapshot => ({
  v: 1, wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: health,
  minions: [{ cardId: 'sandbag', attack, health, keywords: [] }], seed: 1, origin: 'self',
});
const fightNow = (s: RunState, attack = 0, health = 400): RunState => reduce({ ...s, servedBoards: { [s.wave]: foes(s.wave, attack, health) } }, { type: 'faceOmen' });
const events = (s: RunState): CombatEvent[] => s.lastCombat!.events as CombatEvent[];
const offer = (uid: string, cardId: string): ShopCard => ({ uid, cardId } as ShopCard);
/** Buy `ids` one at a time from a fresh shop row (never 3 of a card, so no triple). */
const buyAll = (s: RunState, ids: string[]): RunState => ids.reduce((t, id, i) => {
  const u = `o${i}`;
  const next = reduce({ ...t, shop: [offer(u, id)] }, { type: 'buy', uid: u });
  expect(next, `bought ${id}`).not.toBe(t);
  return next;
}, s);

describe('Re-Pete × every Ancient has a written pairing', () => {
  it('all six are written (no "Not written yet."), and none uses an em dash', () => {
    for (const id of ANCIENT_IDS) {
      expect(ancientOfferText('repete', id)).not.toBe('Not written yet.');
      expect(ancientOfferText('repete', id)).not.toMatch(/—|--/);
    }
  });
  it('the fixtures are what the tests assume', () => {
    expect(NEUTRALS.length).toBeGreaterThanOrEqual(8);
    expect(SPELLS.length).toBeGreaterThanOrEqual(6);
  });
  it('without Ancients, Second Hand copies the left-most hand card at the end of turn 3 only', () => {
    const s3 = fightNow(base({ wave: 3, hand: [card('h', N(0), { attack: 9 })] }));
    expect(s3.hand.map((c) => c.cardId)).toEqual([N(0), N(0)]);
    expect(s3.hand[1]!.attack, 'plain').toBe(CARD_INDEX[N(0)]!.attack);
    const s2 = fightNow(base({ wave: 2, hand: [card('h', N(0))] }));
    expect(s2.hand.length).toBe(1);
  });
});

describe('Re-Pete × DEATH: "Get a copy of the last minion that died in combat"', () => {
  it('when the fight ends, a plain copy of the LAST friendly minion that died flies to hand (a live toHand)', () => {
    let s = picked('death', { wave: 1, board: [card('a', N(0), { attack: 1, health: 5 }), card('b', N(1), { attack: 1, health: 5 })] });
    expect(ancientCombatMods(s).ancientLastDeathCopy).toEqual({ label: 'Ancient of Death' });
    s = fightNow(s, 50, 1000);
    const ev = events(s);
    const deaths = ev.filter((e): e is Extract<CombatEvent, { type: 'death' }> => e.type === 'death' && e.side === 'player');
    expect(deaths.length).toBe(2);
    const lastUid = deaths[deaths.length - 1]!.target;
    const lastCard = s.lastCombat!.initial.player.find((m) => m.uid === lastUid)!.cardId;
    const toHand = ev.filter((e): e is Extract<CombatEvent, { type: 'toHand' }> => e.type === 'toHand' && e.side === 'player');
    expect(toHand.map((e) => e.cardId)).toEqual([lastCard]);
    expect(ev.indexOf(toHand[0]!), 'after the last death').toBeGreaterThan(ev.indexOf(deaths[1]!));
    s = reduce(s, { type: 'resolveCombat' });
    const copy = s.hand.find((c) => c.cardId === lastCard)!;
    expect(copy).toBeDefined();
    expect(copy.attack, 'plain: the base Attack, not the 1 the body had').toBe(CARD_INDEX[lastCard]!.attack);
  });
  it('no friendly death: nothing', () => {
    const s = fightNow(picked('death', { wave: 1, board: [card('a', N(0), { attack: 50, health: 50 })] }), 0, 1);
    expect(events(s).some((e) => e.type === 'toHand')).toBe(false);
  });
  it('the mod is absent without the pairing', () => {
    expect(ancientCombatMods(picked('war')).ancientLastDeathCopy).toBeUndefined();
  });
});

describe('Re-Pete × FORTUNE: "When you buy 6 cards, discover one of them. It\'s locked in your hand for 1 turn."', () => {
  it('the 6th buy opens a Discover of those cards; the pick is locked until next turn; the power counts down', () => {
    let s = picked('fortune', { wave: 4 });
    expect(heroPowerText(s)).toBe(`${BASE} Every **6** cards you buy, Discover one of them. It is locked in your hand for **1** turn (**6** more to go).`);
    const ids = [N(0), N(1), N(2), N(3), N(4)];
    s = buyAll(s, ids);
    expect(heroPowerText(s)).toContain('(**1** more to go)');
    expect(s.discover).toBeFalsy();
    s = buyAll(s, [N(5)]);
    expect(s.discover!.length).toBe(3);
    for (const id of s.discover!) expect([...ids, N(5)]).toContain(id);
    expect(heroPowerText(s)).toContain('(**6** more to go)');
    const pick = s.discover![0]!;
    s = reduce(s, { type: 'discover', index: 0 });
    const locked = s.hand[s.hand.length - 1]!;
    expect(locked.cardId).toBe(pick);
    expect(locked.lockedUntilWave).toBe(5);
    expect(reduce(s, { type: 'play', uid: locked.uid }), 'unplayable this turn').toBe(s);
  });
  it('owner ruling "Offer spells too": a window of all spells offers spells, and a locked SPELL cannot be cast this turn', () => {
    let s = picked('fortune', { wave: 4 });
    const six = SPELLS.slice(0, 6);
    s = buyAll(s, six);
    expect(s.discover!.length).toBe(3);
    for (const id of s.discover!) expect(six).toContain(id);
    s = reduce(s, { type: 'discover', index: 0 });
    const locked = s.hand[s.hand.length - 1]!;
    expect(CARD_INDEX[locked.cardId]!.spell).toBe(true);
    expect(locked.lockedUntilWave).toBe(5);
    expect(reduce(s, { type: 'play', uid: locked.uid }), 'a locked spell is not cast').toBe(s);
  });
  it('a mixed window offers from both minions and spells (the draw sees all six)', () => {
    const mixed = [N(0), SPELLS[0]!, N(1), SPELLS[1]!, N(2), SPELLS[2]!];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      let s = picked('fortune', { wave: 4, seed, rngCursor: seed * 7919 });
      s = buyAll(s, mixed);
      for (const id of s.discover!) { expect(mixed).toContain(id); seen.add(id); }
    }
    expect([...seen].some((id) => CARD_INDEX[id]!.spell)).toBe(true);
    expect([...seen].some((id) => !CARD_INDEX[id]!.spell)).toBe(true);
  });
});

describe('Re-Pete × WAR: "Playing a duplicate card gives your other minions +4/+4." (owner 2026-11-16)', () => {
  const play = (s: RunState, uid: string): RunState => reduce(s, { type: 'play', uid } as never);
  it('playing a minion you already control a copy of gives your OTHER minions +4/+4, permanently', () => {
    let s = picked('war', { board: [card('a', N(0)), card('b', N(1))], hand: [card('h', N(0))] });
    expect(heroPowerText(s)).toBe(`${BASE} When you play a minion you already control a copy of, give your other minions **+4/+4**.`);
    s = play(s, 'h');
    const d0 = CARD_INDEX[N(0)]!, d1 = CARD_INDEX[N(1)]!;
    expect(s.board.find((c) => c.uid === 'a')).toMatchObject({ attack: d0.attack + 4, health: d0.health + 4 });
    expect(s.board.find((c) => c.uid === 'b')).toMatchObject({ attack: d1.attack + 4, health: d1.health + 4 });
    expect(s.board.find((c) => c.uid === 'h'), 'not the played minion').toMatchObject({ attack: d0.attack, health: d0.health });
  });
  it('a minion with no copy on the board, a copy only in hand, or another Ancient: nothing', () => {
    const d1 = CARD_INDEX[N(1)]!;
    const fresh = play(picked('war', { board: [card('b', N(1))], hand: [card('h', N(0)), card('h2', N(0))] }), 'h');
    expect(fresh.board.find((c) => c.uid === 'b')!.attack).toBe(d1.attack);
    const other = play(picked('fortune', { board: [card('a', N(0)), card('b', N(1))], hand: [card('h', N(0))] }), 'h');
    expect(other.board.find((c) => c.uid === 'b')!.attack).toBe(d1.attack);
  });
  it('Second Hand copies gain nothing extra any more', () => {
    const s = fightNow(picked('war', { wave: 3, hand: [card('h', N(0))] }));
    expect(s.hand[1]).toMatchObject({ attack: CARD_INDEX[N(0)]!.attack, health: CARD_INDEX[N(0)]!.health });
  });
});

describe('Re-Pete × GENESIS: "Copied minions are now exact copies"', () => {
  it('the copy keeps the current stats, buffs and keywords, under a fresh uid', () => {
    let s = picked('genesis', { wave: 3, hand: [card('h', N(0), { attack: 15, health: 22, keywords: ['T'], buffs: [{ source: 'Test', attack: 12, health: 18, count: 1 }] })] });
    expect(heroPowerText(s)).toBe('At the end of every 3rd turn, get an **exact** copy of the left-most card in your hand.');
    s = fightNow(s);
    const copy = s.hand[1]!;
    expect(copy).toMatchObject({ cardId: N(0), attack: 15, health: 22, keywords: ['T'] });
    expect(copy.buffs).toEqual([{ source: 'Test', attack: 12, health: 18, count: 1 }]);
    expect(copy.uid).not.toBe('h');
  });
});

describe('Re-Pete × TIME: "second hand triggers every 2 turns instead"', () => {
  it('fires at the end of turns 2 and 4 (not 3); the power prints the next trigger turn', () => {
    const s2 = picked('time', { wave: 2, hand: [card('h', N(0))] });
    expect(heroPowerText(s2)).toBe('At the end of every **2nd** turn, get a plain copy of the left-most card in your hand. Next: end of **this** turn.');
    expect(fightNow(s2).hand.length).toBe(2);
    const s3 = picked('time', { wave: 3, hand: [card('h', N(0))] });
    expect(heroPowerText(s3)).toContain('Next: turn **4**.');
    expect(fightNow(s3).hand.length).toBe(1);
    expect(fightNow(picked('time', { wave: 4, hand: [card('h', N(0))] })).hand.length).toBe(2);
  });

  // Owner report 2026-12-02: the badge read "now" while the tooltip said "Next: turn 10", and "2t" on a due turn. The
  // badge was hard-coded to every 3rd turn. One countdown now feeds the badge, the tooltip, the glow and the reducer.
  it('turns 1 to 12, real reducer: fires on the End of every even turn, and the badge, tooltip and glow agree every turn (R-ANCREPETE-07)', () => {
    let s = picked('time', { wave: 1, hand: [card('h', N(0), { attack: 9 })] });
    const fired: number[] = [];
    for (let turn = 1; turn <= 12; turn++) {
      expect(s.wave).toBe(turn);
      expect(s.phase).toBe('recruit');
      const c = ancientSecondHandCountdown(s);
      const even = turn % 2 === 0;
      expect(c.badge, `turn ${turn} Shop badge`).toBe(even ? 'now' : '1t');
      expect(c.nextTurn, `turn ${turn} next`).toBe(even ? turn : turn + 1);
      expect(heroPowerText(s), `turn ${turn} tooltip`).toContain(even ? 'Next: end of **this** turn.' : `Next: turn **${turn + 1}**.`);
      expect(heroPowerArmed(s), `turn ${turn} glow`).toBe(even);
      // Keep one plain card in hand so every fire is visible, and room to grow.
      // (The turn-6 Runeforge offer would block the fight, and an empty board loses every fight: neither is what Second Hand reads.)
      s = { ...s, hand: [card('h', N(0), { attack: 9 })], runeforgeOffer: undefined, discover: undefined, resolve: 30, armor: 30 };
      s = fightNow(s);
      if (s.hand.length > 1) fired.push(turn);
      if (even) {
        expect(s.hand.map((x) => x.cardId), `turn ${turn} copy`).toEqual([N(0), N(0)]);
        expect(s.hand[1]!.attack, 'a plain copy').toBe(CARD_INDEX[N(0)]!.attack);
      }
      // The fight and its replay: this turn's trigger is spent, so the count runs to the next even turn.
      expect(s.phase).toBe('combat');
      const after = ancientSecondHandCountdown(s);
      expect(after.badge, `turn ${turn} combat badge`).toBe(even ? '2t' : '1t');
      expect(after.nextTurn).toBe(even ? turn + 2 : turn + 1);
      expect(heroPowerText(s)).toContain(`Next: turn **${after.nextTurn}**.`);
      expect(heroPowerArmed(s), `turn ${turn} combat glow`).toBe(false);
      s = reduce(s, { type: 'resolveCombat' });
    }
    expect(fired).toEqual([2, 4, 6, 8, 10, 12]);
  });

  it('an empty hand copies nothing, and a full hand gets no copy (no overflow)', () => {
    expect(fightNow(picked('time', { wave: 2, hand: [] })).hand).toEqual([]);
    const full = Array.from({ length: handCap(base()) }, (_, i) => card(`h${i}`, N(i)));
    const s = fightNow(picked('time', { wave: 2, hand: full }));
    expect(s.hand.length).toBe(full.length);
  });

  it('without Ancients the same countdown runs every 3rd turn (the native badge is unchanged)', () => {
    const at = (wave: number, phase: RunState['phase'] = 'recruit') => ancientSecondHandCountdown(base({ wave, phase })).badge;
    expect([1, 2, 3, 4, 5, 6].map((w) => at(w))).toEqual(['2t', '1t', 'now', '2t', '1t', 'now']);
    expect(at(3, 'combat')).toBe('3t');
  });
});

// Owner report 2026-12-02: "chronos didnt trigger the extra hero power proc here - please fix that". Second Hand is an
// End of Turn effect, so Chronos repeats it like every other one (R-ANCREPETE-08).
describe('Re-Pete × Chronos: Second Hand repeats with your End of Turn effects', () => {
  const chronos = (uid: string, golden = false) => card(uid, 'chronos', { golden, health: 99 });
  const copiesAt = (board: BoardCard[], wave = 2, id: 'time' | null = 'time'): number => {
    const start = id ? picked(id, { wave, hand: [card('h', N(0), { attack: 9 })], board }) : base({ wave, hand: [card('h', N(0), { attack: 9 })], board });
    const s = fightNow(start);
    const copies = s.hand.slice(1);
    for (const c of copies) {
      expect(c.cardId).toBe(N(0));
      expect(c.attack, 'every copy is plain').toBe(CARD_INDEX[N(0)]!.attack);
    }
    return copies.length;
  };
  it('Chronos gives 2 copies, Gilded Chronos 3, two Chronos still 2 (best one counts)', () => {
    expect(copiesAt([])).toBe(1);
    expect(copiesAt([chronos('c')])).toBe(2);
    expect(copiesAt([chronos('c', true)])).toBe(3);
    expect(copiesAt([chronos('c1'), chronos('c2')])).toBe(2);
    expect(copiesAt([chronos('c1'), chronos('c2', true)])).toBe(3);
  });
  it('Chronos adds nothing on a turn Second Hand does not fire, and works without Ancients too', () => {
    expect(copiesAt([chronos('c')], 3)).toBe(0);
    expect(copiesAt([chronos('c')], 3, null)).toBe(2);
    expect(copiesAt([chronos('c')], 2, null)).toBe(0);
  });
  it('the countdown is unchanged by Chronos: "now" on the due turn, "2t" once it has fired', () => {
    const s = picked('time', { wave: 2, hand: [card('h', N(0))], board: [chronos('c')] });
    expect(ancientSecondHandCountdown(s).badge).toBe('now');
    expect(heroPowerArmed(s)).toBe(true);
    const after = fightNow(s);
    expect(ancientSecondHandCountdown(after).badge).toBe('2t');
    expect(heroPowerText(after)).toContain('Next: turn **4**.');
  });
});

describe('Re-Pete × BONDS: "When you Discover a card, your spell power improves by +1/+1." (owner 2026-11-16)', () => {
  it('each Discover pick improves your spells +1/+1; the text prints the total', () => {
    let s: RunState = { ...picked('bonds'), discover: [N(0), N(1), N(2)] };
    expect(heroPowerText(s)).toBe(`${BASE} When you **Discover** a card, improve your spells by **+1/+1**. Improved so far: **+0/+0**.`);
    const before = s.spellBonus ?? { attack: 0, health: 0 };
    s = reduce(s, { type: 'discover', index: 0 });
    expect(s.hand.map((c) => c.cardId)).toEqual([N(0)]);
    expect(s.spellBonus).toEqual({ attack: before.attack + 1, health: before.health + 1 });
    s = reduce({ ...s, discover: [N(3), N(4)] }, { type: 'discover', index: 1 });
    expect(s.spellBonus).toEqual({ attack: before.attack + 2, health: before.health + 2 });
    expect(heroPowerText(s)).toContain('Improved so far: **+2/+2**.');
  });
  it('Second Hand copies the left-most hand card again; without Bonds a Discover gives no spell power', () => {
    const s = fightNow(picked('bonds', { wave: 3, hand: [card('h', N(5))], board: [card('l', N(0), { health: 99 })] }));
    expect(s.hand.map((c) => c.cardId)).toEqual([N(5), N(5)]);
    const p: RunState = { ...picked('fortune'), discover: [N(0), N(1)] };
    expect(reduce(p, { type: 'discover', index: 0 }).spellBonus ?? { attack: 0, health: 0 }).toEqual(p.spellBonus ?? { attack: 0, health: 0 });
  });
});

describe('Re-Pete × save / restore and determinism', () => {
  it('the counters survive a JSON round trip', () => {
    let s = buyAll(picked('fortune', { wave: 4 }), [N(0), N(1), N(2)]);
    s = JSON.parse(JSON.stringify(s)) as RunState;
    expect(heroPowerText(s)).toContain('(**3** more to go)');
    s = buyAll(s, [N(3), N(4), N(5)]);
    expect(s.discover!.length).toBe(3);
    let w = reduce({ ...picked('bonds'), discover: [N(0), N(1)] }, { type: 'discover', index: 0 });
    w = JSON.parse(JSON.stringify(w)) as RunState;
    expect(heroPowerText(w)).toContain('Improved so far: **+1/+1**.');
  });
  it('every pairing replays identically from the same state', () => {
    for (const id of ANCIENT_IDS) {
      const run = () => {
        const s = picked(id, { wave: 6, hand: [card('h', N(5)), card('sp', SPELLS[0]!)], board: [card('a', N(0), { attack: 2, health: 3 }), card('b', N(1), { attack: 3, health: 2 })] });
        return reduce(fightNow(buyAll(s, [N(2), N(3), SPELLS[1]!]), 60, 1000), { type: 'resolveCombat' });
      };
      const a = run();
      const b = run();
      expect(JSON.stringify(a.lastCombat?.events), id).toBe(JSON.stringify(b.lastCombat?.events));
      expect(JSON.stringify(a.board), id).toBe(JSON.stringify(b.board));
      expect(JSON.stringify(a.hand), id).toBe(JSON.stringify(b.hand));
      expect(JSON.stringify(a.ancients), id).toBe(JSON.stringify(b.ancients));
    }
  });
});
