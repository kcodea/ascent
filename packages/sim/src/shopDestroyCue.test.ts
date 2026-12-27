/**
 * THE SHOP DESTROY CUE (owner 2026-12-04, R-SHOP-DESTROY-FX-01): "make a destroy animation for things that destroy a
 * friendly minion in shop phase ... right now they kinda just go away."
 *
 * The UI plays its destroy ghost off the per-action `shopDeathFx` `death` cue. This pins the sim half: every way a
 * friendly board minion is DESTROYED in the Shop stamps exactly one `death` cue for that uid, and the ways a minion
 * leaves WITHOUT dying (sold, tripled, returned to hand) stamp none. The UI half (which cue makes which ghost) is
 * `packages/ui/src/fx/shopDestroyFx.test.ts`.
 */
import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';

const body = (cardId: string, uid: string): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false };
};
const run = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(1), embers: 30, tier: 6, phase: 'recruit', shop: [], ...over } as RunState);
const deathsFor = (s: RunState): string[] => (s.shopDeathFx ?? []).filter((f) => f.kind === 'death').map((f) => f.uid);

describe('a Shop destroy stamps one death cue for the destroyed body', () => {
  it('Graverobber (a targeted destroy, resolved on the next action)', () => {
    let s = run({ board: [body('sandbag', 'victim'), body('alley', 'other')], hand: [body('graverobber', 'gr')] });
    s = reduce(s, { type: 'play', uid: 'gr' });
    s = reduce(s, { type: 'battlecryTarget', targetUid: 'victim' });
    expect(deathsFor(s), 'no death while the body still stands').toEqual([]);
    s = reduce(s, { type: 'resolveShopDeath' });
    expect(s.board.some((c) => c.uid === 'victim')).toBe(false);
    expect(deathsFor(s)).toEqual(['victim']);
  });

  it("a body killed by a Shop spray (Fel Spikes' Echo after a Graverobber) gets its own cue", () => {
    // Fel Spikes' Echo hits every non-Demon for 4 in the Shop; the Alley Cat dies to it in a bare splice, which used
    // to stamp nothing at all (the cue now rides `fireOnFriendDeath`, the one funnel every Shop death passes).
    let s = run({ board: [body('dm_felspikes', 'spikes'), body('alley', 'cat')], hand: [body('graverobber', 'gr')] });
    s = reduce(s, { type: 'play', uid: 'gr' });
    s = reduce(s, { type: 'battlecryTarget', targetUid: 'spikes' });
    s = reduce(s, { type: 'resolveShopDeath' });
    expect(s.board.some((c) => c.uid === 'cat'), 'the spray did not kill the cat').toBe(false);
    expect(deathsFor(s).sort(), 'the Graverobber is a non-Demon too: it dies to the spray as well').toEqual(['cat', 'gr', 'spikes']);
  });

  it('Devour Soul (a spell that destroys a friendly minion)', () => {
    let s = run({ board: [body('sandbag', 'meal'), body('alley', 'friend')], hand: [body('devour', 'sp')] });
    s = reduce(s, { type: 'play', uid: 'sp', targetUid: 'meal' });
    s = reduce(s, { type: 'resolveShopDeath' });
    expect(s.board.some((c) => c.uid === 'meal')).toBe(false);
    expect(deathsFor(s)).toEqual(['meal']);
  });
});

describe('a minion that leaves WITHOUT dying stamps no death cue', () => {
  it('sold', () => {
    let s = run({ board: [body('sandbag', 'a'), body('alley', 'b')] });
    s = reduce(s, { type: 'sell', uid: 'a' });
    expect(s.board.some((c) => c.uid === 'a')).toBe(false);
    expect(deathsFor(s)).toEqual([]);
  });

  it('tripled', () => {
    let s = run({ board: [body('sandbag', 'c1'), body('sandbag', 'c2')], hand: [body('sandbag', 'c3')] });
    s = reduce(s, { type: 'play', uid: 'c3' });
    expect(s.board.some((c) => c.uid === 'c1') || s.board.some((c) => c.uid === 'c2'), 'the triple did not combine').toBe(false);
    expect(deathsFor(s)).toEqual([]);
  });

  it('returned to hand (Second Draft)', () => {
    let s = run({ board: [body('sandbag', 'back'), body('alley', 'b')], hand: [body('seconddraft', 'sd')] });
    s = reduce(s, { type: 'play', uid: 'sd', targetUid: 'back' });
    expect(s.hand.some((c) => c.uid === 'back'), 'the minion did not return').toBe(true);
    expect(deathsFor(s)).toEqual([]);
  });
});
