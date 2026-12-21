/**
 * "GRAVE MAGIC" (R-SQUATIMUS-WRAITHS-01, owner 2026-12-20): the sound of an Overflow paid out by Squatimus. [ms at 1x from the leap, clip,
 * level, rate, seconds into the clip, seconds of the clip played, fade out ms]. One cue as the bodies come apart, one as the magic is
 * all in, and the slam's own two (a second, softer pair for the second slam). A clip whose loudest moment comes late starts early, so
 * each is HEARD on its moment: the first at 60, the slams at 620 and 710, their hum 60 later. No whoosh and no breath, on purpose.
 *
 * Every level is the approved mix times one number: change them together.
 */
import type { CutCue } from '../cleanCut/cutSound';

const L = 0.62;
export const GRAVE_MAGIC: readonly CutCue[] = [
  [-288, 'fx/ancient-tendril-death-launch', 0.167 * L, 1.15, 0, 0.805, 280],
  [600, 'fx/ancient-tendril-genesis-hit', 0.159 * L, 1, 0, 1.6, 60],
  [334, 'fx/ancient-slam', 0.149 * L, 1.05, 0, 1.6, 60],
  [300, 'undeadaurabuff', 0.344 * L, 1, 0, 1.2, 60],
];
/** The second slam, when more than one had no room. */
export const GRAVE_AGAIN: readonly CutCue[] = [
  [438, 'fx/ancient-slam', 0.1086 * L, 1.1025, 0, 1.6, 60],
  [408, 'undeadaurabuff', 0.2407 * L, 1.05, 0, 1.2, 60],
];
