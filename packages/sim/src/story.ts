/**
 * THE STORYTELLER AND FABLE (owner design 2026-12-26). "Start the game with Fable. Turn 1: choose 1 of 3 adventures."
 *
 * An adventure is three Quests on Fable, one after another, through the ordinary Quest keyword (`minionQuest.ts`), so its
 * rules hold: he counts only while on the board, at most ONE Quest finishes a turn, the next starts counting at the next
 * Start of Turn from 0, and one a fight fills pays at the next Start of Turn. The third is an evolve: at once, any phase.
 * One exception is his alone: his fight goals keep counting for the whole fight after he dies (`countsWhenDead`).
 *
 * The offer is three different adventures; the goals roll at random, all nine of them different, and all three show before the pick. Data: `content/story.ts`.
 */
import { makeRng, type CardDef, type MinionQuestDef, type Tribe } from '@game/core';
import { CARD_INDEX, EQUIPMENT_INDEX, STORY_ADVENTURES, STORY_ADVENTURE_INDEX, STORY_GOALS, equipmentOf } from '@game/content';
import { addBuff, conjureToHand, dominantBoardTribe, fireShoutWithoutTarget, gainGold, grantMinionToHandOrBoard, hasBattlecry, hasDeathrattle, queueDiscover } from './recruit';
import { runSpells } from './spellPool';
import { equipmentState, grantRuneEquipment } from './equipment';
import { poolOf } from './cardPool';
import { heroOfferOf, queueHeroOffer } from './heroOffers';
import { evolveBoardCard, resetMinionQuests } from './minionQuest';
import type { BoardCard, RunState } from './state';

export interface StoryOffer { adventure: string; /** `[goal id, count, the two types it names]` for each of the three Quests */ goals: [string, number, [Tribe, Tribe]?][] }
export interface StoryState {
  offers: StoryOffer[];
  /** The adventure taken (index into `offers`). */
  picked?: number;
  /** Minions played this game (Lost Legion). */
  played?: number;
}

/** Mint the turn 1 offer. */
export function openStoryOffer(state: RunState): void {
  const rng = makeRng(state.rngCursor);
  const take = <T,>(from: T[]): T => from.splice(rng.int(from.length), 1)[0]!;
  const adventures = STORY_ADVENTURES.map((a) => a.id);
  const offers: StoryOffer[] = [], used = new Set<string>();
  for (let k = 0; k < 3; k++) {
    const goals: StoryOffer['goals'] = [];
    for (const q of [2, 1, 0] as const) { // the last Quest first: it has a goal the others never roll
      const open = STORY_GOALS.filter((g) => g.counts[q] !== null && !used.has(g.id));
      const g = open[rng.int(open.length)]!;
      used.add(g.id);
      const types = state.tribes.filter((t) => t !== 'neutral');
      goals.unshift(g.id === 'either' ? [g.id, g.counts[q]!, [take(types), take(types)]] : [g.id, g.counts[q]!]);
    }
    offers.push({ adventure: take(adventures), goals });
  }
  state.rngCursor = rng.state();
  state.story = { offers };
  queueHeroOffer(state, 'story', offers.map((o) => o.adventure));
}

const questGoal = (offer: StoryOffer, step: 1 | 2 | 3): MinionQuestDef['goal'] => {
  const [id, count, types] = offer.goals[step - 1]!;
  return (STORY_GOALS.find((g) => g.id === id) ?? STORY_GOALS[0]!).goal(count, step, types ?? ['beast', 'demon']);
};
/** The Quest for `step` of an adventure. The offer card and Fable's own card both read it. */
export function storyQuest(offer: StoryOffer, step: 1 | 2 | 3): MinionQuestDef {
  return {
    goal: questGoal(offer, step),
    reward: step === 3 ? { kind: 'evolve', into: STORY_ADVENTURE_INDEX[offer.adventure]!.legend } : { kind: 'story', adventure: offer.adventure, step },
    countsWhenDead: true,
  };
}

/** The adventure is picked: every Fable you have starts its first Quest. */
export function pickStory(state: RunState, adventure: string): boolean {
  const at = state.story?.offers.findIndex((o) => o.adventure === adventure) ?? -1;
  if (at < 0) return false;
  state.story!.picked = at;
  for (const c of [...state.hand, ...state.board]) if (c.cardId === 'pip') c.minionQuestRolled = storyQuest(state.story!.offers[at]!, 1);
  return true;
}

/**
 * DEV builds only (owner 2026-12-27: "a button for the storyteller to complete the quest too so i can just test the evolved forms quickly").
 * Fills the Quest Fable is on, or skips to the last one. `adventure` names the legend to become; with none picked yet it takes the first offer.
 * One already evolved goes back to Fable first, so every legend can be tried on one board. It only fills the count: the ordinary pass pays it.
 */
export function devFableQuest(state: RunState, to: 'quest' | 'evolve', adventure?: string): boolean {
  const story = state.story, legends = new Set(STORY_ADVENTURES.map((a) => a.legend));
  const card = state.board.find((c) => c.cardId === 'pip') ?? (to === 'evolve' ? state.board.find((c) => legends.has(c.cardId)) : undefined);
  const waiting = state.questOffer?.[0] ? heroOfferOf(state.questOffer[0])?.kind === 'story' : false;
  if (!story || !card || (adventure && !STORY_ADVENTURE_INDEX[adventure]) || (state.questOffer && !waiting) || state.discover) return false;
  if (card.cardId !== 'pip') evolveBoardCard(card, 'pip');
  if (adventure && !story.offers.some((o) => o.adventure === adventure)) story.offers[story.picked ?? 0]!.adventure = adventure;
  if (waiting) state.questOffer = undefined;
  if (story.picked === undefined || adventure) pickStory(state, adventure ?? story.offers[0]!.adventure);
  else resetMinionQuests(state, [card]); // one already paid this turn: on to the next
  if (to === 'evolve' || !card.minionQuestRolled) card.minionQuestRolled = storyQuest(story.offers[story.picked!]!, to === 'evolve' ? 3 : 1);
  // This one goal is read off the turn itself, so a filled count would be read back down.
  if (card.minionQuestRolled.goal.kind === 'buyInTurn') card.minionQuestRolled = { ...card.minionQuestRolled, goal: { kind: 'sell', count: 1 } };
  card.minionQuestOwner = card.uid;
  card.minionQuestDone = undefined;
  card.minionQuestProgress = card.minionQuestRolled.goal.count;
  return true;
}

/** A paid Quest of the adventure resets into the next one. */
export function advanceStoryQuest(state: RunState, card: BoardCard): void {
  const r = card.minionQuestRolled?.reward;
  const offer = state.story?.picked !== undefined ? state.story.offers[state.story.picked] : undefined;
  if (r?.kind === 'story' && offer) card.minionQuestRolled = storyQuest(offer, (r.step + 1) as 2 | 3);
}

const byAttack = (cards: readonly BoardCard[], n: number, high = true): BoardCard[] =>
  [...cards].sort((a, b) => (high ? b.attack - a.attack : a.attack - b.attack)).slice(0, n);
const giveKeyword = (c: BoardCard, k: BoardCard['keywords'][number]): void => { if (!c.keywords.includes(k)) c.keywords = [...c.keywords, k]; };

/** What each adventure's first and second Quest pays. `g` = 2 for a Gilded Fable. Every one pays once, on the spot. */
const PAY: Record<string, readonly [(s: RunState, self: BoardCard, g: number) => void, (s: RunState, self: BoardCard, g: number, triple: (s: RunState) => void) => void]> = {
  dragon: [
    (s, _f, g) => discover(s, g, 'rally'),
    (s, f, g) => { for (const c of byAttack(s.board.filter((b) => b !== f && !b.keywords.includes('W')), g)) giveKeyword(c, 'W'); },
  ],
  crown: [
    (s, _f, g) => { const tribe = dominantBoardTribe(s); for (let i = 0; i < g; i++) queueDiscover(s, { kind: 'minion', tier: s.tier, ...(tribe ? { tribe } : {}) }); },
    (s, f, g) => {
      const best = [...s.board].filter((b) => b !== f).sort((a, b) => (CARD_INDEX[b.cardId]?.tier ?? 0) - (CARD_INDEX[a.cardId]?.tier ?? 0))[0];
      if (best) for (let i = 0; i < g; i++) grantMinionToHandOrBoard(s, CARD_INDEX[best.cardId]!, false, true);
    },
  ],
  crypt: [
    (s, _f, g) => discover(s, g, 'deathrattle'),
    (s, _f, g) => { for (const c of byAttack(s.board.filter((b) => hasDeathrattle(CARD_INDEX[b.cardId]!) && !b.keywords.includes('R')), g)) giveKeyword(c, 'R'); },
  ],
  tower: [
    (s, _f, g) => { for (let i = 0; i < 2 * g; i++) queueDiscover(s, { kind: 'spell' }); },
    (s, _f, g) => conjureToHand(s, runSpells(s).filter((c) => c.tier <= s.tier), 3 * g, true),
  ],
  road: [
    (s, _f, g) => gainGold(s, 4 * g),
    (s, _f, g, triple) => { for (let i = 0; i < g; i++) triple(s); },
  ],
  song: [
    (s, _f, g) => discover(s, g, 'battlecry'),
    (s, _f, g) => {
      for (let i = 0; i < 2 * g; i++) for (const c of [...s.board]) if (s.board.includes(c) && hasBattlecry(CARD_INDEX[c.cardId]!)) fireShoutWithoutTarget(s, c);
    },
  ],
  banner: [
    (s, _f, g) => discover(s, g, 'avenge'),
    (s, f, g) => { for (const c of byAttack(s.board.filter((b) => b !== f), 2, false)) { addBuff(c, 'Fable', 6 * g, 6 * g); giveKeyword(c, 'T'); } },
  ],
  forge: [
    (s, _f, g) => discover(s, g, 'equip'),
    (s, _f, g) => { for (let i = 0; i < g; i++) queueDiscover(s, { kind: 'minion', tier: s.tier, filter: 'equip', golden: true }); },
  ],
  legion: [
    (s, _f, g) => discover(s, g, 'echoSummon'),
    (s, _f, g) => { const n = Math.floor((s.story?.played ?? 0) / 3) * g; if (n > 0) for (const c of s.board) addBuff(c, 'Fable', n, n); },
  ],
};
function discover(s: RunState, g: number, filter: 'rally' | 'deathrattle' | 'battlecry' | 'avenge' | 'equip' | 'echoSummon'): void {
  for (let i = 0; i < g; i++) queueDiscover(s, { kind: 'minion', tier: s.tier, filter });
}
/** The first or second Quest is complete: the adventure pays. */
export function payStoryQuest(state: RunState, card: BoardCard, adventure: string, step: 1 | 2, g: number, triple: (s: RunState) => void): void {
  PAY[adventure]?.[step - 1]?.(state, card, g, triple);
}

/** Echo minions that summon: the filter of Lost Legion's first Discover. */
export const isEchoSummoner = (c: CardDef): boolean => !c.spell && c.effects.some((e) => e.on === 'onDeath' && /[sS]ummon/.test(e.do) && !/onSummon/.test(e.do));

const has = (state: RunState, effect: string): BoardCard[] => state.board.filter((c) => CARD_INDEX[c.cardId]?.effects.some((e) => e.do === effect));

/** A minion was played from hand. Lost Legion's count, and KING: "The first minion you play each turn: get a copy of it." */
export function storyOnPlay(state: RunState, played: BoardCard): void {
  if (state.story) state.story.played = (state.story.played ?? 0) + 1;
  const kings = has(state, 'firstPlayCopy').filter((c) => c !== played);
  if (kings.length === 0 || state.kingWave === state.wave) return;
  state.kingWave = state.wave;
  const def = CARD_INDEX[played.cardId];
  if (def) for (const k of kings) for (let i = 0; i < (k.golden ? 2 : 1); i++) grantMinionToHandOrBoard(state, def, false);
}

/** ARCHMAGE: extra casts for the first Shop spell of the turn (read-only, so the card's x N badge can preview it). */
export function archmageExtraCasts(state: RunState): number {
  if ((state.shopSpellsThisTurn ?? 0) > 0) return 0;
  return has(state, 'firstShopSpellCasts').reduce((n, c) => n + 2 * (c.golden ? 2 : 1), 0);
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
