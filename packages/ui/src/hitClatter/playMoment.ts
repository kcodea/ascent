import { pixiFx } from '../pixiFx';
import { playFxSound, sfx } from '../sfx';
import { cardFxScale } from '../fx/cardScale';
import { playDef } from '../fx/playDef';
import { toScreen } from '../stage';
import type { ClatterHit, ClatterPlan } from './clatterPlan';
import { afterClatter, playClatter } from './clatterPlayer';
import { getHitClatterConfig } from './hitClatterConfig';

/**
 * THE SOUND OF A PIECE BEING STRUCK, in layers that arrive one after another instead of all on the smack:
 *   every hit   the card's own slaps as it lands flat (a knock and a softer set-down, alternating, each a little
 *               higher than the last);
 *   medium      a piece toppling;
 *   large       a body thump, then a crash of pieces;
 *   massive     the heavy rock impact, a bigger crash, then a low rumble.
 */
const SLAP_A = 'fx/chess-knock';
const SLAP_B = 'fx/chess-set';
const TOPPLE = 'fx/chess-topple';
const THUMP = 'fx/wrestle-thud';
const CRASH = 'fx/chess-crash';
const THUD = 'fx/heavy-rock-impact';
const RUMBLE = 'fx/chess-rumble';
export const warmHitClatter = (): void => sfx.warmClips([SLAP_A, SLAP_B, TOPPLE, THUMP, CRASH, THUD, RUMBLE]);

/** Stone chips: the slam sparks, recoloured so they read as debris and not as more of the strike's orange sparks. */
const CHIP_COLOURS = [0xf0e8da, 0xb3a792, 0x736958] as const;

/** The corner the lunge leads with (`contactGeometry`): forward edge by `dy`, side by `dx`, fading to the edge's middle
 *  on a straight-ahead blow. Any px, as long as all three share it. */
export function leadCorner(dx: number, dy: number, faceOnRamp: number): { x: number; y: number } {
  return { x: Math.sign(dx) * Math.min(1, faceOnRamp > 0 ? Math.abs(dx) / faceOnRamp : 1), y: dy <= 0 ? -1 : 1 };
}

/** Quiet slaps never machine-gun: one per this many ms across the whole board. A loud one always sounds. */
const CLACK_GAP_MS = 28;
let lastClack = -Infinity;
let lastMassive = -Infinity;
export function resetClackLimiter(): void { lastClack = -Infinity; lastMassive = -Infinity; }
const now = (): number => (typeof performance !== 'undefined' ? performance.now() : 0);

function clack(gain: number, index: number, seed: number): void {
  const c = getHitClatterConfig();
  if (c.clackGain <= 0) return;
  const t = now();
  if (gain < 0.45 && t - lastClack < CLACK_GAP_MS) return;
  lastClack = t;
  // Each card has its own pitch and each slap is a little higher than the last, so it is never one sample repeated.
  const rate = (0.92 + ((seed % 1000) / 1000) * 0.3) * 1.06 ** index;
  playFxSound(index % 2 === 0 ? SLAP_A : SLAP_B, { gain: c.clackGain * gain, rate, pitchVar: 0.03, bus: 'combat' });
}

/** How many times a card hit this hard slaps: a tap once, a massive blow four times. */
const slapsFor = (strength: number): number => (strength < 0.47 ? 1 : strength < 0.6 ? 2 : strength < 0.73 ? 3 : 4);

/** THE BOARD KICK: every card jolts along the blow and springs back. One short additive transform, never a freeze. */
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
 *   small    the card ticks and slaps once;
 *   medium   + a topple, and dust as it slams back down;
 *   large    + the aftershock, a flash, stone chips, the board kicked along the blow, a thump and a crash;
 *   massive  + a ground slam under the card as it lands, the board shake, the heavy impact and a rumble
 *            (those four at most once per `massiveRestMs`, so a fight of nothing but massive hits still breathes).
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
  /** What the board kick moves: every card on the board (read once, when a large hit lands). Cards, never the rows: a
   *  transformed row becomes its own stacking context and breaks the units' draw order across the two boards. */
  rows?: () => Element[];
  /** A card's slot centre (screen px), for the dust as it slams back down. */
  slotOf?: (uid: string) => { cx: number; cy: number } | null;
}): void {
  const { centre, tier } = plan;
  const sized = tier === 'medium' || tier === 'large' || tier === 'massive';
  // Decided when the hit is planned, so the slam-down a moment later agrees with the impact.
  let full = false;
  if (tier === 'massive' && o.extras) {
    const t = now();
    full = t - lastMassive >= getHitClatterConfig().massiveRestMs;
    if (full) lastMassive = t;
  }
  const play = (h: ClatterHit, loud: boolean): void => {
    const el = o.findEl(h.uid);
    if (!el) return;
    playClatter(el, o.slotH, h.input, {
      delayMs: o.baseDelayMs + h.delayMs, speed: o.speed,
      ...(loud ? {
        maxSlaps: slapsFor(h.input.strength),
        onSlap: (gain: number, index: number) => {
          clack(gain, index, h.input.seed);
          // The first slap is the card SLAMMING back onto the table: dust under it, and under a massive hit the ground slam.
          if (index !== 0 || !sized) return;
          const c = getHitClatterConfig();
          const slot = o.slotOf?.(h.uid);
          if (!slot) return;
          const at = { x: slot.cx, y: slot.cy };
          // The dust is card-shaped (it billows out from under the card and keeps clear of the card's own face), so it sizes to
          // the card, like every other landing: the hit's weight shows in how much dust kicks up, not in a smaller puff.
          if (c.puffScale > 0) playDef('landing-dust', { source: at, target: at }, { scale: cardFxScale(toScreen((el as HTMLElement).offsetWidth)) * c.puffScale, intensity: tier === 'massive' ? 1.5 : tier === 'large' ? 1.2 : 0.9, uids: { source: h.uid, target: h.uid } });
          // A massive hit's own mark: the ground slam under the piece as it lands (smaller while the big one rests).
          if (tier === 'massive' && h.uid === plan.topUid && c.slamScale > 0) playDef('ground-slam', { source: at, target: at, cursor: at }, { scale: (full ? 2.1 : 1.1) * c.slamScale, uids: { source: h.uid, target: h.uid } });
        },
      } : {}),
    });
  };
  plan.hits.forEach((h) => play(h, o.extras));
  if (!o.extras) return;
  plan.aftershock.forEach((h) => play(h, false));
  if (!centre || !sized) return;
  const top = plan.hits.find((h) => h.uid === plan.topUid);
  afterClatter(o.baseDelayMs, o.speed, () => {
    const c = getHitClatterConfig();
    const strength = top?.input.strength ?? 0.5;
    const at = { x: centre.x, y: centre.y };
    const speed = o.speed() > 0 ? o.speed() : 1;
    const sound = (clip: string, gain: number, delayMs: number, rate = 1): void => {
      if (gain > 0) playFxSound(clip, { gain, rate, delayMs: delayMs / speed, bus: 'combat' });
    };
    if (tier === 'medium') { sound(TOPPLE, c.knockGain, 10, 0.9); return; }
    // A short flash, gone before the card has finished being thrown back.
    if (c.flashAlpha > 0) {
      pixiFx.flashBloom(at.x, at.y, { flashSize: toScreen(o.slotH) * (0.55 + 0.5 * strength), flashMs: 60, flashAlpha: c.flashAlpha * strength, colorGlow: '#fff1cf', blend: 'add' });
    }
    if (c.kickPx > 0 && top) kickRows(o.rows?.() ?? [], top.input.dir, c.kickPx * strength * (full ? 1.5 : 1), c.kickMs / speed);
    if (c.slamScale > 0) playDef('ancient-slam-sparks', { source: at, target: at, cursor: at }, { scale: (full ? 0.95 : 0.6) * c.slamScale, intensity: full ? 1 : 0.5, recolor: CHIP_COLOURS, uids: { source: plan.topUid, target: plan.topUid } });
    if (!full) {
      sound(THUMP, c.knockGain, 0);
      sound(CRASH, c.crashGain * 0.9, 40, 0.9);
      return;
    }
    if (c.shakeOn) o.onShake();
    sound(THUD, c.thudGain, 15);
    sound(CRASH, c.crashGain * 1.1, 60, 0.8);
    sound(RUMBLE, c.crashGain * 0.6, 150);
  });
}
