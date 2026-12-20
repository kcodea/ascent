/**
 * JENSEN & FI'S PARTING GIFT (R-JENSEN-GIFT-01), the "Fuse and big bang" mix: [ms at 1x from that part's own moment, clip, level, rate,
 * seconds into the clip, seconds of it played, fade out ms]. The fuse part runs from the Echo skull's burst; the bang is played as it
 * goes off, so it is never early or late. A clip with silence at its head starts past it, so each is HEARD at its time.
 * Every level is the approved mix times one number: change them together.
 *
 * In this folder, not in sfx.ts, so a phone decodes these ahead only when Jensen & Fi is in play (`CARD_FX_CLIPS`).
 */
import type { CutCue } from '../cleanCut/cutSound';

const L = 0.38;
export const GIFT_FUSE: readonly CutCue[] = [
  [0, 'windup', 1.19 * L, 1.2, 0.152, 0.5, 60], // the throw, heard at 40
  [60, 'fx/fireworks-fuse', 1.7 * L, 1.1, 0, 0.6, 60],
  [310, 'smack2', 0.25 * L, 0.8, 0, 1, 80], // it bounces
  [440, 'wipethudwood', 0.093 * L, 1.3, 0.39, 0.3, 60], // it drops on the killer
];
export const GIFT_BOOM: readonly CutCue[] = [
  [0, 'fx/fireworks-boom', 0.474 * L, 0.9, 0, 2.4, 60],
  [0, 'fx/combo-boom', 0.222 * L, 1, 0, 1.5, 60],
];
