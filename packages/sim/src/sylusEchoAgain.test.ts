import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent, type SourceTriggerEvent } from '@game/core';
import { createRun, reduceWithPresentation, type BoardCard, type RunState } from './index';
import { fireRecruitDeathrattlesForTest } from './recruit';

/** R-SYLUS-ECHO-AGAIN-01: every Echo repeat a Sylus adds is marked as its own moment, by that Sylus, in every phase. */
const ECHO: BoardMinion = { cardId: 'pack', attack: 1, health: 1 };
const wall: BoardMinion = { cardId: 'omen', attack: 50, health: 4000 };
const sylus = (golden = false): BoardMinion => ({ cardId: 'sylus', attack: 0, health: 4000, golden });
const fight = (mine: BoardMinion[], foe: BoardMinion[]) => simulate(mine, foe, makeRng(7), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
const marks = (events: readonly CombatEvent[]) => events.filter((e): e is Extract<CombatEvent, { type: 'echoAgain' }> => e.type === 'echoAgain');

describe('in a fight', () => {
  const packOf = (r: ReturnType<typeof fight>, side: 'player' | 'enemy' = 'player') => r.initial[side].find((m) => m.cardId === 'pack')!.uid;

  it('one Sylus marks one repeat, after the Echo itself and before what the repeat summons', () => {
    const r = fight([ECHO, sylus()], [wall]), pack = packOf(r), m = marks(r.events).filter((e) => e.target === pack);
    expect(m).toHaveLength(1);
    expect(r.initial.player.find((u) => u.uid === m[0]!.source)?.cardId).toBe('sylus');
    const at = r.events.indexOf(m[0]!), dies = r.events.findIndex((e) => e.type === 'death' && e.target === pack);
    const summons = r.events.flatMap((e, i) => (e.type === 'summon' && i > dies ? [i] : []));
    expect(dies).toBeLessThan(at);
    expect(summons.filter((i) => i < at)).toHaveLength(2); // the pack's own two
    expect(summons.some((i) => i > at)).toBe(true);
  });
  it('a gilded Sylus marks two, two Syluses one each, and none without him', () => {
    const gild = marks(fight([ECHO, sylus(true)], [wall]).events);
    expect(gild).toHaveLength(2);
    expect(new Set(gild.map((e) => e.source)).size).toBe(1);
    expect(new Set(marks(fight([ECHO, sylus(), sylus()], [wall]).events).map((e) => e.source)).size).toBe(2);
    expect(marks(fight([ECHO, { ...wall, attack: 0 }], [wall]).events)).toHaveLength(0);
  });
  it('the enemy\'s Sylus marks his own', () => {
    const r = fight([wall], [ECHO, sylus()]), m = marks(r.events);
    expect(m.map((e) => e.target)).toContain(packOf(r, 'enemy'));
    expect(r.initial.enemy.some((u) => u.uid === m[0]!.source)).toBe(true);
  });
  it('an Echo made to go off without a death (Echohorn) is repeated and marked too', () => {
    const r = fight([{ cardId: 'spore', attack: 1, health: 400 }, { cardId: 'b2_echohorn', attack: 3, health: 400 }, sylus()], [{ cardId: 'omen', attack: 1, health: 4000 }]);
    expect(marks(r.events).length).toBeGreaterThan(0);
  });
});

const mk = (id: string, uid: string, extra: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[id]!;
  return { uid, cardId: d.id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...extra } as BoardCard;
};
const shop = (board: BoardCard[], extra: Partial<RunState> = {}): RunState => ({ ...createRun(1, 'warden'), wave: 6, phase: 'recruit', board, ...extra }) as RunState;

describe('in the Shop', () => {
  it('records what each repeat alone gave, in order', () => {
    const body = mk('pack', 'e1'), s = shop([mk('sylus', 's1', { golden: true })]);
    fireRecruitDeathrattlesForTest(s, body);
    const fx = s.echoAgainFx!;
    expect(fx.map((f) => [f.sourceUid, f.targetUid, f.cardId])).toEqual([['s1', 'e1', 'pack'], ['s1', 'e1', 'pack']]);
    expect(fx.map((f) => f.arrivals.length)).toEqual([2, 2]);
    const all = fx.flatMap((f) => f.arrivals);
    expect(new Set(all).size).toBe(4);
    expect(s.board).toHaveLength(7); // Sylus, the Echo's own two, and the repeats' four
  });
  it('the numbers of a repeat are its own, and the same as the Echo\'s', () => {
    const s = shop([mk('stray', 'a'), mk('sylus', 's1')]), was = s.board[0]!.attack + s.board[0]!.health;
    fireRecruitDeathrattlesForTest(s, mk('spore', 'e1'));
    const [f] = s.echoAgainFx!, given = f!.gains.find((g) => g.uid === 'a');
    expect(given).toBeTruthy();
    expect(s.board[0]!.attack + s.board[0]!.health - was).toBe(2 * (given!.attack + given!.health));
    expect(f!.fxEnd).toBeGreaterThanOrEqual(f!.fxStart);
  });
  it('nothing is recorded without a Sylus', () => {
    const s = shop([mk('stray', 'a')]);
    fireRecruitDeathrattlesForTest(s, mk('pack', 'e1'));
    expect(s.echoAgainFx ?? []).toEqual([]);
  });
});

describe('at End of Turn', () => {
  it('each repeat is its own beat inside the Echo\'s, sourced on Sylus, with the marker first', () => {
    const s = shop([mk('pack', 'e1'), mk('sylus', 's1')], { questRecurringEndOfTurn: ['triggerLeftmostEcho'] } as Partial<RunState>);
    const evts = reduceWithPresentation(s, { type: 'faceOmen' }, true).batch?.events ?? [];
    const again = evts.filter((e): e is SourceTriggerEvent => (e as { trigger?: string }).trigger === 'echoAgain');
    expect(again.map((t) => [t.source.uid, t.policyKey])).toEqual([['s1', 'system:echoAgain:repeat']]);
    expect(again[0]!.parentId).toBeTruthy();
    expect(evts.filter((e) => (e as { parentId?: string }).parentId === again[0]!.id).map((e) => e.type)[0]).toBe('echoAgain');
  });
});
