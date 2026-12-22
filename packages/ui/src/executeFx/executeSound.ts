/**
 * WHAT EXECUTE SOUNDS LIKE (R-FX-EXECUTE-THROUGH-01). Both mixes live here and nowhere else: to swap a sound, change its list.
 * Each line: [ms at 1x from that part's own moment, clip, level, rate, seconds into the clip, seconds played, fade out ms].
 *
 * The levels and starts are the concept page's ("Hot grip", "Cut and crunch"), where every clip is evened out and laid so its LOUDEST
 * moment falls on the beat named beside it. The page plays at 0.45 of these levels in the game, as Rise's mix does.
 *
 * In this folder, so a phone decodes these ahead only when a minion that has Execute or gives it is about (`CARD_FX_CLIPS`).
 */
import type { CutCue } from '../cleanCut/cutSound';

/** Getting Execute, "Hot grip". From the light leaving its giver: it catches on the frame at 300, the two halves lock at 490. */
export const EXECUTE_GAIN_MIX: readonly CutCue[] = [
  [210, 'fx/gen-ignite', 0.207, 1, 0, 0.68, 60], // 300
  [399, 'fx/warhost-thunk', 0.086, 1.1, 0, 0.42, 40], // 490
];
/** The kill, "Cut and crunch". From the hit. It has a smack of its own, so the ordinary one stands down. */
export const EXECUTE_KILL_MIX: readonly CutCue[] = [
  [-265, 'fx/execute-slice', 0.278, 1.12, 0, 0.94, 60], // -15
  [-11, 'fx/combo-heavy', 0.185, 0.9, 0, 0.6, 60], // 0
  [-95, 'smack2', 0.255, 1, 0, 1.04, 60], // 15
  [-50, 'fx/snap-bite', 0.34, 0.95, 0, 0.61, 60], // 45
  [-170, 'fx/execute-blood', 0.956, 1, 0, 0.74, 60], // 150
];
