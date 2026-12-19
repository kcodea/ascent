import { CARD_INDEX } from '@game/content';
import type { Rng } from '@game/core';
import { hasPower } from './heroes';
import type { RosslerFace, RunState } from './state';

/**
 * ROSSLER — "The Light" (owner 2026-12-03, R-HERO-ROSSLER-01..04; renamed from "Handsome, Intelligent and Charming").
 *
 *   "Start of turn 4: Choose One:
 *    * Handsome: Avenge (3): Fully heal all damaged Allies in combat. (2 times per combat)
 *    * Intelligent: End of Turn: Get a copy of the last Shop Spell you cast this turn.
 *    * Charming: Start of Combat: Give 2 friendly minions Ward.
 *
 *   Owner balance 2026-12-06: "Handsome: max triggers to 4. Intelligent: get a copy of the first spell you cast this turn.
 *   Charming: when an ally is attacked, give it ward. (2 times per combat)". Charming is no longer a Start of Combat effect,
 *   so Combat Prowess has nothing of it to replay in the Shop.
 *    he gets offered 2/3 of the hero power options at random."
 *
 * Owner rulings: turns 1 to 3 the power does nothing and counts down to turn 4; the two options are drawn with the run's
 * seeded RNG; the pick is PERMANENT. The Choose One rides the hero-power Discover (`powerOffer`, slot `rossler`), so it
 * inherits the modal, the bots' answers, saves, spectating and replays; its option ids are the FACE ids below, which are
 * also the art keys (`art/powers/rossler-<face>.webp`). Each face's rule lives where its trigger fires:
 *   · Handsome: `QuestCombatMods.rosslerHandsome`, an Avenge listener in `simulate` (combat only: nothing is ever
 *     damaged in the Shop, so a heal has no Shop meaning).
 *   · Intelligent: `applyEndOfTurnBody` (recruit.ts), repeated by `endOfTurnRepeats` like every End of Turn effect.
 *   · Charming: `QuestCombatMods.rosslerCharming`, read in `simulate` as a swing winds up at a friendly minion (combat only).
 */

export const ROSSLER_HERO_ID = 'rossler';
/** The turn whose Start opens the Choose One. */
export const ROSSLER_PICK_WAVE = 4;
/** How many of the three faces the Choose One offers. */
export const ROSSLER_OPTIONS = 2;
export const ROSSLER_FACES: readonly RosslerFace[] = ['handsome', 'intelligent', 'charming'];
export const ROSSLER_FACE_NAME: Readonly<Record<RosslerFace, string>> = { handsome: 'Handsome', intelligent: 'Intelligent', charming: 'Charming' };
/** Handsome: Avenge (`every`), at most `perCombat` fires a fight. */
export const ROSSLER_HANDSOME = { every: 3, perCombat: 4 } as const;
/** Charming: when a friendly minion is attacked it gains Ward, at most `perCombat` times a fight. */
export const ROSSLER_CHARMING = { perCombat: 2 } as const;
/** The `questTrigger` flag every Handsome fire pulses (the replay's live "left this combat"). */
export const ROSSLER_HANDSOME_FLAG = 'rosslerHandsome';
/** The flag every Charming Ward pulses (the live "left this combat"). */
export const ROSSLER_CHARMING_FLAG = 'rosslerCharming';

/** A face's offer id, which is also its power-art key. */
export const rosslerFaceId = (face: RosslerFace): string => `rossler-${face}`;
/** The face an offer id names, or undefined for any other id (a hero id). */
export function rosslerFaceOf(id: string | undefined): RosslerFace | undefined {
  return ROSSLER_FACES.find((f) => rosslerFaceId(f) === id);
}

/** Draw the turn-4 offer: `ROSSLER_OPTIONS` distinct faces, in draw order, off `rng` (the run cursor). */
export function rosslerOfferIds(rng: Rng): string[] {
  const pool = [...ROSSLER_FACES];
  const out: string[] = [];
  while (out.length < ROSSLER_OPTIONS && pool.length > 0) out.push(rosslerFaceId(pool.splice(rng.int(pool.length), 1)[0]!));
  return out;
}

/** Is Rossler's turn-4 Choose One owed at this turn's start? Only while the power is WIELDED (a Power Shifter that took it
 *  away cancels it) and no face is picked yet. From turn 4 on, so a run restored past turn 4 with no pick is offered it. */
export function rosslerOfferDue(state: Pick<RunState, 'wave' | 'rosslerFace' | 'heroId' | 'adoptedPowerId' | 'mimicPowerId' | 'voidPowerIds' | 'mode'>): boolean {
  return state.mode !== 'tutorial' && !state.rosslerFace && state.wave >= ROSSLER_PICK_WAVE && hasPower(state, 'rosslerCharm');
}

/** The face Rossler's power is wearing right now (undefined before the pick, or when the power is not wielded). */
export function rosslerActiveFace(state: Pick<RunState, 'rosslerFace' | 'heroId' | 'adoptedPowerId' | 'mimicPowerId' | 'voidPowerIds'>): RosslerFace | undefined {
  return state.rosslerFace && hasPower(state, 'rosslerCharm') ? state.rosslerFace : undefined;
}

/** The art key his power button wears (owner 2026-12-03: "use RosslerHP for the general art, then the pick replaces the
 *  art based on the selection"): the picked face's art once a face is picked, his own power art before. Every surface
 *  that draws a hero power by id (the panel, the foe's power in combat, a seat's power, spectating, replays) asks this. */
export function rosslerPowerArtKey(heroId: string, face: RosslerFace | undefined): string {
  return heroId === ROSSLER_HERO_ID && face ? rosslerFaceId(face) : heroId;
}

/** Live values a face's text folds in during a fight (undefined outside one). */
export interface RosslerLive {
  /** Friendly deaths so far in the fight on screen. */
  friendlyDeaths?: number;
  /** Handsome fires so far in the fight on screen (`ROSSLER_HANDSOME_FLAG` pulses). */
  handsomeFires?: number;
  /** Charming Wards granted so far in the fight on screen (`ROSSLER_CHARMING_FLAG` pulses). */
  charmingFires?: number;
}

/** A face's rules text, LIVE (the card-text rule applies to hero powers): Handsome's Avenge countdown and the fires left
 *  this combat; Intelligent's spell it would copy right now. `state` may be omitted for the printed shape (the offer
 *  preview without a run, tests). */
export function rosslerFaceText(face: RosslerFace, state?: Pick<RunState, 'firstShopSpellThisTurnId'>, live: RosslerLive = {}): string {
  if (face === 'handsome') {
    const { every, perCombat } = ROSSLER_HANDSOME;
    const deaths = Math.max(0, live.friendlyDeaths ?? 0);
    const left = Math.max(0, perCombat - Math.max(0, live.handsomeFires ?? 0));
    // Deaths since the last fire (the same read as the power's Avenge disc): 3, 2, 1, then "now" on the death that pays.
    const pending = Math.max(0, Math.min(every, deaths - Math.max(0, live.handsomeFires ?? 0) * every));
    const toNext = every - pending;
    const progress = left <= 0 ? '' : toNext === 0 ? ' (**now**)' : ` (**${toNext}** more ${toNext === 1 ? 'death' : 'deaths'})`;
    return `**Avenge (${every}):** fully heal your damaged minions${progress}. ${timesPerCombat(perCombat)} (**${left}** left this combat).`;
  }
  if (face === 'intelligent') {
    const id = state?.firstShopSpellThisTurnId;
    const name = id ? CARD_INDEX[id]?.name : undefined;
    const now = state ? (name ? ` Now: **${name}**.` : ' None cast yet this turn.') : '';
    return `**End of Turn:** get a copy of the first Shop spell you cast this turn.${now}`;
  }
  const left = Math.max(0, ROSSLER_CHARMING.perCombat - Math.max(0, live.charmingFires ?? 0));
  return `When a friendly minion is attacked, give it **Ward**. ${timesPerCombat(ROSSLER_CHARMING.perCombat)} (**${left}** left this combat).`;
}

/** "Twice per combat" / "4 times per combat". */
const timesPerCombat = (n: number): string => (n === 1 ? 'Once per combat' : n === 2 ? 'Twice per combat' : `${n} times per combat`);

/** The power's whole live text: the countdown to turn 4, the open Choose One, or the picked face. */
export function rosslerPowerText(state: Pick<RunState, 'wave' | 'rosslerFace' | 'firstShopSpellThisTurnId' | 'powerOffer'>, live: RosslerLive = {}): string {
  if (state.rosslerFace) return `**${ROSSLER_FACE_NAME[state.rosslerFace]}.** ${rosslerFaceText(state.rosslerFace, state, live)}`;
  const faces = '**Handsome**, **Intelligent** or **Charming**';
  if (state.powerOffer?.slot === 'rossler' || state.wave >= ROSSLER_PICK_WAVE) return `**Choose One** now: ${faces}. You keep it for the rest of the game.`;
  const left = ROSSLER_PICK_WAVE - state.wave;
  return `**Start of turn ${ROSSLER_PICK_WAVE}:** **Choose One** of two: ${faces}. You keep it for the rest of the game. (**${left}** ${left === 1 ? 'turn' : 'turns'} to go)`;
}
