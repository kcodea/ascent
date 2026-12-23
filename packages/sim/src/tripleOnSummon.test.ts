/** R-TRIPLE-SUMMON-01 (owner 2026-12-21): a body summoned in the Shop phase counts for a triple at once, whatever summoned it. */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';

const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, tribe2: c.tribe2, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[]): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', undefined, 'set6'), phase: 'recruit', tier: 6, embers: 50, board, hand, shop: [] }) as RunState;
const skeletons = (s: RunState, golden: boolean): number => [...s.board, ...s.hand].filter((c) => c.cardId === 'u3_skeleton' && c.golden === golden).length;
const chelsea = (progress: number): BoardCard => card('s6_u_chelseagrin', 'q', { minionQuestOwner: 'q', minionQuestProgress: progress });

describe('a summon in the Shop phase completes a triple', () => {
  it("Chelsea Grin's three Skeletons combine into a Gilded one", () => {
    const s = reduce(run([chelsea(4)], [card('knit', 'k')]), { type: 'play', uid: 'k', toIndex: 1 });
    expect(skeletons(s, false)).toBe(0);
    expect(skeletons(s, true)).toBe(1);
  });
  it('with room for only one, it joins two already there', () => {
    const full = [chelsea(4), card('u3_skeleton', 'a'), card('u3_skeleton', 'b'), card('pup', 'c'), card('s6_grim', 'd')];
    const s = reduce(run(full, [card('knit', 'k')]), { type: 'play', uid: 'k', toIndex: 5 });
    expect(skeletons(s, true)).toBe(1);
    expect(skeletons(s, false)).toBe(0);
  });
  it('an Echo in the Shop: Mort destroyed beside one Skeleton', () => {
    let s = reduce(run([card('s6_u_mort', 'm'), card('u3_skeleton', 'a')], [card('graverobbery', 'g')]), { type: 'play', uid: 'g', targetUid: 'm' });
    s = reduce(s, { type: 'resolveShopDeath' });
    expect(skeletons(s, true)).toBe(1);
    expect(skeletons(s, false)).toBe(0);
  });
  it('two copies stay two copies', () => {
    const s = reduce(run([card('u3_skeleton', 'a'), card('u3_skeleton', 'b')], [card('knit', 'k')]), { type: 'play', uid: 'k', toIndex: 2 });
    expect(skeletons(s, false)).toBe(2);
  });
});
