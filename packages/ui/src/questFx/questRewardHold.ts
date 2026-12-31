import { CARD_INDEX } from '@game/content';
import type { BoardCard, RunState } from '@game/sim';
import { minionQuestDefOf, type Keyword } from '@game/core';
import { QUEST_FX, questEvolveSource } from './questFxConfig';

/**
 * THE QUEST GOES OFF FIRST, THEN ITS REWARD (owner 2026-11-30: "For quest rewards, I want the quest animation to go off
 * first fully, then a discover or whatever would happen after").
 *
 * The engine pays a Quest's reward where it always has (the Shop action that filled it, or the next Shop's Start of
 * Turn beat for one filled at End of Turn or in a fight). This module only decides what the SCREEN holds back while the
 * Quest complete plays, and for how long: every reward's first visible frame is at or after `QUEST_REWARD_AT_MS`, the
 * end of the Quest complete beat (the arrival, the hold, the burst and its settle).
 *
 *   card          the granted copies stay out of the hand (or off the board, when a full hand sent one there)
 *   tripleReward  the Triple Reward card stays out of the hand (and the Discover it opens waits with everything else)
 *   discover      the Discover window waits (`questFxBusy`, Recruit)
 *   shopBuff      every Shop offer's shown stats stay at their old values and the Shop-wide aura waits
 *   maxGold       the Gold pill's "next turn" figure stays at its old value
 *   evolve        the flip starts after the Quest complete beat (the chain in Recruit, the combat clock)
 *
 * Pure and DOM-free: derived from the run and the Quest stamp alone, so a skip (which drops the hold) and a normal
 * play reach the same screen.
 */
export const QUEST_REWARD_AT_MS = QUEST_FX.completeMs;

export interface QuestRewardHold {
  /** Hand uids held out of the hand row. */
  hand: ReadonlySet<string>;
  /** Board uids held off the board (a granted card that overflowed a full hand). */
  board: ReadonlySet<string>;
  /** Stats to take off every Shop offer's shown stats. */
  shopBuff: { attack: number; health: number } | null;
  /** Max Gold to take off the Gold pill's forecast. */
  maxGold: number;
  /** A Discover the reward opens waits (Recruit already holds it while the Quest plays). */
  discover: boolean;
}
export const NO_QUEST_REWARD_HOLD: QuestRewardHold = { hand: new Set(), board: new Set(), shopBuff: null, maxGold: 0, discover: false };

type Stamp = NonNullable<RunState['minionQuestFx']>[number];

/** The newest `n` cards of `cardId` in `row` (a grant appends), as uids. */
function newest(row: readonly BoardCard[], cardId: string, n: number, skip: ReadonlySet<string>): string[] {
  const out: string[] = [];
  for (let i = row.length - 1; i >= 0 && out.length < n; i--) {
    const c = row[i]!;
    if (c.cardId === cardId && !skip.has(c.uid)) out.push(c.uid);
  }
  return out;
}

/**
 * What to hold for the Quests in `stamp`, paid by the Shop action whose commit is `run`. A Gilded Quest minion doubles
 * the numbers exactly as the engine does (`minionQuest.ts` REWARDS); a card reward's copies are the newest of that card
 * in the hand, then on the board.
 */
export function questRewardHold(run: RunState, stamp: readonly Stamp[]): QuestRewardHold {
  const hand = new Set<string>(), board = new Set<string>();
  let atk = 0, hp = 0, maxGold = 0, discover = false;
  for (const q of stamp) {
    const card = run.board.find((c) => c.uid === q.uid);
    const reward = minionQuestDefOf(CARD_INDEX[card?.cardId ?? q.cardId], card)?.reward;
    if (!reward || reward.kind !== q.reward) continue;
    const g = card?.golden ? 2 : 1;
    if (reward.kind === 'card') {
      const def = CARD_INDEX[reward.cardId];
      const copies = (reward.count ?? 1) * (def && !def.spell && !def.ruby ? 1 : g);
      const inHand = newest(run.hand, reward.cardId, copies, hand);
      for (const u of inHand) hand.add(u);
      for (const u of newest(run.board, reward.cardId, copies - inHand.length, board)) board.add(u);
    } else if (reward.kind === 'tripleReward') {
      for (const u of newest(run.hand, 'discoverspell', (reward.count ?? 1) * g, hand)) hand.add(u);
    } else if (reward.kind === 'shopBuff') { atk += reward.attack * g; hp += reward.health * g; }
    else if (reward.kind === 'maxGold') maxGold += reward.amount * g;
    else if (reward.kind === 'discover' || reward.kind === 'discoverSpell') discover = true;
  }
  return { hand, board, shopBuff: atk || hp ? { attack: atk, health: hp } : null, maxGold, discover };
}

/** Is any of it holding something on screen? */
export const questRewardHolding = (h: QuestRewardHold): boolean => h.hand.size > 0 || h.board.size > 0 || !!h.shopBuff || h.maxGold > 0 || h.discover;

/**
 * SEVERAL QUESTS AT ONCE (owner 2026-11-30: rapid play): every Shop stamp is its own live entry with its own hold,
 * computed when it arrived, so a second Quest completing mid-beat never releases (or re-points) the first one's reward.
 * Each entry leaves when its own Quest beat (and evolve) has played. `sot`: paid on a Start of Turn beat, held by it.
 */
export interface QuestStamp {
  seq: number;
  list: readonly Stamp[];
  hold: QuestRewardHold;
  /** Uids of this stamp whose evolve has passed its edge-on swap. */
  swapped: ReadonlySet<string>;
  /**
   * The keywords each evolve of this stamp ADDED (the Ward, Taunt, ...), held off the card until its evolve LANDS
   * (owner 2026-11-30: "dont grant it the ward etc until the new minion plops down"). Read off the board the player saw
   * just before the commit (`evolveKeywordHold`). An entry leaves when its evolve lands.
   */
  evolveKw: ReadonlyMap<string, readonly Keyword[]>;
  sot: boolean;
}
export const NO_QUEST_STAMPS: readonly QuestStamp[] = [];
export const NO_EVOLVE_KW: ReadonlyMap<string, readonly Keyword[]> = new Map();

/**
 * What each evolve in `stamp` added to its card: its keywords on `after` (the commit) that it did not have on `before`
 * (the board the player was looking at). A card that was not on that board (it evolved the moment it landed) falls
 * back to what the new form prints over the old. Pure.
 */
export function evolveKeywordHold(before: readonly BoardCard[], after: readonly BoardCard[], stamp: readonly Stamp[]): ReadonlyMap<string, readonly Keyword[]> {
  let out: Map<string, readonly Keyword[]> | null = null;
  for (const q of stamp) {
    if (q.reward !== 'evolve') continue;
    const now = after.find((c) => c.uid === q.uid);
    if (!now) continue;
    const was = before.find((c) => c.uid === q.uid);
    const from = CARD_INDEX[questEvolveSource(q.cardId, q.from) ?? ''];
    const had: readonly Keyword[] = was && was.cardId !== now.cardId ? was.keywords : (from?.keywords ?? []);
    const added = now.keywords.filter((k) => !had.includes(k));
    if (added.length > 0) (out ??= new Map()).set(q.uid, added);
  }
  return out ?? NO_EVOLVE_KW;
}

/** Every keyword still held off an evolving card across the live stamps (uid -> the keywords not to draw yet). */
export function heldEvolveKeywords(stamps: readonly QuestStamp[]): ReadonlyMap<string, readonly Keyword[]> {
  let out: Map<string, readonly Keyword[]> | null = null;
  for (const st of stamps) {
    for (const [uid, kw] of st.evolveKw) {
      const prev = out?.get(uid);
      (out ??= new Map()).set(uid, prev ? [...prev, ...kw] : kw);
    }
  }
  return out ?? NO_EVOLVE_KW;
}

/** One hold for every live stamp (the union of what each holds back). */
export function mergeQuestRewardHolds(holds: readonly QuestRewardHold[]): QuestRewardHold {
  const live = holds.filter(questRewardHolding);
  if (live.length === 0) return NO_QUEST_REWARD_HOLD;
  if (live.length === 1) return live[0]!;
  let atk = 0, hp = 0;
  for (const h of live) if (h.shopBuff) { atk += h.shopBuff.attack; hp += h.shopBuff.health; }
  return {
    hand: new Set(live.flatMap((h) => [...h.hand])),
    board: new Set(live.flatMap((h) => [...h.board])),
    shopBuff: atk || hp ? { attack: atk, health: hp } : null,
    maxGold: live.reduce((n, h) => n + h.maxGold, 0),
    discover: live.some((h) => h.discover),
  };
}
