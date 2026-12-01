import { pixiFx } from '../pixiFx';
import { combatHeld } from '../combatHold';
import { onCombatHardStop } from '../combatHardStop';
import { prefersReducedMotion } from '../heroAttack/easing';
import { clatterLengthMs, clatterPose, type ClatterInput, type ClatterPose } from './clatterPose';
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

const css = (p: ClatterPose, perspective: number): string =>
  `perspective(${perspective}px) translate(${p.x.toFixed(2)}px, ${p.y.toFixed(2)}px) rotateX(${p.rx.toFixed(2)}deg) `
  + `rotateY(${p.ry.toFixed(2)}deg) rotate(${p.rz.toFixed(2)}deg) scale(${p.scale.toFixed(4)})`;

/** `h` is the card's height in stage px. */
export function clatterKeyframes(h: number, input: ClatterInput): Keyframe[] {
  const end = clatterLengthMs(input.strength);
  const { perspective } = getHitClatterConfig();
  const pose: ClatterPose = { x: 0, y: 0, rx: 0, ry: 0, rz: 0, scale: 1 };
  const frames: Keyframe[] = [];
  for (let t = 0; t < end; t += FRAME) frames.push({ offset: t / end, transform: css(clatterPose(t, h, input, pose), perspective), easing: 'linear' });
  frames.push({ offset: 1, transform: css(clatterPose(end, h, input, pose), perspective), easing: 'linear' });
  return frames;
}

interface Clatter { card: HTMLElement; h: number; input: ClatterInput; speed: () => number; wait: number; t: number; length: number; anim: Animation | null }
const live: Clatter[] = [];
let stopClock: (() => void) | null = null;

function drop(c: Clatter): void {
  const i = live.indexOf(c);
  if (i >= 0) live.splice(i, 1);
  try { c.anim?.cancel(); } catch { /* gone with its element */ }
  if (live.length === 0) { stopClock?.(); stopClock = null; }
}

function begin(c: Clatter): void {
  const ringing = live.filter((o) => o !== c && o.card === c.card && o.anim);
  while (ringing.length >= MAX_PER_CARD) drop(ringing.shift()!);
  c.anim = c.card.animate(clatterKeyframes(c.h, c.input), { duration: c.length, composite: 'add', fill: 'none' });
  c.anim.pause();
}

function tick(dtMs: number): void {
  const race = pixiFx.getTimeScale();
  for (const c of [...live]) {
    if (!live.includes(c)) continue; // dropped by an earlier one starting this frame
    if (!c.card.isConnected) { drop(c); continue; }
    // The live speed already includes a Skip's race, and so does the FX clock: count it once.
    const speed = c.speed();
    let dt = dtMs * (Number.isFinite(speed) && speed > 0 ? speed : 1) / (race > 1 ? race : 1);
    if (!c.anim) {
      c.wait -= dt;
      if (c.wait > 0) continue;
      dt = -c.wait;
      begin(c);
    }
    c.t += dt;
    if (c.t >= c.length) drop(c);
    else c.anim!.currentTime = c.t;
  }
}

export function playClatter(unit: Element | null, h: number, input: ClatterInput, opts: { delayMs?: number; speed: () => number }): void {
  if (!unit || input.strength <= 0 || combatHeld() || prefersReducedMotion()) return;
  const card = unit.querySelector<HTMLElement>('.card');
  if (!card || typeof card.animate !== 'function') return;
  const c: Clatter = {
    card, h, input, speed: opts.speed, wait: Math.max(0, opts.delayMs ?? 0), t: 0, length: clatterLengthMs(input.strength), anim: null,
  };
  live.push(c);
  if (c.wait <= 0) begin(c);
  stopClock ??= pixiFx.addUpdater(tick);
}

/** Every card back to rest, delayed ones never start (a seek, a reset, the replay's unmount). */
export function cancelClatters(): void {
  for (const c of [...live]) drop(c);
}
/** How many are live or waiting (tests). */
export const clattersLive = (): number => live.length;

// End Combat / Return to Shop (R-COMBAT-HARDSTOP-01).
onCombatHardStop(cancelClatters);
