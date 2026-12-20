/** Sylus's Echo Again (R-SYLUS-ECHO-AGAIN-01): what the beat clocks need to know, with nothing drawn behind it. ms at 1x. */

/**
 * One repeat: from the moment Sylus stirs (0) to the moment the Echo he called back goes off again (`payout`). `skull`: the
 * Echo's own skull pops up over the body, so that it bursts on the payout. `end`: the last of the smoke is gone (it trails off
 * behind the repeat's own effects and holds nothing up).
 */
export const ECHO_AGAIN = { skull: 130, payout: 580, end: 1060 } as const;

/** How long the base Echo (or the repeat before) gets to read before Sylus stirs, where the beat before has no length of its own. */
export const ECHO_AGAIN_AFTER_MS = 300;
/** The same, in a fight, after a death whose Echo showed nothing but its skull. */
export const ECHO_AGAIN_AFTER_DEATH_MS = { defender: 300, attacker: 640 } as const;
