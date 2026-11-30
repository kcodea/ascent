import { CARD_INDEX } from '@game/content';

/**
 * QUEST (minion keyword) PRESENTATION: the two moments and how they chain (owner direction 2026-11-29).
 *
 *   Quest complete   an exclamation point pops in over the minion, holds a beat, then bursts into sparks and dust
 *   Evolve           the card shakes, lifts, flips over; at the edge-on instant it becomes its new form; sparks and
 *                    a ring go out as the new face comes round; it lands back down
 *
 * One table of times (base speed, 1x) for BOTH phases, so the Shop (`Recruit.tsx`, off `RunState.minionQuestFx`) and
 * combat (`choreo/clock.ts` and the `questCompleteFx` / `ascendFx` cues) can never disagree. Combat divides every
 * one by the live fight speed. Retune here only; `questFx.ts` builds the motion from these.
 */
export const QUEST_FX = {
  /** Combat: the gap between the beat a Quest filled in and its Quest-complete beat (the hit reads first). */
  leadMs: 140,
  // ── Quest complete ──
  /** The mark's whole life (`.questmark`, styles.css): pop in, hold, burst away. The CSS keyframes are fractions of it. */
  markMs: 560,
  /** When the mark bursts: the sparks and dust fire here, as the mark's own burst-out begins (0.78 of `markMs`). */
  burstAtMs: 437,
  /** The Quest-complete beat: how long it holds before the next beat (its evolve, or the fight). */
  completeMs: 720,
  // ── Evolve (the segments sum to `evolveMs`) ──
  shakeMs: 220,
  liftMs: 200,
  flipOutMs: 190,
  /** Edge-on and unseen: the card swaps to its new form in the middle of this. */
  edgeHoldMs: 50,
  flipInMs: 230,
  /** Aloft, new face showing, sparks and ring going out. */
  aloftMs: 130,
  landMs: 220,
  evolveMs: 1240,
  /** The done tally's flare (`.stepcounter.questdone`, styles.css). Keep equal to the CSS animation's length. */
  tallyFlareMs: 620,
} as const;

/** The mark: a glyph in the game's display font (`.questmark`). No exclamation art exists in the repo. */
export const QUEST_MARK = '!';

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
