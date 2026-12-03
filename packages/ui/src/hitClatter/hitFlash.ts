import { prefersReducedMotion } from '../heroAttack/easing';
import { combatHeld } from '../combatHold';
import { stageHost, toStage } from '../stage';
import { getHitClatterConfig } from './hitClatterConfig';
import { hitWeight, punchDivisor } from './hitWeight';

/**
 * THE CONTACT FLASH (R-HIT-OOMPH-01, owner 2026-12-02): the struck card goes white for a frame or two the instant it is
 * hit, brighter for a bigger hit. A STATIC white ellipse inset into the card's oval portrait, laid over
 * the card, whose OPACITY alone animates: compositor-only, no paint per frame. A few boxes are made once and reused.
 * Above the board, under the FX canvas (z 109 against `.pixifx` 110), so the sparks still read over it.
 */
const POOL = 4;
/** How far the ellipse sits inside the card's box, each side (share of its width / height). */
const INSET_X = 0.12;
const INSET_Y = 0.1;
const pool: { el: HTMLElement; anim: Animation | null }[] = [];
let next = 0;

function box(): { el: HTMLElement; anim: Animation | null } | null {
  if (typeof document === 'undefined') return null;
  if (pool.length < POOL) {
    const el = document.createElement('div');
    el.className = 'hitflash';
    el.setAttribute('aria-hidden', 'true');
    stageHost().appendChild(el);
    pool.push({ el, anim: null });
  }
  const b = pool[next % pool.length]!;
  next++;
  return b;
}

/** The flash's peak opacity for a hit of `amount` (0 when there is no damage: a Ward took it). */
export function hitFlashAlpha(amount: number): number {
  if (!(amount > 0)) return 0;
  const c = getHitClatterConfig();
  return c.hitFlashMin + (c.hitFlashMax - c.hitFlashMin) * hitWeight(amount);
}

/** Flash the card at screen rect `r`, hit for `amount`. */
export function flashStruckCard(r: { left: number; top: number; width: number; height: number }, amount: number, speed: number): void {
  const alpha = hitFlashAlpha(amount);
  if (alpha <= 0 || r.width < 1 || combatHeld() || prefersReducedMotion()) return;
  const b = box();
  if (!b || typeof b.el.animate !== 'function') return;
  // A combat card is an OVAL portrait in its frame, so the flash is an ellipse inset into it (gentle pass 2026-12-02: the
  // first pass's rounded rectangle lit the corners outside the frame for a frame, which read as a white box).
  const w = toStage(r.width) * (1 - 2 * INSET_X), h = toStage(r.height) * (1 - 2 * INSET_Y);
  const st = b.el.style;
  st.left = `${toStage(r.left + r.width * INSET_X)}px`;
  st.top = `${toStage(r.top + r.height * INSET_Y)}px`;
  st.width = `${w}px`;
  st.height = `${h}px`;
  try { b.anim?.cancel(); } catch { /* finished */ }
  const ms = Math.max(16, getHitClatterConfig().hitFlashMs / punchDivisor(speed));
  b.anim = b.el.animate([{ opacity: alpha }, { opacity: alpha, offset: 0.4 }, { opacity: 0 }], { duration: ms, easing: 'linear' });
}
