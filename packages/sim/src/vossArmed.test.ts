/**
 * R-VOSS-ARMED-01 — BELLRINGER VOSS'S ARMED MODEL (owner ruling 2026-12-03). "He only copies while armed." Placed:
 * not armed. His next End of Turn arms him. The End of Turn after that copies (Chronos repeats too) and disarms him. A
 * combat End of Turn copies only while armed and leaves him armed; while not armed it does nothing. The state is read
 * off the per-instance `eotTick` (core's `eotArmed`), which snapshots carry, so recorded boards fight the same way.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { eotArmed, type CombatEvent } from '@game/core';
import { createRun, reduce, snapshotBoard, type BoardCard, type BoardSnapshot, type RunState } from './index';
import { applyEndOfTurn } from './recruit';

const card = (uid: string, cardId: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: 1, health: 400, keywords: [], golden: false, ...extra };
};
const armed = (s: RunState): boolean => eotArmed(s.board.find((c) => c.uid === 'v')!.eotTick, 2);
const copies = (s: RunState): number => s.hand.filter((c) => c.cardId === 'stray').length;
const endTurn = (s: RunState, over: Partial<RunState> = {}): RunState => {
  const next = { ...s, ...over, hand: [...s.hand], board: s.board.map((c) => ({ ...c })) } as RunState;
  applyEndOfTurn(next);
  return next;
};

describe('R-VOSS-ARMED-01: the Shop cycle', () => {
  it('12 turns: placed empty, arms, copies and disarms, arms again', () => {
    let s: RunState = { ...createRun(1), phase: 'recruit', board: [card('l', 'stray'), card('v', 'n2_bellringer')], hand: [] };
    const seen: string[] = [];
    for (let turn = 1; turn <= 12; turn++) {
      const before = copies(s);
      const wasArmed = armed(s);
      s = endTurn(s);
      seen.push(`${wasArmed ? 'armed' : 'empty'}:${copies(s) - before}:${armed(s) ? 'armed' : 'empty'}`);
      s = { ...s, hand: [] };
    }
    // Each entry: the Shop turn's state, the copies its End of Turn made, the state after it.
    expect(seen).toEqual(Array.from({ length: 12 }, (_, i) => (i % 2 === 0 ? 'empty:0:armed' : 'armed:1:empty')));
  });

  it('Chronos while armed: every repeat copies, then he disarms; while not armed the repeat does nothing', () => {
    const armedRun: RunState = { ...createRun(1), phase: 'recruit', board: [card('l', 'stray'), card('v', 'n2_bellringer', { eotTick: 1 })], hand: [] };
    const fired = endTurn(armedRun, { extraEotThisTurn: true } as Partial<RunState>);
    expect(copies(fired), 'two fires, two copies').toBe(2);
    expect(armed(fired)).toBe(false);
    const fresh: RunState = { ...armedRun, board: [card('l', 'stray'), card('v', 'n2_bellringer')] };
    const armedNow = endTurn(fresh, { extraEotThisTurn: true } as Partial<RunState>);
    expect(copies(armedNow)).toBe(0);
    expect(armed(armedNow)).toBe(true);
  });

  it('a gilded Voss copies both neighbours on the same armed rule', () => {
    const s: RunState = { ...createRun(1), phase: 'recruit', board: [card('l', 'stray'), card('v', 'n2_bellringer', { golden: true, eotTick: 1 }), card('r', 'stray')], hand: [] };
    expect(copies(endTurn(s))).toBe(2);
    expect(copies(endTurn({ ...s, board: s.board.map((c) => (c.uid === 'v' ? { ...c, eotTick: 0 } : c)) }))).toBe(0);
  });
});

describe('R-VOSS-ARMED-01: in combat', () => {
  const claw = (): BoardCard => card('dc', 'b2_dawnclaw', { health: 1, keywords: ['T'] });
  const foes = (wave: number): BoardSnapshot => ({
    v: 1, wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: 400,
    minions: [{ cardId: 'sandbag', attack: 50, health: 4000, keywords: [] }], seed: 1, origin: 'self',
  });
  /** Face the fight with Voss at `tick` BEFORE the turn's End of Turn (faceOmen runs it), and Roomworks re-firing him. */
  const fight = (tickBeforeEot: number) => {
    const s = { ...createRun(7, 'myra', 'ascent', undefined as never, 'set2'), phase: 'recruit', embers: 60, hand: [], tier: 4,
      board: [card('k', 'dw_gangplank'), card('v', 'n2_bellringer', { eotTick: tickBeforeEot }), claw(), card('r', 'd2_roomworks')] } as RunState;
    const fought = reduce({ ...s, servedBoards: { [s.wave]: foes(s.wave) } }, { type: 'faceOmen' }) as RunState;
    const events = fought.lastCombat!.events as CombatEvent[];
    const vUid = fought.lastCombat!.initial.player.find((m) => m.cardId === 'n2_bellringer')!.uid;
    const combatCopied = events.some((e) => e.type === 'toHand' && e.cardId === 'dw_gangplank' && e.source === vUid);
    const tickInFight = fought.lastCombat!.initial.player.find((m) => m.cardId === 'n2_bellringer')!.eotTick ?? 0;
    return { combatCopied, tickInFight, after: fought };
  };

  it('armed in the fight (his End of Turn just armed him): an external trigger copies, and he stays armed', () => {
    const r = fight(0); // placed this turn: the End of Turn arms him
    expect(eotArmed(r.tickInFight, 2)).toBe(true);
    expect(r.combatCopied).toBe(true);
    expect(eotArmed(r.after.board.find((c) => c.cardId === 'n2_bellringer')!.eotTick, 2), 'still armed after the fight').toBe(true);
  });

  it('not armed in the fight (his End of Turn just copied and disarmed him): an external trigger does nothing', () => {
    const r = fight(1);
    expect(eotArmed(r.tickInFight, 2)).toBe(false);
    expect(r.combatCopied).toBe(false);
  });
});

describe('R-VOSS-ARMED-01: snapshots carry the state', () => {
  it('a recorded board keeps his End of Turn count, so the replayed body is armed exactly as the live one', () => {
    for (const tick of [1, 2, 3]) {
      const s: RunState = { ...createRun(3), phase: 'recruit', board: [card('l', 'stray'), card('v', 'n2_bellringer', { eotTick: tick })], hand: [] };
      const snap = snapshotBoard(s);
      const m = snap.minions.find((x) => x.cardId === 'n2_bellringer')!;
      expect(eotArmed(m.eotTick, 2), `tick ${tick}`).toBe(eotArmed(tick, 2));
    }
  });
});

/**
 * The owner's follow-up ruling (2026-12-03): Frontdrake, Money Maker and Stonehorn Archivist follow the SAME armed rule,
 * through the same code path (`eotArmedFire` in the Shop, core's `eotArmed` in combat). A cadence of N arms on the End of
 * Turn before its firing turn, so each keeps its N.
 */
describe.each([
  ['frontdrake', 3], ['moneymaker', 2], ['b2_stonehorn', 2], ['n2_bellringer', 2],
] as const)('R-VOSS-ARMED-01: %s (every %i)', (cardId, every) => {
  const board = (tick?: number): BoardCard[] => [card('l', 'stray'), card('v', cardId, tick === undefined ? {} : { eotTick: tick })];
  const hand = (): BoardCard[] => [card('h', 'stray')];
  const gained = (before: RunState, after: RunState): number => after.hand.length - before.hand.length;

  it('12 turns: not armed when played, armed on the turn before each fire, fires, disarms', () => {
    let s: RunState = { ...createRun(1), phase: 'recruit', tier: 6, board: board(), hand: hand() };
    for (let turn = 1; turn <= 12; turn++) {
      const wasArmed = eotArmed(s.board.find((c) => c.uid === 'v')!.eotTick, every);
      if (turn === 1) expect(wasArmed, 'not armed on the turn it is played').toBe(false);
      const next = endTurn(s);
      expect(gained(s, next) > 0, `turn ${turn}: fires exactly while armed`).toBe(wasArmed);
      expect(wasArmed, `turn ${turn}: armed on its firing turns`).toBe(turn % every === 0);
      if (wasArmed) expect(eotArmed(next.board.find((c) => c.uid === 'v')!.eotTick, every), 'disarms after it fires').toBe(false);
      s = { ...next, hand: hand() };
    }
  });

  it('Chronos while armed: every repeat fires, then it disarms', () => {
    const s: RunState = { ...createRun(1), phase: 'recruit', tier: 6, board: board(every - 1), hand: hand() };
    const once = endTurn(s);
    const twice = endTurn(s, { extraEotThisTurn: true } as Partial<RunState>);
    expect(gained(s, once)).toBeGreaterThan(0);
    expect(gained(s, twice)).toBe(2 * gained(s, once));
    expect(eotArmed(twice.board.find((c) => c.uid === 'v')!.eotTick, every)).toBe(false);
  });
});

describe('R-VOSS-ARMED-01: a combat End of Turn fires the others only while armed', () => {
  const claw = (): BoardCard => card('dc', 'b2_dawnclaw', { health: 1, keywords: ['T'] });
  const foes = (wave: number): BoardSnapshot => ({
    v: 1, wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: 400,
    minions: [{ cardId: 'sandbag', attack: 50, health: 4000, keywords: [] }], seed: 1, origin: 'self',
  });
  const combatFired = (cardId: string, tickBeforeEot: number): { fired: boolean; tick: number } => {
    const s = { ...createRun(7, 'myra', 'ascent', undefined as never, 'set2'), phase: 'recruit', embers: 60, hand: [], tier: 6,
      board: [card('x', cardId, { eotTick: tickBeforeEot }), claw(), card('r', 'd2_roomworks')] } as RunState;
    const fought = reduce({ ...s, servedBoards: { [s.wave]: foes(s.wave) } }, { type: 'faceOmen' }) as RunState;
    const events = fought.lastCombat!.events as CombatEvent[];
    const body = fought.lastCombat!.initial.player.find((m) => m.cardId === cardId)!;
    return { fired: events.some((e) => e.type === 'toHand' && e.source === body.uid), tick: body.eotTick ?? 0 };
  };
  it.each([['frontdrake', 3], ['moneymaker', 2]] as const)('%s: armed in the fight fires; not armed does nothing', (cardId, every) => {
    for (const before of [0, 1, 2, 3, 4, 5]) {
      const r = combatFired(cardId, before);
      expect(r.fired, `${cardId} tick ${before} -> fight tick ${r.tick}`).toBe(eotArmed(r.tick, every));
    }
  });
});
