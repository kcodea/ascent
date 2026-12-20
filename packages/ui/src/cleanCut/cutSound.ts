/**
 * BROAD-AXE BRAKKA'S CLEAN CUT (R-BRAKKA-CUT-01), the "Sword song" mix: [ms at 1x from that part's own moment, clip, level,
 * rate, seconds into the clip, seconds of it played, fade out ms]. A clip with silence at its head starts past it, so each is
 * HEARD at its time: the coil at 40; from the kick at 320, the blade loudest on the line at 440, the axe's heavy blow on the
 * bump at 490 (a swing into a body slam, owner's pick 2026-12-20) with the ring on it; then the cards letting go at 650.
 * Nothing plays as the halves meet at 1100: the small metal clang there was taken out (owner 2026-12-20). Keep the end quiet.
 * The slice is kept as it was. At its loudest the mix is at about -20 dB, inside the game's other special effects (-20 to -27;
 * owner 2026-12-19). Change the levels together.
 *
 * In this folder, not in sfx.ts, so a phone decodes these ahead only when Brakka is in play (`CARD_FX_CLIPS`).
 */
export type CutCue = readonly [number, string, number, number, number, number, number];
export const CUT_COIL: readonly CutCue[] = [[0, 'windup', 0.34, 0.9, 0.164, 1.1, 80]];
export const CUT_STRIKE: readonly CutCue[] = [
  [-38, 'fx/execute-slice', 0.22, 1.2, 0.09, 1, 80],
  [-14, 'fx/universfield-ground-impact-352053', 0.076, 1.3, 0.18, 0.145, 60],
  [170, 'fx/crit-shing', 0.452, 1.1, 0, 1, 80],
  [-38, 'fx/taunt-whoosh', 0.12, 1.25, 0, 1.2, 80],
  [150, 'fx/wrestle-bigslam', 0.296, 1, 0, 1.2, 120],
  [158, 'fx/combo-punch', 0.212, 0.85, 0, 1.2, 120],
];
export const CUT_OPEN: readonly CutCue[] = [[0, 'fx/reaping-slash', 0.128, 1, 0, 1, 60], [2, 'fx/combo-heavy', 0.084, 1, 0, 1, 60]];
