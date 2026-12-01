import { pixiFx } from '../pixiFx';
import { playFxSound, sfx } from '../sfx';
import { playDef } from '../fx/playDef';
import { toScreen } from '../stage';
import type { ClatterHit, ClatterPlan } from './clatterPlan';
import { afterClatter, playClatter } from './clatterPlayer';
import { getHitClatterConfig } from './hitClatterConfig';

/** The massive hit's low thud, the knock under a medium and a large hit, and the slap of a card landing flat. */
const THUD = 'fx/heavy-rock-impact';
const KNOCK_LARGE = 'fx/wrestle-thud';
const KNOCK = 'fx/chess-knock';
export const warmHitClatter = (): void => sfx.warmClips([THUD, KNOCK_LARGE, KNOCK]);

/** The corner the lunge leads with (`contactGeometry`): forward edge by `dy`, side by `dx`, fading to the edge's middle
 *  on a straight-ahead blow. Any px, as long as all three share it. */
export function leadCorner(dx: number, dy: number, faceOnRamp: number): { x: number; y: number } {
  return { x: Math.sign(dx) * Math.min(1, faceOnRamp > 0 ? Math.abs(dx) / faceOnRamp : 1), y: dy <= 0 ? -1 : 1 };
}

/** Slaps never machine-gun: one per this many ms across the whole board. */
const CLACK_GAP_MS = 28;
let lastClack = -Infinity;
export function resetClackLimiter(): void { lastClack = -Infinity; }
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

function clack(gain: number, seed: number): void {
  const c = getHitClatterConfig();
  const t = now();
  if (c.clackGain <= 0 || t - lastClack < CLACK_GAP_MS) return;
  lastClack = t;
  // Each card has its own pitch, so two pieces never sound like one sample played twice.
  playFxSound(KNOCK, { gain: c.clackGain * gain, rate: 0.95 + ((seed % 1000) / 1000) * 0.4, bus: 'combat' });
}

/** THE BOARD KICK: the rows jolt along the blow and spring back. One short additive transform, never a freeze. */
function kickRows(rows: Element[], dir: { x: number; y: number }, px: number, ms: number): void {
  const at = (k: number): string => `translate(${(dir.x * px * k).toFixed(1)}px, ${(dir.y * px * k).toFixed(1)}px)`;
  const frames: Keyframe[] = [
    { offset: 0, transform: at(0) }, { offset: 0.14, transform: at(1) }, { offset: 0.45, transform: at(-0.4) },
    { offset: 0.72, transform: at(0.15) }, { offset: 1, transform: at(0) },
  ];
  for (const row of rows) {
    try { row.animate?.(frames, { duration: ms, composite: 'add', easing: 'ease-out' }); } catch { /* no WAAPI */ }
  }
}

/**
 * Plays one moment's plan: every struck card, then (unless a Skip is racing) what the hit's size adds.
 *   medium   a white flash on the struck card and a knock;
 *   large    + the aftershock, chips thrown from the card, the board kicked along the blow;
 *   massive  + a ground slam, the dust ring, the board shake and the heavy thud.
 */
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
  /** The board's rows, for the kick (read once, when a large hit lands). */
  rows?: () => Element[];
  /** A card's slot centre (screen px), for the dust as it slams back down. */
  slotOf?: (uid: string) => { cx: number; cy: number } | null;
}): void {
  const hard = plan.tier === 'large' || plan.tier === 'massive';
  const play = (h: ClatterHit, loud: boolean): void => {
    const el = o.findEl(h.uid);
    if (!el) return;
    let landed = false;
    playClatter(el, o.slotH, h.input, {
      delayMs: o.baseDelayMs + h.delayMs, speed: o.speed,
      ...(loud ? {
        onSlap: (gain: number) => {
          clack(gain, h.input.seed);
          // The first slap of a hard-hit card is it SLAMMING back onto the table: a puff of dust under it.
          const c = getHitClatterConfig();
          if (landed || !hard || h.uid !== plan.topUid || c.puffScale <= 0) return;
          landed = true;
          const at = o.slotOf?.(h.uid);
          if (at) playDef('landing-dust', { source: { x: at.cx, y: at.cy }, target: { x: at.cx, y: at.cy } }, { scale: 0.45 * c.puffScale * (plan.tier === 'massive' ? 1.4 : 1), intensity: 0.5 });
        },
      } : {}),
    });
  };
  plan.hits.forEach((h) => play(h, o.extras));
  if (!o.extras) return;
  plan.aftershock.forEach((h) => play(h, false));
  const { centre, tier } = plan;
  if (!centre || !tier || tier === 'small') return;
  const top = plan.hits.find((h) => h.uid === plan.topUid);
  afterClatter(o.baseDelayMs, o.speed, () => {
    const c = getHitClatterConfig();
    const strength = top?.input.strength ?? 0.5;
    const at = { x: centre.x, y: centre.y };
    if (c.flashAlpha > 0) {
      pixiFx.flashBloom(at.x, at.y, { flashSize: toScreen(o.slotH) * (0.55 + 0.5 * strength), flashMs: 130, flashAlpha: c.flashAlpha * strength, colorGlow: '#fff1cf', blend: 'add' });
    }
    if (tier === 'medium') {
      if (c.knockGain > 0) playFxSound(KNOCK, { gain: c.knockGain * 0.7, rate: 0.8, bus: 'combat' });
      return;
    }
    if (c.kickPx > 0 && top) {
      const speed = o.speed();
      kickRows(o.rows?.() ?? [], top.input.dir, c.kickPx * strength * (tier === 'massive' ? 1.5 : 1), c.kickMs / (speed > 0 ? speed : 1));
    }
    if (tier === 'large') {
      if (c.slamScale > 0) playDef('ancient-slam-sparks', { source: at, target: at, cursor: at }, { scale: 0.55 * c.slamScale, intensity: 0.5 });
      if (c.knockGain > 0) playFxSound(KNOCK_LARGE, { gain: c.knockGain, bus: 'combat' });
      return;
    }
    pixiFx.impactPulse(at.x, at.y, 2);
    if (c.slamScale > 0) {
      playDef('ground-slam', { source: at, target: at, cursor: at }, { scale: 1.2 * c.slamScale });
      playDef('ancient-slam-sparks', { source: at, target: at, cursor: at }, { scale: 0.9 * c.slamScale, intensity: 1 });
    }
    if (c.shakeOn) o.onShake();
    if (c.thudGain > 0) playFxSound(THUD, { gain: c.thudGain, bus: 'combat' });
  });
}
