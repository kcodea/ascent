import { CARD_INDEX } from '@game/content';

/**
 * QUEST (minion keyword) PRESENTATION: the two authored moments and how they chain.
 *
 *   Quest complete   `minion-quest-complete`  the tally under the card fills, flares, and pours up into the minion
 *   Evolve           `minion-evolve-gather` then `minion-evolve`  light draws in, the card swaps under the flash,
 *                    the new form lands
 *
 * One table of times (base speed, 1x) for BOTH phases, so the Shop (`Recruit.tsx`, off `RunState.minionQuestFx`) and
 * combat (`choreo/clock.ts` + the `questCompleteFx` / `evolveGatherFx` / `ascendFx` cues) can never disagree. Combat
 * divides every one by the live fight speed. Retune here only.
 */
export const QUEST_FX = {
  /** The three committed defs (`fx/defs/*.json`). */
  completeDef: 'minion-quest-complete',
  gatherDef: 'minion-evolve-gather',
  evolveDef: 'minion-evolve',
  /** Combat: the gap between the beat a Quest filled in and its Quest-complete beat (the hit reads first). */
  leadMs: 140,
  /** How long a Quest-complete with no evolve behind it holds before the next beat. */
  readMs: 760,
  /** Quest complete with an evolve reward: when the evolve's gather starts, measured from the Quest-complete start. */
  handoffMs: 520,
  /** The gather's own length. The card swaps to its new form as it ends. */
  gatherMs: 380,
  /** How long the new form holds after the swap before the next beat. */
  evolveReadMs: 620,
  /** The done tally's flare (`.stepcounter.questdone`, styles.css). Keep equal to the CSS animation's length. */
  tallyFlareMs: 620,
  /** The label float (`.questword`, styles.css): its 300 ms delay plus its 1100 ms animation. */
  wordMs: 1400,
} as const;

/**
 * The words that float over the minion as its Quest completes. Set to an empty string to remove the label everywhere
 * (both phases read this one constant). Player-facing: short, plain, no dashes.
 */
export const QUEST_COMPLETE_WORD: string = 'Quest complete';

let evolveFrom: Map<string, string> | null = null;
/** Every Quest evolve in the content, as new form -> the card that evolves into it. Built once, on first use. */
function evolveIndex(): Map<string, string> {
  if (evolveFrom) return evolveFrom;
  evolveFrom = new Map();
  for (const def of Object.values(CARD_INDEX)) {
    const r = def.quest?.reward;
    if (r?.kind === 'evolve' && !evolveFrom.has(r.into)) evolveFrom.set(r.into, def.id);
  }
  return evolveFrom;
}

/** The card that evolves into `into` through its Quest, or undefined when `into` is not a Quest form. */
export function questEvolveSource(into: string): string | undefined {
  return evolveIndex().get(into);
}

/** Is a transform into `into` a QUEST evolve (as opposed to Tara's ascension or Spirit Pup's transform)? */
export function isQuestEvolveForm(into: string): boolean {
  return evolveIndex().has(into);
}

/** Tests register cards after import: drop the cached index. */
export function resetQuestEvolveIndex(): void {
  evolveFrom = null;
}
