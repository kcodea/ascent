import { pixiFx } from '../pixiFx';
import { playFxSound, sfx } from '../sfx';
import type { ClatterHit, ClatterPlan } from './clatterPlan';
import { afterClatter, playClatter } from './clatterPlayer';
import { getHitClatterConfig } from './hitClatterConfig';

/** The massive hit's low thud, layered under the hit's own sound. */
const THUD = 'fx/heavy-rock-impact';
export const warmHitClatter = (): void => sfx.warmClips([THUD]);

/** The corner the lunge leads with (`contactGeometry`): forward edge by `dy`, side by `dx`, fading to the edge's middle
 *  on a straight-ahead blow. Any px, as long as all three share it. */
export function leadCorner(dx: number, dy: number, faceOnRamp: number): { x: number; y: number } {
  return { x: Math.sign(dx) * Math.min(1, faceOnRamp > 0 ? Math.abs(dx) / faceOnRamp : 1), y: dy <= 0 ? -1 : 1 };
}

/** Plays one moment's plan: every struck card, then the aftershock and, on a massive hit, its ring, shake and thud. */
export function playMomentClatter(plan: ClatterPlan, o: {
  findEl: (uid: string) => Element | null;
  /** The slot's height, stage px. */
  slotH: number;
  speed: () => number;
  /** ms (1x) from this beat to the impact. */
  baseDelayMs: number;
  /** False while a Skip has not landed: only the struck cards move. */
  extras: boolean;
  onShake: () => void;
}): void {
  const play = (h: ClatterHit): void => {
    const el = o.findEl(h.uid);
    if (el) playClatter(el, o.slotH, h.input, { delayMs: o.baseDelayMs + h.delayMs, speed: o.speed });
  };
  plan.hits.forEach(play);
  if (!o.extras) return;
  plan.aftershock.forEach(play);
  const { centre } = plan;
  if (plan.tier !== 'massive' || !centre) return;
  afterClatter(o.baseDelayMs, o.speed, () => {
    const c = getHitClatterConfig();
    pixiFx.impactPulse(centre.x, centre.y, 2);
    if (c.shakeOn) o.onShake();
    if (c.thudGain > 0) playFxSound(THUD, { gain: c.thudGain, bus: 'combat' });
  });
}
