import { playDef } from '../../fx/playDef';

/**
 * IMMUNE WHILE ATTACKING — the blue-and-gold shield (owner 2026-10-18):
 *
 *   *"make an immune while attacking effect. this would apply to iggy and bounty bot as an example. they should gain
 *   a blue/gold shield when they wind up to attack that dissipates when they settle"*
 *
 * The engine stamps `immune: true` on an `attack` event whose swing its immunity covers (Bounty Bot / Immune Iggy's
 * per-combat charges, Mauron's always-on, a Bloodlust swing) — read off the SAME charge count the clash spends, so a
 * spent "Twice per combat" swing carries no flag and therefore no shield. The lunge timeline (`channels/lunge.ts`)
 * fires the three hooks below at its own anchors: the shield FORMS at the start of the wind-up, DEFLECTS at contact
 * (the blocked counterblow sparks off it), and DISSIPATES as the attacker settles home.
 *
 * The shield is a clear dome round the attacker (Mike's pick, 2026-12-28, R-FX-COMBAT-LOOKS-01: it bends what is behind it and never
 * hides the card). One `immune-shield-form` play follows the card through the whole swing and stands still until the settle lets it
 * go; each blow it turns aside sends one clear ripple off it.
 */

/** The shield each attacker's card wears now. `up`: it has not been let go. */
interface Shield { up: boolean; end: (() => void) | null }
const worn = new WeakMap<Element, Shield>();
/** A shield whose lunge was killed (a skip, a reset, a body that died mid-swing) never hears its settle: the
 *  watchdog lets it go once its timeline is no longer running. */
const WATCHDOG_MS = 500;

type Timelineish = { isActive(): boolean; paused(): boolean } | null | undefined;

/** The attacker's card (`findEl` resolves the `.unit` wrapper). */
function cardOf(el: Element): HTMLElement | null {
  if (typeof (el as HTMLElement).querySelector !== 'function') return null;
  if (el.classList?.contains('card')) return el as HTMLElement;
  return (el.querySelector('.card') as HTMLElement | null) ?? null;
}

function centreOf(el: Element): { x: number; y: number } | null {
  const r = el.getBoundingClientRect?.();
  return r && r.width > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
}

function uidOf(el: Element): string | null {
  return el.getAttribute?.('data-uid') ?? el.closest?.('[data-uid]')?.getAttribute('data-uid') ?? null;
}

/** WIND-UP: the shield forms around the attacker, at the combat speed. */
export function raiseImmuneShield(attacker: Element, speed = 1, timeline?: () => Timelineish): void {
  const card = cardOf(attacker), at = card && centreOf(card);
  if (!card) return;
  worn.get(card)?.end?.(); // a re-swing (Flurry) restarts clean
  const mine: Shield = { up: true, end: null };
  worn.set(card, mine);
  if (at) mine.end = playDef('immune-shield-form', { target: at }, { uids: { source: null, target: uidOf(attacker) }, speed: Math.max(0.1, speed), until: () => !mine.up });
  if (!timeline) return;
  const iv = setInterval(() => {
    const tl = mine.up ? timeline() : null;
    if (mine.up && tl && (tl.isActive() || tl.paused())) return;
    clearInterval(iv);
    mine.up = false;
  }, WATCHDOG_MS);
}

/** CONTACT: the blow the immunity blocks rings off the shield. */
export function deflectImmuneShield(attacker: Element, speed = 1): void {
  const card = cardOf(attacker), at = card && centreOf(card);
  if (card && at && worn.get(card)?.up) playDef('immune-shield-deflect', { target: at }, { uids: { source: null, target: uidOf(attacker) }, speed: Math.max(0.1, speed) });
}

/** SETTLE: the shield lets go as the attacker returns to its slot. */
export function dropImmuneShield(attacker: Element): void {
  const card = cardOf(attacker), mine = card && worn.get(card);
  if (mine) mine.up = false;
}

/** True while `attacker` wears the shield (tests + the DEV probe). */
export function hasImmuneShield(attacker: Element): boolean {
  const card = cardOf(attacker);
  return !!card && worn.get(card)?.up === true;
}
