import { getHitClatterConfig } from './hitClatterConfig';
import { alongTiers, hitWeight } from './hitWeight';

/**
 * THE SMACK BY HIT SIZE (R-HIT-OOMPH-01): loudness and pitch slide with the shared hit weight, and from 150 damage a
 * deep second smack layers under it (half at 150, full from 500). Played by `sfx.hitWeighted` from the existing clips.
 */
export function smackFor(damage: number): { gain: number; rate: number; low: number; lowRate: number } {
  const c = getHitClatterConfig();
  const w = hitWeight(damage);
  return {
    gain: c.smackGainMin + (c.smackGainMax - c.smackGainMin) * w,
    rate: c.smackRateMin + (c.smackRateMax - c.smackRateMin) * w,
    low: damage >= 150 ? c.smackLowGain * alongTiers(damage, [0, 0, 0.5, 1]) : 0,
    lowRate: c.smackLowRate,
  };
}
