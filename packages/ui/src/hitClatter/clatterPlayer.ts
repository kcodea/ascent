import { pixiFx } from '../pixiFx';
import { combatHeld } from '../combatHold';
import { onCombatHardStop } from '../combatHardStop';
import { prefersReducedMotion } from '../heroAttack/easing';
import { REST_POSE, clatterLandings, clatterLengthMs, clatterPose, clatterSlaps, type ClatterInput, type ClatterPose } from './clatterPose';
import { getHitClatterConfig } from './hitClatterConfig';

/**
 * PLAYS A CLATTER on a combat unit's inner `.card` (the `.unit` wrapper is GSAP's: the lunge and the shove). A paused,
 * ADDITIVE, transform-only Web Animation whose playhead the FX clock writes, the way `questFx.ts` moves a card, so it
 * layers on whatever the card is already doing (a death, a buff pulse, the lunge around it), races with a Skip, and
 * never writes an inline style: cancelling it IS the restore.
 */
const FRAME = 1000 / 60;
/** A card hit again while ringing adds a second clatter; past this many the oldest is dropped. */
const MAX_PER_CARD = 2;

const css = (p: ClatterPose, perspective: number, alongY: boolean): string =>
  `perspective(${perspective}px) translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) rotateX(${p.rx.toFixed(2)}deg) `
  + `rotateY(${p.ry.toFixed(2)}deg) rotate(${p.rz.toFixed(2)}deg) scale(${(p.scale * (alongY ? 1 - (p.stretch - 1) * 0.55 : p.stretch)).toFixed(4)}, ${(p.scale * (alongY ? p.stretch : 1 - (p.stretch - 1) * 0.55)).toFixed(4)})`;

/** `h` is the card's height in stage px. */
export function clatterKeyframes(h: number, input: ClatterInput): Keyframe[] {
  const end = clatterLengthMs(input.strength);
  const { perspective } = getHitClatterConfig();
  const pose: ClatterPose = { ...REST_POSE };
  const alongY = Math.abs(input.dir.y) >= Math.abs(input.dir.x); // the smear runs along the blow
  const lands = clatterLandings(input);
  const frames: Keyframe[] = [];
  for (let t = 0; t < end; t += FRAME) frames.push({ offset: t / end, transform: css(clatterPose(t, h, input, pose, lands), perspective, alongY) });
  frames.push({ offset: 1, transform: css(clatterPose(end, h, input, pose, lands), perspective, alongY) });
  return frames;
}

interface Clatter { card: HTMLElement; h: number; input: ClatterInput; speed: () => number; wait: number; t: number; length: number; anim: Animation | null; slaps: { t: number; gain: number; index: number }[]; onSlap: ((gain: number, index: number) => void) | null }
const live: Clatter[] = [];
/** Work waiting on the same clock (the massive hit's ring, shake and thud). */
const waiting: { ms: number; speed: () => number; fn: () => void }[] = [];
let stopClock: (() => void) | null = null;

function drop(c: Clatter): void {
  const i = live.indexOf(c);
  if (i >= 0) live.splice(i, 1);
  try { c.anim?.cancel(); } catch { /* gone with its element */ }
  rest();
}

function rest(): void {
  if (live.length === 0 && waiting.length === 0) { stopClock?.(); stopClock = null; }
}

function begin(c: Clatter): void {
  const ringing = live.filter((o) => o !== c && o.card === c.card && o.anim);
  while (ringing.length >= MAX_PER_CARD) drop(ringing.shift()!);
  c.anim = c.card.animate(clatterKeyframes(c.h, c.input), { duration: c.length, composite: 'add', fill: 'none' });
  c.anim.pause();
}

function tick(dtMs: number): void {
  const race = pixiFx.getTimeScale();
  // The live speed already includes a Skip's race, and so does the FX clock: count it once.
  const step = (speed: number): number => dtMs * (Number.isFinite(speed) && speed > 0 ? speed : 1) / (race > 1 ? race : 1);
  for (const w of [...waiting]) {
    w.ms -= step(w.speed());
    if (w.ms > 0) continue;
    waiting.splice(waiting.indexOf(w), 1);
    w.fn();
  }
  for (const c of [...live]) {
    if (!live.includes(c)) continue; // dropped by an earlier one starting this frame
    if (!c.card.isConnected) { drop(c); continue; }
    let dt = step(c.speed());
    if (!c.anim) {
      c.wait -= dt;
      if (c.wait > 0) continue;
      dt = -c.wait;
      begin(c);
    }
    c.t += dt;
    // The card just slapped flat (a racing clock that crossed several sounds only the last).
    let slap: { gain: number; index: number } | null = null;
    while (c.slaps.length > 0 && c.slaps[0]!.t <= c.t) slap = c.slaps.shift()!;
    if (slap && c.t < c.length) c.onSlap?.(slap.gain, slap.index);
    if (c.t >= c.length) drop(c);
    else c.anim!.currentTime = c.t;
  }
  rest();
}

export function playClatter(unit: Element | null, h: number, input: ClatterInput, opts: { delayMs?: number; speed: () => number; onSlap?: (gain: number, index: number) => void; maxSlaps?: number }): void {
  if (!unit || input.strength <= 0 || combatHeld() || prefersReducedMotion()) return;
  const card = unit.querySelector<HTMLElement>('.card');
  if (!card || typeof card.animate !== 'function') return;
  const c: Clatter = {
    card, h, input, speed: opts.speed, wait: Math.max(0, opts.delayMs ?? 0), t: 0, length: clatterLengthMs(input.strength), anim: null,
    slaps: opts.onSlap ? clatterSlaps(input, opts.maxSlaps).map((s, index) => ({ ...s, index })) : [], onSlap: opts.onSlap ?? null,
  };
  live.push(c);
  if (c.wait <= 0) begin(c);
  stopClock ??= pixiFx.addUpdater(tick);
}

/** `fn` after `ms` (1x) on the same clock; now when there is no wait. A cancel drops it. */
export function afterClatter(ms: number, speed: () => number, fn: () => void): void {
  if (combatHeld()) return;
  if (ms <= 0) { fn(); return; }
  waiting.push({ ms, speed, fn });
  stopClock ??= pixiFx.addUpdater(tick);
}

/** Every card back to rest, delayed ones never start (a seek, a reset, the replay's unmount). */
export function cancelClatters(): void {
  waiting.length = 0;
  for (const c of [...live]) drop(c);
  rest();
}
/** How many are live or waiting (tests). */
export const clattersLive = (): number => live.length;

// End Combat / Return to Shop (R-COMBAT-HARDSTOP-01).
onCombatHardStop(cancelClatters);
