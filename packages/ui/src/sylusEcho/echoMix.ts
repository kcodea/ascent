/**
 * SYLUS'S ECHO AGAIN (R-SYLUS-ECHO-AGAIN-01), the owner's "Wraith" (2026-12-19): [ms after he stirs, clip, level, rate]. The rise at
 * half its first level (owner), and the surge timed so its LOUDEST moment (380 ms into the clip) is the Echo going off again.
 * Both then came down together (x0.70, owner 2026-12-19: the new effects "feel a bit loud"), from -23.1 to -26.2 dB, the level of
 * the game's other special effects. Move them together: the balance between the two is approved.
 */
export const ECHO_AGAIN_MIX: ReadonlyArray<readonly [number, string, number, number]> = [
  [0, 'fx/rise-wraith', 0.28, 0.9],
  [235, 'undeadaurabuff', 0.553, 1.1],
];
