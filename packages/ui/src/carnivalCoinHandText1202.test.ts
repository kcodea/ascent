// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { ANCIENT_IDS, createRun, enableAncients, reduce, type AncientId, type BoardCard, type RunState } from '@game/sim';
import { handCardView, handLiveOf } from './Recruit';

/**
 * JUGGLER x ANCIENTS: a Carnival Coin in HAND prints its live buff (owner report 2026-12-02, R-ANCJUGGLER-COIN-HAND-TEXT-01:
 * "this effect works but the spell doesnt show the increase in stats"). War banks +1/+1 per Coin cast and Time banks
 * +1/+1 per Coin held at End of Turn; the cast already paid it, but the hand row's live inputs never carried
 * `carnivalCoinLive`, so the held Coin read its printed "+1/+1". Fortune's 2 Gold rides the same channel.
 */
const COIN = 'carnivalcoin';
const card = (uid: string, cardId: string, golden = false): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden };
};
const picked = (id: AncientId, over: Partial<RunState> = {}): RunState => {
  let s = enableAncients({ ...createRun(7, 'juggler'), phase: 'recruit', embers: 60, heroReady: true, hand: [], board: [card('a', 'sandbag')], shop: [], spell: null, tier: 2, ...over } as RunState);
  s = { ...s, ancients: { ...s.ancients!, points: s.ancients!.cost, offer: [id, ...ANCIENT_IDS.filter((a) => a !== id).slice(0, 2)] } };
  s = reduce(s, { type: 'pickAncient', id });
  expect(s.ancients!.picked).toBe(id);
  return s;
};
const handText = (s: RunState, uid: string): string => handCardView(s, s.hand.find((c) => c.uid === uid)!, handLiveOf(s, {}, {} as never)).text;

describe('Carnival Coin in hand prints its live value', () => {
  it('War: each Coin cast grows the NEXT Coin in hand', () => {
    let s = picked('war', { hand: [card('c1', COIN), card('c2', COIN), card('c3', COIN)] });
    expect(handText(s, 'c3')).toBe(CARD_INDEX[COIN]!.text);
    s = reduce(s, { type: 'play', uid: 'c1' });
    expect(handText(s, 'c3')).toBe('Gain **1 Gold**. Give your minions **{{+2/+2}}**.');
    s = reduce(s, { type: 'play', uid: 'c2' });
    expect(handText(s, 'c3')).toBe('Gain **1 Gold**. Give your minions **{{+3/+3}}**.');
    // …and the cast pays exactly what the text promised.
    const before = s.board[0]!.attack;
    s = reduce(s, { type: 'play', uid: 'c3' });
    expect(s.board[0]!.attack).toBe(before + 3);
  });

  it('Time: the banked improvement shows on a held Coin', () => {
    const s = picked('time', { hand: [card('c', COIN)] });
    const t = { ...s, ancients: { ...s.ancients!, jugglerCoinBonus: { attack: 4, health: 4 } } };
    expect(handText(t, 'c')).toBe('Gain **1 Gold**. Give your minions **{{+5/+5}}**.');
  });

  it('Fortune: a held Coin prints its 2 Gold', () => {
    const s = picked('fortune', { hand: [card('c', COIN)] });
    expect(handText(s, 'c')).toBe('Gain {{2 Gold}}. Give your minions **+1/+1**.');
  });
});
