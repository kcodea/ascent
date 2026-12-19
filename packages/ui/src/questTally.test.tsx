// @vitest-environment jsdom
/**
 * QUEST (minion keyword): the tally under the card (the shared step counter), in the Shop chain and in combat.
 */
import { afterAll, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent, type Keyword } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, type BoardCard, type RunState } from '@game/sim';
import { stepProgress } from './cardText';
import { instView, liveBoardView } from './instView';
import { cardViewEqual } from './cardViewEqual';
import { Unit } from './Unit';
import { useGame } from './store';
import { descTextOf, mount, plainOf } from './renderedText.mount';
import { computeFrame, type UnitFrame } from './useCombatReplay';
import { replayOrder } from './choreo/replayOrder';

vi.mock('./fx/playDef', () => ({ playDef: vi.fn(() => null), canPlayDefs: vi.fn(() => false), ensureDefsReady: vi.fn(async () => undefined) }));

const QUEST: CardDef = {
  id: 'qt_play', name: 'Tally Probe', tribe: 'beast', tier: 1, attack: 3, health: 50, keywords: [], effects: [], token: true,
  text: '**Quest:** play **6** Beasts. **Reward:** +1 max Gold.',
  quest: { goal: { kind: 'play', count: 6, tribe: 'beast' }, reward: { kind: 'maxGold', amount: 1 } },
} as CardDef;
const DMG: CardDef = {
  id: 'qt_dmg', name: 'Tally Bruiser', tribe: 'neutral', tier: 1, attack: 3, health: 50, keywords: [], effects: [], token: true,
  text: '**Quest:** this deals **9** damage. **Reward:** +1 max Gold.',
  quest: { goal: { kind: 'damageDealt', count: 9 }, reward: { kind: 'maxGold', amount: 1 } },
} as CardDef;
// A Quest minion that ALSO has an Avenge: a copy with no tally falls through to its other counter.
const BOTH: CardDef = { ...QUEST, id: 'qt_both', effects: [{ on: 'avenge', do: 'noop', params: { count: 3 } }] } as unknown as CardDef;
for (const c of [QUEST, DMG, BOTH]) CARD_INDEX[c.id] = c;

const boardCard = (id: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[id]!;
  return { uid: 'b1', cardId: id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords] as Keyword[], golden: false, ...over } as BoardCard;
};

describe('Quest tally: the feed (stepProgress)', () => {
  it('a tracking copy reads current / goal', () => {
    expect(stepProgress('qt_play', { minionQuestProgress: 4 })).toEqual({ current: 4, total: 6, quest: true });
    expect(stepProgress('qt_play', { minionQuestProgress: 0 })).toEqual({ current: 0, total: 6, quest: true });
  });
  it('clamps at the goal and never below zero', () => {
    expect(stepProgress('qt_play', { minionQuestProgress: 11 })?.current).toBe(6);
    expect(stepProgress('qt_play', { minionQuestProgress: -2 })?.current).toBe(0);
  });
  it('a copy that does not track has no tally', () => {
    expect(stepProgress('qt_play', {})).toBeNull();
  });
  it('a paid Quest reports done (drawn as nothing; it only fires the done flare)', () => {
    expect(stepProgress('qt_play', { minionQuestProgress: 6, minionQuestDone: true })).toEqual({ current: 6, total: 6, quest: true, done: true });
  });
  it('a non-tracking copy of a card with another meter still shows that meter', () => {
    expect(stepProgress('qt_both', { avengeSeen: 2 })).toEqual({ current: 2, total: 3, avenge: true }); // an Avenge meter, drawn as a tally (R-TEXT-AVENGE-TALLY-01)
    expect(stepProgress('qt_both', { avengeSeen: 2, minionQuestProgress: 1 })).toEqual({ current: 1, total: 6, quest: true });
  });
  it('a view whose tally moved is a different view (the memo re-renders the card)', () => {
    const run = createRun(7);
    const a = liveBoardView(boardCard('qt_play', { minionQuestOwner: 'b1', minionQuestProgress: 3 }), run);
    expect(cardViewEqual(a, { ...a, stepProgress: { current: 4, total: 6, quest: true } })).toBe(false);
    expect(cardViewEqual(a, { ...a, stepProgress: { current: 6, total: 6, quest: true, done: true } })).toBe(false);
  });
});

describe('Quest tally: the Shop chain (instView)', () => {
  const onBoard = (card: BoardCard) => instView(card, 1, undefined, 0, 0, 0, 0, 0, 0, 0, 1, 0, undefined, undefined, { onBoard: true } as never);
  it('a board Quest minion wears its tally, from 0', () => {
    expect(onBoard(boardCard('qt_play', { minionQuestOwner: 'b1', minionQuestProgress: 0 })).stepProgress).toEqual({ current: 0, total: 6, quest: true });
    expect(onBoard(boardCard('qt_play', { minionQuestOwner: 'b1', minionQuestProgress: 5 })).stepProgress).toEqual({ current: 5, total: 6, quest: true });
  });
  it('a copy that never armed (another uid owns the progress) wears none', () => {
    expect(onBoard(boardCard('qt_play', { minionQuestOwner: 'other', minionQuestProgress: 5 })).stepProgress).toBeUndefined();
    expect(onBoard(boardCard('qt_play')).stepProgress).toBeUndefined();
  });
  it('a card in hand wears none (counters are a board readout)', () => {
    const inHand = instView(boardCard('qt_play', { minionQuestOwner: 'b1', minionQuestProgress: 5 }), 1, undefined, 0, 0, 0, 0, 0, 0, 0, 1, 0, undefined, undefined, { inHand: true } as never);
    expect(inHand.stepProgress).toBeUndefined();
  });
  it('the tally is the only count: the card text prints no (n/N) (owner 2026-11-30)', () => {
    const v = onBoard(boardCard('qt_play', { minionQuestOwner: 'b1', minionQuestProgress: 5 }));
    expect(v.stepProgress).toEqual({ current: 5, total: 6, quest: true });
    expect(v.text).toBe(QUEST.text);
  });
});

describe('Quest tally: combat (Unit) ticks live and leaves a body that stops tracking', () => {
  const m = mount(null);
  afterAll(() => m.unmount());
  const tallyOf = (u: UnitFrame, run: RunState): string | null => {
    act(() => { useGame.setState({ run, compactCards: false }); });
    m.render(<Unit u={u} side="you" />);
    return m.container.querySelector('.stepcounter:not(.questdone)')?.textContent ?? null;
  };
  const mine: BoardMinion[] = [{ cardId: 'qt_dmg', attack: 3, health: 50, keywords: [], sourceUid: 'b1', minionQuestProgress: 0 } as BoardMinion];
  const foes: BoardMinion[] = [{ cardId: 'sandbag', attack: 0, health: 400, keywords: ['T'] } as BoardMinion];
  const fight = simulate(mine, foes, makeRng(5), CARD_INDEX);
  const events = replayOrder(fight.events as CombatEvent[]);
  const names = new Map<string, string>();
  const unitAt = (upto: number): UnitFrame => computeFrame(fight.initial, events, upto, upto, names).player[0]!;
  const ticks = events.map((e, i) => (e.type === 'minionQuestProgress' ? i + 1 : -1)).filter((i) => i > 0);

  it('starts at the seeded count and moves on each minionQuestProgress event', () => {
    const run = createRun(7);
    expect(tallyOf(unitAt(0), run)).toBe('0/9');
    expect(ticks.length).toBeGreaterThanOrEqual(3);
    expect(tallyOf(unitAt(ticks[0]!), run)).toBe('3/9');
    expect(tallyOf(unitAt(ticks[1]!), run)).toBe('6/9');
    expect(tallyOf(unitAt(ticks[2]!), run)).toBe('9/9');
  });
  it('is gone once the Quest is paid', () => {
    const done = events.findIndex((e) => e.type === 'minionQuestComplete') + 1;
    expect(done).toBeGreaterThan(ticks[2]!); // staged after the hit that filled it: the full tally reads first
    expect(tallyOf(unitAt(done), createRun(7))).toBeNull();
  });
  it('a body that stopped tracking (it died, or it is a summoned copy) wears none, and its text prints no count', () => {
    const u: UnitFrame = { ...unitAt(ticks[0]!), minionQuestStopped: true };
    expect(tallyOf(u, createRun(7))).toBeNull();
    expect(descTextOf(m.container)).not.toContain('3/9');
  });
  it('a tracking body shows n/N in its tally, never in its text', () => {
    expect(tallyOf(unitAt(ticks[0]!), createRun(7))).toBe('3/9');
    expect(descTextOf(m.container)).toBe(plainOf(DMG.text));
  });
});
