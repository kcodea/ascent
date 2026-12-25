/**
 * A QUEST TALLY MOVES ON ITS END OF TURN BEAT (owner 2026-12-03: "I'm pretty sure some of our cascades evolve minions
 * also aren't tracking data in real time and we definitely need them to. That is our standard is real time updating.",
 * R-MINIONQUEST-TALLY-02).
 *
 * Before: the End of Turn presentation drew the board as it was before End of Turn and layered each beat's consequences
 * on top, but a Quest count logged no consequence, so the tally sat on its old number through every beat and jumped at
 * the commit (or, for a Quest End of Turn filled, only read full once every other beat had played).
 *
 * Walked through the real End of Turn batch (`prepareActionWithPresentation` on `faceOmen`) and the real compiled
 * timeline, reading the shown tally the way Recruit does (`questTallyDeltasOf` -> `withQuestTally` -> `instView`).
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, prepareActionWithPresentation, type Action, type BoardCard, type RunState } from '@game/sim';
import { compileTimeline } from './compileTimeline';
import { normalizePresentationBatch } from './adapters/presentationBatchAdapter';
import { projectionAt } from './projection';
import { castTallyDeltasOf, questTallyDeltasOf, withCastTally, withQuestTally } from './questTally';
import { instView } from '../instView';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
/** A Quest minion already standing on the board, counting, at `progress`. */
const armed = (uid: string, cardId: string, progress: number): BoardCard =>
  body(uid, cardId, { minionQuestOwner: uid, minionQuestProgress: progress });
const shop = (board: BoardCard[], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, 'warden', 'ascent', undefined, 'set5'), phase: 'recruit', embers: 10, hand: [], board, discover: undefined, discoverQueue: undefined, ...over } as RunState);

/** The tally the Shop board shows for `uid` at each of the timeline's Quest deliveries, in order, plus before the first. */
function tallyWalk(before: RunState, uid: string) {
  const prepared = prepareActionWithPresentation(before, { type: 'faceOmen' } as Action);
  const timeline = compileTimeline(normalizePresentationBatch(prepared.batch!));
  const ticks = timeline.consequenceDeliveries.filter((d) => {
    const c = d.consequence.payload as { type: string; counter?: string };
    return c.type === 'counterChanged' && c.counter === `minionQuest:${uid}`;
  });
  const card = before.board.find((c) => c.uid === uid)!;
  const shown = (ms: number): number | undefined =>
    instView(withQuestTally(card, questTallyDeltasOf(projectionAt(timeline, ms).counters)), before.tier, undefined, 0, 0, 0, 0, 0, 0, 0, before.wave, 0, undefined, undefined, { onBoard: true }).stepProgress?.current;
  return {
    prepared,
    beats: ticks.map((d) => d.beatId),
    times: ticks.map((d) => d.atMs),
    before: ticks.length ? shown(ticks[0]!.atMs - 1) : undefined,
    after: ticks.map((d) => shown(d.atMs)),
  };
}

describe('a Quest tally moves on the End of Turn beat that counted it (R-MINIONQUEST-TALLY-02)', () => {
  it('Young Thane ("buff this minion 15 times"): each End of Turn buff ticks it on its own beat', () => {
    // Kringle: "End of Turn: give your left and right-most Dwarves +1/+2. Repeat for every card you played this turn."
    // Two cards played: three ticks, each its own beat, each landing on Young Thane (the left-most Dwarf).
    const before = shop([armed('yt', 'dw_youngthane', 4), body('kr', 'dw_foreman')], { playedThisTurn: ['a', 'b'] } as Partial<RunState>);
    const walk = tallyWalk(before, 'yt');
    expect(walk.after, 'one tally step per buff, read off the beat').toEqual([5, 6, 7]);
    expect(walk.before, 'nothing moves before the first buff lands').toBe(4);
    expect(new Set(walk.beats).size, 'each count rides its own beat').toBe(3);
    expect([...walk.times].sort((a, b) => a - b)).toEqual(walk.times);
    expect(walk.prepared.after.board.find((c) => c.uid === 'yt')?.minionQuestProgress, 'the engine agrees with the screen').toBe(7);
  });

  it('Earphones ("trigger 4 Shouts"): an End of Turn Shout fills it, and the tally reads full on that beat', () => {
    // Shrieker re-fires Broodfire's Shout at End of Turn: Earphones's fourth Shout.
    const before = shop([armed('tc', 'd2_towncrier', 3), body('bf', 'd2_broodfire'), body('sh', 'd2_shrieker')]);
    const walk = tallyWalk(before, 'tc');
    expect(walk.before).toBe(3);
    expect(walk.after.at(-1), 'the completed count shows the moment the Shout fires, not after every other beat').toBe(4);
    // The engine evolves it before the fight is prepared (R-MINIONQUEST-03).
    expect(walk.prepared.after.board.find((c) => c.uid === 'tc')?.cardId).toBe('d2_herald');
  });
});

describe('a cast meter moves on the End of Turn beat of the spell it counted (R-CAST-TALLY-EOT-01)', () => {
  it('Cavern Fiend: a Gilded Gemling casts Veinstorm twice, and the nodes go 1, 2, 3', () => {
    const before = shop([body('g', 'k_gemgorge', { rubyCastTick: 1 }), body('l', 's6_k_gemline', { golden: true })]);
    const prepared = prepareActionWithPresentation(before, { type: 'faceOmen' } as Action);
    const timeline = compileTimeline(normalizePresentationBatch(prepared.batch!));
    const ticks = timeline.consequenceDeliveries.filter((d) => (d.consequence.payload as { counter?: string }).counter === 'castTally:g');
    const shown = (ms: number) =>
      instView(withCastTally(before.board[0]!, castTallyDeltasOf(projectionAt(timeline, ms).counters)), before.tier, undefined, 0, 0, 0, 0, 0, 0, 0, before.wave, 0, undefined, undefined, { onBoard: true }).stepProgress?.current;
    expect(ticks).toHaveLength(2);
    expect(shown(ticks[0]!.atMs - 1)).toBe(1);
    expect(shown(ticks.at(-1)!.atMs)).toBe(3);
    expect(prepared.after.board.find((c) => c.uid === 'g')?.rubyCastTick, 'the engine agrees with the screen').toBe(3);
    expect(ticks.map((d) => shown(d.atMs)), 'one node per cast, each on its own beat').toEqual([2, 3]);
  });
});
