/**
 * R-LOAN-DEATH-01 (owner report 2026-12-02: "i played funeral on loan and it didnt buff huntsman"): the Funeral on Loan
 * body's death is a friendly Shop death, so every death watcher hears it, Huntsman first among them.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, type BoardCard, type RunState } from './index';

const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const run = (over: Partial<RunState>): RunState =>
  ({ ...createRun(1, 'warden', 'ascent', undefined, 'set2'), phase: 'recruit', embers: 20, tier: 6, hand: [], shop: [], ...over } as RunState);

/** Any Echo minion of the live pool works as the borrowed body. */
const echoId = (): string => Object.values(CARD_INDEX).find((c) => !c.spell && !c.token && c.tier <= 2 && c.effects.some((e) => e.on === 'onDeath' && e.do.startsWith('deathrattle')))!.id;

describe('Funeral on Loan: the borrowed body\'s death is a friendly death (R-LOAN-DEATH-01)', () => {
  it('Huntsman gains +12/+12 in the Shop (its +6/+6, doubled) when the borrowed minion dies', () => {
    const hunt = CARD_INDEX['n2_huntsman']!;
    let s = run({ board: [body('h', 'n2_huntsman')], hand: [body('b', echoId(), { borrowed: true } as Partial<BoardCard>)] });
    s = reduce(s, { type: 'play', uid: 'b', toIndex: 1 } as never);
    s = reduce(s, { type: 'resolveShopDeath' });
    expect(s.board.some((c) => c.uid === 'b'), 'the borrowed body is gone').toBe(false);
    const h = s.board.find((c) => c.uid === 'h')!;
    expect([h.attack, h.health]).toEqual([hunt.attack + 12, hunt.health + 12]);
  });
});
