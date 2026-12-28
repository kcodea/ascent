/**
 * THE QUEST GOES OFF FIRST, THEN ITS REWARD (owner 2026-11-30): "For quest rewards, I want the quest animation to go off
 * first fully, then a discover or whatever would happen after". For every reward kind, in the Shop, at the start of the
 * next Shop and in a fight, the reward's first visible frame is at or after the end of the Quest complete beat; and the
 * hold is presentation only, so a skip and an accelerated play reach the same final state.
 */
import { describe, expect, it } from 'vitest';
import { Texture } from 'pixi.js';
import { CARD_INDEX } from '@game/content';
import { createRun, settleMinionQuests, syncMinionQuests, type BoardCard, type RunState, type SotBeatFx } from '@game/sim';
import { QUEST_FX } from './questFxConfig';
import { QuestScene } from './questFxScene';
import type { QuestFxTextures } from './questFxTextures';
import { NO_QUEST_REWARD_HOLD, QUEST_REWARD_AT_MS, mergeQuestRewardHolds, questRewardHold, questRewardHolding } from './questRewardHold';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { SOT_PULSE_LEAD_MS, planSotBeats } from '../sotBeats';
import { questHoldMs } from '../choreo/clock';

const E = Texture.EMPTY;
const fakeTex = (): QuestFxTextures => ({
  glow: E, star: E, shade: E, rim: E, emblem: E, emblemWhite: E, drop: E, sheen: [E, E, E, E, E, E], shard: [E, E, E, E], shock: [E, E], smoke: [E, E, E],
  spark: E, flare: E, lens: E, edge: E, markW: 224, markH: 400, glyphH: 332,
});

/** A Quest minion of `cardId` on a fresh Shop's board, filled, then PAID the way a Shop action pays it. */
function paidInShop(cardId: string, golden = false, handFull = false): { before: RunState; after: RunState } {
  const def = CARD_INDEX[cardId]!;
  const quester: BoardCard = { uid: 'q1', cardId, tribe: def.tribe, attack: def.attack, health: def.health, keywords: [...def.keywords], golden };
  const filler = (i: number): BoardCard => ({ uid: `h${i}`, cardId: 'sandbag', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false });
  const s = { ...createRun(7, 'warden'), phase: 'recruit', board: [quester], hand: handFull ? Array.from({ length: 10 }, (_, i) => filler(i)) : [] } as RunState;
  syncMinionQuests(s);
  s.board[0]!.minionQuestProgress = def.quest!.goal.count;
  const before = structuredClone(s);
  settleMinionQuests(s, { shop: true, tripleReward: (st) => { st.hand.push({ uid: `b${st.uidSeq++}`, cardId: 'discoverspell', tribe: 'neutral', attack: 0, health: 1, keywords: [], golden: false }); } });
  return { before, after: s };
}
/** A Discover of ONE tribe pays nothing at a location without that tribe (seed 7's has no Dwarves), so the Discover is Time Capsule's: any minion. */
const rewardCard = (kind: string): string => (kind === 'discover' ? 'n2_timecapsule' : Object.values(CARD_INDEX).find((c) => c.quest?.reward.kind === kind)!.id);

describe('the reward waits for the Quest (owner 2026-11-30)', () => {
  it('the reward moment is the END of the Quest complete beat, and nothing of the Quest complete is drawn after it', () => {
    expect(QUEST_REWARD_AT_MS).toBe(QUEST_FX.completeMs);
    expect(QUEST_FX.completeSceneMs).toBeLessThanOrEqual(QUEST_FX.completeMs);
    for (const speed of [1, 2, 4]) { // accelerated playback: the picture ends with its (shortened) beat
      const s = new QuestScene(fakeTex(), 'complete', 3);
      s.place({ cx: 0, cy: 0, w: 128, h: 128 });
      let t = 0, alive = true;
      while (alive && t < 5000) { alive = s.update((1000 / 60) * speed); t += 1000 / 60; }
      expect(t).toBeLessThanOrEqual(QUEST_FX.completeMs / speed + 1000 / 60);
    }
  });

  it('SHOP, card: the granted copy is out of the hand until the beat ends (and off the board when the hand was full)', () => {
    const id = rewardCard('card');
    const { after } = paidInShop(id);
    const got = (CARD_INDEX[id]!.quest!.reward as { cardId: string }).cardId;
    const hold = questRewardHold(after, after.minionQuestFx!);
    expect(hold.hand.size).toBe(1);
    expect(after.hand.find((c) => hold.hand.has(c.uid))?.cardId).toBe(got);
    const full = paidInShop(id, false, true).after;
    const fullHold = questRewardHold(full, full.minionQuestFx!);
    expect(fullHold.hand.size + fullHold.board.size).toBe(full.hand.concat(full.board).filter((c) => c.cardId === got).length);
  });

  it('SHOP, Triple Reward: the Triple Reward card is out of the hand until the beat ends (Gilded: both)', () => {
    const id = rewardCard('tripleReward');
    for (const golden of [false, true]) {
      const { after } = paidInShop(id, golden);
      const hold = questRewardHold(after, after.minionQuestFx!);
      expect(hold.hand.size).toBe(golden ? 2 : 1);
      for (const uid of hold.hand) expect(after.hand.find((c) => c.uid === uid)?.cardId).toBe('discoverspell');
    }
  });

  it('SHOP, Shop buff and max Gold: the offers and the Gold pill keep their old numbers until the beat ends', () => {
    const buff = paidInShop(rewardCard('shopBuff')).after;
    const r = CARD_INDEX[rewardCard('shopBuff')]!.quest!.reward as { attack: number; health: number };
    expect(questRewardHold(buff, buff.minionQuestFx!).shopBuff).toEqual({ attack: r.attack, health: r.health });
    const gold = paidInShop(rewardCard('maxGold'), true).after;
    expect(questRewardHold(gold, gold.minionQuestFx!).maxGold).toBe((CARD_INDEX[rewardCard('maxGold')]!.quest!.reward as { amount: number }).amount * 2);
  });

  it('SHOP, Discover: the Discover is held (it opens when the beat ends)', () => {
    const { after } = paidInShop(rewardCard('discover'));
    expect(after.discover ?? after.discoverQueue?.[0]).toBeTruthy();
    expect(questRewardHold(after, after.minionQuestFx!).discover).toBe(true);
  });

  it('presentation only: deriving the hold never changes the run, and with the beat over nothing is held (skip = same final state)', () => {
    for (const kind of ['card', 'tripleReward', 'shopBuff', 'maxGold', 'discover']) {
      const { after } = paidInShop(rewardCard(kind));
      const snap = structuredClone(after);
      expect(questRewardHolding(questRewardHold(after, after.minionQuestFx!))).toBe(true);
      expect(after).toEqual(snap);
    }
    expect(questRewardHolding(NO_QUEST_REWARD_HOLD)).toBe(false);
  });

  it('START OF THE NEXT SHOP: a Quest paid on a beat lands its reward after the Quest complete, never during it', () => {
    const beat = (uid: string, extra: Partial<SotBeatFx>): SotBeatFx => ({ source: { kind: 'minion', uid, cardId: 'x', label: 'x' }, gains: [], ...extra } as SotBeatFx);
    const lead = (b: SotBeatFx): number | undefined => (b.source.kind === 'minion' && b.source.uid === 'q' ? QUEST_REWARD_AT_MS : undefined);
    const plan = planSotBeats([beat('q', { handGrants: ['g1'] }), beat('o', { handGrants: ['g2'] })], lead);
    const pulse = plan.cues.find((c) => c.kind === 'pulse' && c.beat === 0)!.at;
    expect(plan.cues.find((c) => c.kind === 'arrive' && c.uid === 'g1')!.at - pulse).toBeGreaterThanOrEqual(QUEST_REWARD_AT_MS);
    // the next beat waits too
    expect(plan.cues.find((c) => c.kind === 'pulse' && c.beat === 1)!.at - pulse).toBeGreaterThan(QUEST_REWARD_AT_MS);
    // a quiet Quest beat (a Discover, max Gold, a Shop buff): the offers open after the batch, so after the Quest
    const quiet = planSotBeats([beat('q', { discovers: 1 })], lead);
    expect(quiet.durationMs - quiet.cues[0]!.at).toBeGreaterThanOrEqual(QUEST_REWARD_AT_MS);
    // a beat with no Quest is untouched
    const plain = planSotBeats([beat('o', { handGrants: ['g2'] })], lead);
    expect(plain.cues.find((c) => c.kind === 'arrive')!.at - plain.cues[0]!.at).toBe(SOT_PULSE_LEAD_MS);
  });

  it('IN A FIGHT (either side, any speed): the beat after the Quest complete (the evolve) waits for the whole Quest beat', () => {
    const shown = { kind: 'minionQuestComplete' } as Parameters<typeof questHoldMs>[1];
    const next = { kind: 'ascend', primary: { type: 'ascend' } } as unknown as Parameters<typeof questHoldMs>[0];
    for (const spd of [1, 2, 4]) expect(questHoldMs(next, shown, spd)).toBe(QUEST_FX.completeMs / spd);
  });

  it('SEVERAL AT ONCE (round 8): each stamp keeps its own hold, the union is held, and a stamp leaves only with its own beat', () => {
    const card = paidInShop(rewardCard('card')).after, buff = paidInShop(rewardCard('shopBuff')).after;
    const a = questRewardHold(card, card.minionQuestFx!), b = questRewardHold(buff, buff.minionQuestFx!);
    const both = mergeQuestRewardHolds([a, b]);
    expect([...both.hand]).toEqual([...a.hand]);
    expect(both.shopBuff).toEqual(b.shopBuff);
    expect(mergeQuestRewardHolds([b])).toBe(b); // the first stamp's beat ended: only the second still holds
    expect(mergeQuestRewardHolds([])).toBe(NO_QUEST_REWARD_HOLD);
    // Source pins (no jsdom Recruit): a new stamp never clears the timers of one still playing, and each stamp leaves on its own.
    const R = readFileSync(fileURLToPath(new URL('../Recruit.tsx', import.meta.url)), 'utf8');
    expect(R).toContain('setQuestLive((prev) => [...prev, { seq: questFxSeq, list, hold, swapped: EMPTY_UIDS, evolveKw, sot }]);');
    expect(R).toContain('if (left <= 0) setQuestLive((prev) => (prev.some((st) => st.seq === seq) ? prev.filter((st) => st.seq !== seq) : prev));');
    expect(R).not.toContain('questSotPendingRef.current.clear();');
    expect(R).toContain("keepUnderRapidInput: true");
  });
});

