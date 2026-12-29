/**
 * QUEST (minion keyword) in combat: the completion is its OWN beat, the evolve chains behind it, and playback at any
 * speed (or skipped) ends in the same state with nothing left scheduled.
 *
 * Driven by real fights through `simulate`, so the event shapes are the engine's, not a fixture's.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent } from '@game/core';
import { CARD_INDEX, STORY_ADVENTURES } from '@game/content';
import { buildBeats, RIDER_TYPES } from '../combatBeats';
import { compileMoments } from './compile';
import { replayBeats, replayOrder } from './replayOrder';
import { isQuestBeat, questCompletesIn, stageQuestBeats } from './questBeats';
import { holdMs } from './clock';
import { runMomentCues } from './score';
import { momentKind } from './kinds';
import { QUEST_FX, isQuestEvolveForm, questEvolveSource, resetQuestEvolveIndex } from '../questFx/questFxConfig';
import { computeFrame } from '../useCombatReplay';

vi.mock('../fx/playDef', () => ({ playDef: vi.fn(() => () => {}), canPlayDefs: vi.fn(() => false) }));
vi.mock('../fx/combatAnchors', () => ({ anchorsForUnits: vi.fn(() => null) }));

const EVOLVER: CardDef = {
  id: 'qb_dmg', name: 'Beat Bruiser', tribe: 'neutral', tier: 1, attack: 3, health: 60, keywords: [], effects: [], token: true,
  text: '**Quest:** this deals **6** damage. **Reward:** evolve.',
  quest: { goal: { kind: 'damageDealt', count: 6 }, reward: { kind: 'evolve', into: 'qb_big' } },
} as CardDef;
const BIG: CardDef = { id: 'qb_big', name: 'Beat Brute', tribe: 'neutral', tier: 1, attack: 3, health: 60, keywords: [], effects: [], token: true, text: 'The evolved form.' } as CardDef;
const PAYER: CardDef = {
  id: 'qb_gold', name: 'Beat Banker', tribe: 'neutral', tier: 1, attack: 3, health: 60, keywords: [], effects: [], token: true,
  text: '**Quest:** this deals **6** damage. **Reward:** +1 max Gold.',
  quest: { goal: { kind: 'damageDealt', count: 6 }, reward: { kind: 'maxGold', amount: 1 } },
} as CardDef;
const FRAIL: CardDef = { ...PAYER, id: 'qb_frail', name: 'Beat Frail', health: 1, quest: { goal: { kind: 'damageDealt', count: 3 }, reward: { kind: 'maxGold', amount: 1 } } } as CardDef;
for (const c of [EVOLVER, BIG, PAYER, FRAIL]) CARD_INDEX[c.id] = c;
resetQuestEvolveIndex();

const quester = (cardId: string): BoardMinion => ({ cardId, attack: CARD_INDEX[cardId]!.attack, health: CARD_INDEX[cardId]!.health, keywords: [], sourceUid: 'b1', minionQuestProgress: 0 } as BoardMinion);
const wall = (attack = 0): BoardMinion => ({ cardId: 'sandbag', attack, health: 400, keywords: ['T'] } as BoardMinion);
const fight = (mine: BoardMinion[], foes: BoardMinion[]) => simulate(mine, foes, makeRng(5), CARD_INDEX);
const types = (es: readonly CombatEvent[]): string[] => es.map((e) => e.type);

describe('questBeats: the completion is staged as its own beat', () => {
  const r = fight([quester('qb_dmg')], [wall()]);
  const raw = r.events as CombatEvent[];
  const ordered = replayOrder(raw);
  const moments = replayBeats(raw);
  const questAt = moments.findIndex((m) => m.kind === 'minionQuestComplete');

  it('the raw log is untouched: its Quest events are still silent riders', () => {
    expect(RIDER_TYPES.has('minionQuestComplete')).toBe(true);
    expect(raw.some((e) => isQuestBeat(e))).toBe(false);
    const stripped = raw.filter((e) => e.type !== 'minionQuestProgress' && e.type !== 'minionQuestComplete');
    expect(types(compileMoments(raw).map((m) => m.primary))).toEqual(types(compileMoments(stripped).map((m) => m.primary)));
    expect(types(buildBeats(raw).map((b) => b.primary))).toEqual(types(buildBeats(stripped).map((b) => b.primary)));
  });

  it('the replay order holds the same events, with the completion moved to stand right before its evolve', () => {
    expect(ordered).toHaveLength(raw.length);
    expect([...types(ordered)].sort()).toEqual([...types(raw)].sort());
    const c = ordered.findIndex((e) => e.type === 'minionQuestComplete');
    expect(isQuestBeat(ordered[c])).toBe(true);
    expect(ordered[c + 1]).toMatchObject({ type: 'ascend', into: 'qb_big' });
    expect(raw.findIndex((e) => e.type === 'minionQuestComplete')).toBeLessThanOrEqual(c); // never earlier than where it rode
  });

  it('it compiles to a moment of its own, and the evolve is the very next moment', () => {
    expect(questAt).toBeGreaterThan(0);
    const m = moments[questAt]!;
    expect(m.end - m.start).toBe(1);
    expect(momentKind(m.primary)).toBe('minionQuestComplete');
    expect(moments[questAt + 1]!.kind).toBe('ascend');
    expect(questCompletesIn(ordered, m.start, m.end)).toEqual([{ uid: (m.primary as { target: string }).target, evolves: true }]);
    // the two mirrors agree on the staged order too (compileMoments re-implements buildBeats on purpose)
    expect(types(buildBeats(ordered).map((b) => b.primary))).toEqual(types(compileMoments(ordered).map((x) => x.primary)));
  });

  it('the clock gives each beat its real length: a lead in, the whole completion, then the whole flip', () => {
    const before = moments[questAt - 1]!, quest = moments[questAt]!, evolve = moments[questAt + 1]!, after = moments[questAt + 2];
    expect(holdMs(quest, before, 1)).toBe(QUEST_FX.leadMs);
    expect(holdMs(evolve, quest, 1)).toBe(QUEST_FX.completeMs); // the evolve beat starts when the completion has played
    expect(holdMs(evolve, quest, 2)).toBe(QUEST_FX.completeMs / 2); // accelerated: the same shape, faster
    expect(after, 'the fight goes on after the evolve').toBeDefined();
    expect(holdMs(after!, evolve, 1)).toBe(QUEST_FX.evolveMs); // nothing else resolves while the card is in the air
    expect(holdMs(after!, evolve, 4)).toBe(QUEST_FX.evolveMs / 4);
  });

  it('the timeline GROWS by the two beats (counting beats does not prove they got room)', () => {
    const total = (ms: ReturnType<typeof replayBeats>): number => ms.reduce((sum, m, i) => (i === 0 ? 0 : sum + holdMs(m, ms[i - 1], 1)), 0);
    const without = raw.filter((e) => e.type !== 'minionQuestComplete' && e.type !== 'ascend');
    const grew = total(moments) - total(replayBeats(without));
    // Two new beats: lead + completion + flip, less the one ordinary hold they replaced (under half a second).
    expect(grew).toBeGreaterThanOrEqual(QUEST_FX.evolveMs + QUEST_FX.completeMs - 600);
    expect(grew).toBeLessThanOrEqual(QUEST_FX.leadMs + QUEST_FX.completeMs + QUEST_FX.evolveMs);
  });

  it('a Quest form is told apart from any other transform', () => {
    expect(isQuestEvolveForm('qb_big')).toBe(true);
    expect(questEvolveSource('qb_big')).toBe('qb_dmg');
    // Fable's Quests are rolled, not printed: without this his legend showed before the flip (owner 2026-12-27).
    for (const x of STORY_ADVENTURES) expect(questEvolveSource(x.legend), x.id).toBe('pip');
    expect(isQuestEvolveForm('taragosa')).toBe(false); // Tara's ascension keeps its own presentation and pacing
  });

  it('a completion with no evolve stands before the next swing and holds its read', () => {
    const p = fight([quester('qb_gold')], [wall()]);
    const ord = replayOrder(p.events as CombatEvent[]);
    const ms = replayBeats(p.events as CombatEvent[]);
    const at = ms.findIndex((m) => m.kind === 'minionQuestComplete');
    expect(at).toBeGreaterThan(0);
    const next = ms[at + 1];
    if (next) {
      expect(next.primary.type).toBe('attack');
      expect(holdMs(next, ms[at]!, 1)).toBe(QUEST_FX.completeMs);
    }
    expect(questCompletesIn(ord, ms[at]!.start, ms[at]!.end)[0]!.evolves).toBe(false);
  });

  it('a minion that dies as it completes keeps the silent rider (no beat on a body that is gone)', () => {
    const d = fight([quester('qb_frail')], [wall(50)]);
    const rawD = d.events as CombatEvent[];
    expect(rawD.some((e) => e.type === 'minionQuestComplete')).toBe(true);
    expect(stageQuestBeats(rawD)).toBe(rawD);
    expect(replayBeats(rawD).some((m) => m.kind === 'minionQuestComplete')).toBe(false);
  });

  it('normal, accelerated and skipped playback reach the same final state as the raw log', () => {
    const names = new Map<string, string>();
    const after = (es: CombatEvent[]): number => es.findIndex((e) => e.type === 'ascend') + 1;
    const end = computeFrame(r.initial, raw, after(raw), after(raw), names).player[0]!;
    const staged = computeFrame(r.initial, ordered, after(ordered), after(ordered), names).player[0]!;
    expect(staged.cardId).toBe('qb_big');
    expect({ cardId: staged.cardId, attack: staged.attack, health: staged.health, done: staged.minionQuestDone, progress: staged.minionQuestProgress })
      .toEqual({ cardId: end.cardId, attack: end.attack, health: end.health, done: end.minionQuestDone, progress: end.minionQuestProgress });
  });
});

describe('questBeats: the cues (event to beat to callback)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  const r = fight([quester('qb_dmg')], [wall()]);
  const ordered = replayOrder(r.events as CombatEvent[]);
  const moments = replayBeats(r.events as CombatEvent[]);
  const questAt = moments.findIndex((m) => m.kind === 'minionQuestComplete');
  const uid = (moments[questAt]!.primary as { target: string }).target;
  const ctx = (speed: number) => {
    const calls: string[] = [];
    const noop = (): void => undefined;
    return {
      calls,
      ctx: {
        events: ordered, combatSpeed: speed, onShake: noop, slotRectOf: () => ({ cx: 0, cy: 0, w: 100, h: 140 }), attackerUid: null, meleePair: null,
        onFloats: noop, onDeathFloats: noop, onAuraBurst: noop, onShieldBreak: noop, onReborn: noop, onBuffCasts: noop, onSelfBuffs: noop,
        onImprove: noop, onMaxGold: noop, onDamageFx: noop, onSummonFx: noop, onExecuteFx: noop,
        onAscend: (u: string[]) => { calls.push(`ascend:${u.join(',')}`); },
        onQuestComplete: (u: string, evolves: boolean) => { calls.push(`complete:${u}:${evolves}`); },
        onQuestEvolve: (u: string) => { calls.push(`evolve:${u}`); },
      } as unknown as Parameters<typeof runMomentCues>[1],
    };
  };

  it('the Quest beat plays the completion at once, and schedules nothing else', () => {
    const c = ctx(1);
    runMomentCues(moments[questAt]!, c.ctx);
    expect(c.calls).toEqual([`complete:${uid}:true`]);
    vi.advanceTimersByTime(10_000);
    expect(c.calls).toEqual([`complete:${uid}:true`]); // the evolve is the NEXT beat's, never this one's
  });

  it('the evolve beat plays the Quest evolve, and not the ascension flash', () => {
    const c = ctx(1);
    runMomentCues(moments[questAt + 1]!, c.ctx);
    expect(c.calls).toEqual([`evolve:${uid}`]);
  });

  it('skipped past, neither beat leaves anything scheduled', () => {
    const c = ctx(1);
    runMomentCues(moments[questAt]!, c.ctx)();
    runMomentCues(moments[questAt + 1]!, c.ctx)();
    vi.advanceTimersByTime(10_000);
    expect(c.calls).toEqual([`complete:${uid}:true`, `evolve:${uid}`]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
