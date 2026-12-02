import { getLungeConfig } from '../lungeConfig';
import { getCleaveFxConfig } from '../cleaveFxConfig';

/**
 * HIT WEIGHT (R-HIT-OOMPH-01, owner 2026-12-02): ONE curve sizes every damage-scaled piece of a hit's feel (the hit-stop,
 * the damage number, the contact squash and flash, the shake, the smack). It is the Hit Clatter's own scale
 * (`hitClatterConfig.ts`: small under 50, medium 50 to 149, large 150 to 499, massive 500 and up) read the way
 * `hitPowerFor` reads it: a value per tier at its threshold (1, 50, 150, 500), log-smooth in between, flat past 500.
 * So a 49 and a 50 never jump, and a tap and a massive blow never feel the same.
 */
export const TIER_STOPS = [1, 50, 150, 500] as const;

/** `values` are the small, medium, large and massive values, at 1, 50, 150 and 500 damage. 0 or less reads as small. */
export function alongTiers(amount: number, values: readonly [number, number, number, number]): number {
  if (!(amount > TIER_STOPS[0])) return values[0];
  for (let i = 1; i < TIER_STOPS.length; i++) {
    const a1 = TIER_STOPS[i]!;
    if (amount <= a1) {
      const a0 = TIER_STOPS[i - 1]!;
      const v0 = values[i - 1]!;
      return v0 + (values[i]! - v0) * (Math.log(amount / a0) / Math.log(a1 / a0));
    }
  }
  return values[3];
}

/** 0..1: 0 on the smallest hit (or a Ward-blocked one), 1/3 at 50, 2/3 at 150, 1 at 500 and up. */
export function hitWeight(amount: number): number {
  return amount > 0 ? alongTiers(amount, [0, 1 / 3, 2 / 3, 1]) : 0;
}

/** Above the Speed slider's top (5x) the replay is a Skip racing to the end: nothing there may be slowed. */
export const RACE_SPEED = 5;

/**
 * SPEED KEEPS THE PUNCH: the divisor the hit-stop and the number's pop take instead of the combat speed. At 1x it is 1;
 * at 3x it is 1.8 (with the default `punchShare` 0.6), so the travel and the gaps race while the freeze and the pop keep
 * most of their length. A Skip (`racing`, or any speed above the slider's top) divides by the full speed: a Skip is
 * never slowed down.
 */
export function punchDivisor(speed: number, racing = speed > RACE_SPEED): number {
  const s = speed > 0 ? speed : 1;
  if (racing) return s;
  return Math.min(s, Math.max(1, s * getLungeConfig().punchShare));
}

/** A swing's hit-stop (ms at 1x) for what it lands. A Cleave keeps its own freeze when that is longer. A blocked hit
 *  (0: a Ward took it) is the lightest stop. */
export function swingHitStopMs(damage: number, cleave = false): number {
  const c = getLungeConfig();
  const tier = alongTiers(damage, [c.hitStopSmall, c.hitStopMedium, c.hitStopLarge, c.hitStopMassive]);
  return Math.max(0, cleave ? Math.max(tier, getCleaveFxConfig().hitStopMs) : tier);
}

/** The real ms a 1x hit-stop lasts at this speed. */
export function hitStopRealMs(ms1x: number, speed: number, racing?: boolean): number {
  return ms1x > 0 ? ms1x / punchDivisor(speed, racing) : 0;
}
