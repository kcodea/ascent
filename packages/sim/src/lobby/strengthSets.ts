/**
 * WHICH LOCATIONS ARE SCORED, and the two frozen files each is scored against (R-STRENGTH-SET-01, R-SEASON-05).
 *
 * `npm run strength -- places` adds a Season 1 location here, with its files, as soon as it has enough recorded games of
 * its own (`PLACE_MIN_GAMES`). The SQL names the same versions in `strength_ref_current(set)` / `rounds_ref_current(set)`;
 * `strengthSets.test.ts` holds the two together. The tool writes above the two `next-` marks: keep them.
 */
export const STRENGTH_SETS = {
  set2: { version: 'set2-v2', rounds: 'set2-rounds-v1' },
  set5: { version: 'set5-v1', rounds: 'set5-rounds-v1' },
  set7: { version: 'set7-v1', rounds: 'set7-rounds-v1' },
  set9: { version: 'set9-v1', rounds: 'set9-rounds-v1' },
  // next-set
} as const;
export type StrengthSetId = keyof typeof STRENGTH_SETS;

/** Lazy: each file is its own chunk in the web build. */
export const STRENGTH_FILES: Record<StrengthSetId, { ref: () => Promise<unknown>; rounds: () => Promise<unknown> }> = {
  set2: { ref: () => import('./strengthReference.v2.json'), rounds: () => import('./strengthReference.rounds.v1.json') },
  set5: { ref: () => import('./strengthReference.set5.v1.json'), rounds: () => import('./strengthReference.rounds.set5.v1.json') },
  set7: { ref: () => import('./strengthReference.set7.v1.json'), rounds: () => import('./strengthReference.rounds.set7.v1.json') },
  set9: { ref: () => import('./strengthReference.set9.v1.json'), rounds: () => import('./strengthReference.rounds.set9.v1.json') },
  // next-files
};
