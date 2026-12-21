/** Rad Rachel's Lightning Horns (R-RACHEL-HORNS-01): what the beat clocks and the numbers need to know, with nothing drawn behind it. */
/** The one card this belongs to. */
export const RACHEL_ID = 'dm_radrachel';
/** Her reaction's identity in a fight's log (`buff.key`): Ruinous Lord shares it, so the card decides. */
export const RACHEL_KEY = 'factory:onFriendlyDemonDamageBuffTribe:friendlyDemonDealtDamage';

/**
 * ms at 1x from the moment a play starts (the concept's -75: the horns begin to curl as her effect goes off, so they overlap the
 * Demon's hit and add no pause). `strike`: the horn tips whip over and strike her neighbours, measured from the concept's 0.
 * `step`: the lightning jumps on to the next minion this much later. `bolt`: how long one jump stays lit. `ring`: how long a
 * struck minion's rings last. `again`: a second trigger from the same Rachel sooner than this after her horns sends the
 * lightning down the line again without raising the horns (and only a quieter zap). `join`: in the Shop, a gain for a minion the
 * play has not reached yet joins it until this long after it started.
 */
export const STORM = { lead: 75, strike: 90, step: 47, bolt: 230, ring: 330, horns: 330, again: 420, join: 300 } as const;

/** When a minion `far` places along the row from the nearest Rachel that fired is struck (ms at 1x from the play's start).
 *  `far` 0 is Rachel herself: her own card flares as the horns strike. */
export const stormHitAt = (far: number): number => STORM.lead + STORM.strike + Math.max(0, far) * STORM.step;
/** When everything a play draws is gone, for a row whose farthest minion is `far` places from her. */
export const stormEndAt = (far: number): number => stormHitAt(far) + STORM.ring + 120;
