/**
 * THE STORYTELLER AND FABLE (owner design 2026-12-26). "Start the game with Fable. Turn 1: choose 1 of 3 adventures."
 *
 * An adventure is ONE Quest on Fable through the ordinary Evolve keyword (`minionQuest.ts`; owner 2026-12-27: "no more steps, just 1 quest like how
 * other quest/evolve minions work"): he counts only while on the board, and the moment it is full, in any phase, he becomes its legend and keeps
 * everything he has. One exception is his alone: his fight goals keep counting for the whole fight after he dies (`countsWhenDead`).
 *
 * The offer is three different adventures with three different goals, rolled at random, all shown before the pick. Data: `content/story.ts`.
 */
import { makeRng, type MinionQuestDef } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, STORY_ADVENTURES, STORY_ADVENTURE_INDEX, STORY_GOALS, equipmentOf } from '@game/content';
import { grantMinionToHandOrBoard } from './recruit';
import { equipmentState, grantRuneEquipment } from './equipment';
import { poolOf } from './cardPool';
import { heroOfferOf, queueHeroOffer } from './heroOffers';
import { evolveBoardCard } from './minionQuest';
import { ancientFirstEchoExtra } from './ancients';
import type { BoardCard, RunState } from './state';

export interface StoryOffer { adventure: string; /** `[goal id, count]` */ goal: [string, number] }
export interface StoryState {
  offers: StoryOffer[];
  /** The adventure taken (index into `offers`). */
  picked?: number;
}

/** Mint the turn 1 offer. */
export function openStoryOffer(state: RunState): void {
  const rng = makeRng(state.rngCursor);
  const take = <T,>(from: T[]): T => from.splice(rng.int(from.length), 1)[0]!;
  const adventures = STORY_ADVENTURES.map((a) => a.id);
  const offers: StoryOffer[] = [], goals = [...STORY_GOALS];
  for (let k = 0; k < 3; k++) {
    const g = take(goals);
    offers.push({ adventure: take(adventures), goal: [g.id, g.count] });
  }
  state.rngCursor = rng.state();
  state.story = { offers };
  queueHeroOffer(state, 'story', offers.map((o) => o.adventure));
}

/** The Quest of an adventure. The offer card and Fable's own card both read it. */
export function storyQuest(offer: StoryOffer): MinionQuestDef {
  const [id, count]: StoryOffer['goal'] = offer.goal ?? ['play', 20]; // a run saved before 2026-12-27 has no `goal`
  return {
    goal: (STORY_GOALS.find((g) => g.id === id) ?? STORY_GOALS[0]!).goal(count),
    reward: { kind: 'evolve', into: STORY_ADVENTURE_INDEX[offer.adventure]!.legend },
    countsWhenDead: true,
  };
}

/** The adventure is picked: every Fable you have starts its Quest. */
export function pickStory(state: RunState, adventure: string): boolean {
  const at = state.story?.offers.findIndex((o) => o.adventure === adventure) ?? -1;
  if (at < 0) return false;
  state.story!.picked = at;
  for (const c of [...state.hand, ...state.board]) if (c.cardId === 'pip') c.minionQuestRolled = storyQuest(state.story!.offers[at]!);
  return true;
}

/**
 * DEV builds only (owner 2026-12-27: "a button for the storyteller to complete the quest too so i can just test the evolved forms quickly").
 * Fills the Quest Fable is on. `adventure` names the legend to become; with none picked yet it takes the first offer.
 * One already evolved goes back to Fable first, so every legend can be tried on one board. It only fills the count: the ordinary pass pays it.
 */
export function devFableQuest(state: RunState, adventure?: string): boolean {
  const story = state.story, legends = new Set(STORY_ADVENTURES.map((a) => a.legend));
  const card = state.board.find((c) => c.cardId === 'pip') ?? (adventure ? state.board.find((c) => legends.has(c.cardId)) : undefined);
  const waiting = state.questOffer?.[0] ? heroOfferOf(state.questOffer[0])?.kind === 'story' : false;
  if (!story || !card || (adventure && !STORY_ADVENTURE_INDEX[adventure]) || (state.questOffer && !waiting) || state.discover) return false;
  if (card.cardId !== 'pip') evolveBoardCard(card, 'pip');
  if (adventure && !story.offers.some((o) => o.adventure === adventure)) story.offers[story.picked ?? 0]!.adventure = adventure;
  if (waiting) state.questOffer = undefined;
  if (story.picked === undefined || adventure) pickStory(state, adventure ?? story.offers[0]!.adventure);
  if (!card.minionQuestRolled) card.minionQuestRolled = storyQuest(story.offers[story.picked!]!);
  card.minionQuestOwner = card.uid;
  card.minionQuestDone = undefined;
  card.minionQuestProgress = card.minionQuestRolled.goal.count;
  return true;
}

const has = (state: RunState, effect: string): BoardCard[] => state.board.filter((c) => CARD_INDEX[c.cardId]?.effects.some((e) => e.do === effect));

/** A minion was played from hand. KING: "Get a plain copy of the first minion you play each turn." The first one THIS King sees (owner 2026-12-28:
 *  "if you evolve it mid turn, it'll trigger on the next minion played"), so each King keeps its own count. */
export function storyOnPlay(state: RunState, played: BoardCard): void {
  const def = CARD_INDEX[played.cardId];
  const kings = has(state, 'firstPlayCopy').filter((c) => c !== played && c.kingWave !== state.wave);
  if (def) for (const k of kings) k.kingWave = state.wave;
  if (def) for (const k of kings) for (let i = 0; i < (k.golden ? 2 : 1); i++) grantMinionToHandOrBoard(state, def, false);
}

/** ANCIENT OF DEATH: the extra triggers for the first Echo of the TURN, spent here when that Echo is a Shop one. */
export function firstEchoThisTurn(state: RunState): number {
  const extra = ancientFirstEchoExtra(state);
  if (extra > 0) state.storyEchoWave = state.wave;
  return extra;
}

/** INVENTOR: offer 3 Equipment out of the ones this set's Equip minions carry, at or below your Shop Tier. */
export function openEquipmentOffer(state: RunState): void {
  const pool = [...new Set(poolOf(state).buyable.filter((c) => c.tier <= state.tier).flatMap((c) => equipmentOf(c)?.id ?? []))];
  const rng = makeRng(state.rngCursor);
  const ids: string[] = [];
  while (ids.length < 3 && pool.length > 0) ids.push(pool.splice(rng.int(pool.length), 1)[0]!);
  state.rngCursor = rng.state();
  queueHeroOffer(state, 'equip', ids);
}
/** The Equipment picked: yours this turn, free, with 2 uses (one more if you already hold it). */
export function pickEquipment(state: RunState, id: string): boolean {
  if (!EQUIPMENT_INDEX[id]) return false;
  const held = equipmentState(state).available.some((g) => g.equipmentId === id);
  const g = grantRuneEquipment(state, 'fable_inventor', id)!;
  g.grants = (g.grants ?? 1) + (held ? 2 : 1);
  state.equipment!.selectedEquipmentId = id;
  if (!state.equipmentFreeThisTurn?.includes(id)) (state.equipmentFreeThisTurn ??= []).push(id);
  return true;
}
