/**
 * BROAD-AXE BRAKKA'S CLEAN CUT (R-BRAKKA-CUT-01), the "Sword song" mix: [ms at 1x from that part's own moment, clip, level,
 * rate, seconds into the clip, seconds of it played, fade out ms]. A clip with silence at its head starts past it, so each is
 * HEARD at its time: the coil at 40; from the kick at 320, the blade loudest on the line at 440 and the ring on the bump at
 * 490; then the cards letting go at 650, and the halves meeting at 1100.
 *
 * In this folder, not in sfx.ts, so a phone decodes these ahead only when Brakka is in play (`CARD_FX_CLIPS`).
 */
export type CutCue = readonly [number, string, number, number, number, number, number];
export const CUT_COIL: readonly CutCue[] = [[0, 'windup', 0.85, 0.9, 0.164, 1.1, 80]];
export const CUT_STRIKE: readonly CutCue[] = [
  [-38, 'fx/execute-slice', 0.55, 1.2, 0.09, 1, 80],
  [-14, 'fx/universfield-ground-impact-352053', 0.19, 1.3, 0.18, 0.145, 60],
  [170, 'fx/crit-shing', 1.13, 1.1, 0, 1, 80],
];
export const CUT_OPEN: readonly CutCue[] = [[0, 'fx/reaping-slash', 0.32, 1, 0, 1, 60], [2, 'fx/combo-heavy', 0.21, 1, 0, 1, 60]];
export const CUT_SHUT: readonly CutCue[] = [[419, 'equipclang', 0.26, 1.3, 0, 1, 60]];
