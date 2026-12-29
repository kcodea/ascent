import { describe, expect, it } from 'vitest';
import { createRun, reduce, type RunState } from '@game/sim';
import { castByChoice } from './choiceCast';

/** R-FX-CHOICE-CAST-01: the moment a Choose One spell is really cast, and which card that was. */
const holding = (cardId: string): RunState => ({
  ...createRun(7), phase: 'recruit', embers: 9,
  hand: [{ uid: 'c1', cardId, attack: 0, health: 0, keywords: [], golden: false }],
  board: [{ uid: 'm1', cardId: 'cluck', attack: 1, health: 1, keywords: [], golden: false }],
} as unknown as RunState);

describe('a Choose One spell is cast by the pick that finishes it', () => {
  it('Apples: dropping it opens the choice, picking an option casts it', () => {
    const held = holding('apples'), open = reduce(held, { type: 'play', uid: 'c1' });
    expect(open.chooseOne).toBeTruthy();
    expect(castByChoice(held, open)).toBeNull();
    for (const index of [0, 1]) expect(castByChoice(open, reduce(open, { type: 'chooseOne', index }))?.cardId).toBe('apples');
  });
  it('Crest of the Climb: the option only opens the aim, and the minion casts it', () => {
    const open = reduce(holding('crestclimb'), { type: 'play', uid: 'c1' }), aim = reduce(open, { type: 'chooseOne', index: 0 });
    expect(aim.pendingTarget).toBeTruthy();
    expect(castByChoice(open, aim)).toBeNull();
    const done = reduce(aim, { type: 'battlecryTarget', targetUid: 'm1' });
    expect(castByChoice(aim, done)).toMatchObject({ cardId: 'crestclimb', card: { uid: 'c1' } });
  });
  it('a pick that is refused casts nothing', () => {
    const open = reduce(holding('apples'), { type: 'play', uid: 'c1' });
    expect(castByChoice(open, open)).toBeNull();
  });
});
