/**
 * WHERE THE GAME BEING STARTED IS PLAYED: the location of the hero pick on screen, from the store's pending mode. Only the
 * modes whose gate plays the reveal have one today (Ranked and Practice, owner 2026-11-24); every other mode answers null
 * and its gate and hero select are unchanged.
 */
import type { Tribe } from '@game/core';
import { activeSet, type SetId } from '@game/content';
import { godPracticeConfig, liveSetFor, practiceRunTribes, practiceSetOf, runTribesForSeed, trialById, type PracticeConfig } from '@game/sim';
import { locationOfSet, postersFor, type LocationDef } from './locations';
import type { LocationRevealRequest } from './revealPlayer';

/** The store slice these read (structural: tests need no store). */
export interface PendingLocationState {
  pendingMode: string | null;
  pendingSeed?: number | null | undefined;
  practiceDraft: PracticeConfig;
  /** An Unranked trial's id (R-UNRANKED-01): the game is played at the trial's location. */
  pendingTrial?: string | undefined;
}

/** The Practice config the game will be created with (God Mode keeps the picked location when it is a live one). */
const effectivePractice = (cfg: PracticeConfig): PracticeConfig => (cfg.godMode === true ? godPracticeConfig(cfg) : cfg);

/** Practice's location from its draft (its Location pick; the live one in a player build, where the draft holds none). */
export function practiceLocation(cfg: PracticeConfig): LocationDef | null {
  return locationOfSet(practiceSetOf(effectivePractice(cfg)));
}

/** The SET the game being started is played in, whether or not that set has a place to show (Cascades has a name and
 *  no art yet: its location is null, and it is still its own set). The live set for every mode but a Practice pick. */
export function pendingSetId(s: PendingLocationState): SetId {
  if (s.pendingMode === 'practice') return practiceSetOf(effectivePractice(s.practiceDraft));
  const trial = s.pendingMode === 'lobby' ? trialById(s.pendingTrial) : null;
  // The standard Unranked game names no set: like Ranked it plays the place its seed rolls (R-SEASON-02).
  return trial?.setId ?? (s.pendingSeed == null ? activeSet().id : liveSetFor(s.pendingSeed));
}

export function pendingLocation(s: PendingLocationState): LocationDef | null {
  if (s.pendingMode === 'lobby') return locationOfSet(pendingSetId(s));
  if (s.pendingMode === 'practice') return practiceLocation(s.practiceDraft);
  return null;
}

/** The tribes the game being started will play with. */
export function pendingTribes(s: PendingLocationState): Tribe[] {
  if (s.pendingSeed == null) return [];
  if (s.pendingMode === 'practice') return practiceRunTribes(s.pendingSeed, effectivePractice(s.practiceDraft));
  return runTribesForSeed(s.pendingSeed, pendingSetId(s));
}

/** What the gate reveals for the game being started, or null (no location, or nothing is pending). */
export function pendingReveal(s: PendingLocationState): LocationRevealRequest | null {
  const location = pendingLocation(s);
  if (!location || s.pendingSeed == null) return null;
  const tribes = postersFor(location, pendingTribes(s));
  return { location, tribes: tribes.length > 0 ? tribes : [...location.posters] };
}
