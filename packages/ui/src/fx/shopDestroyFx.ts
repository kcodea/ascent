/**
 * THE SHOP DESTROY (owner ask 2026-12-04, R-SHOP-DESTROY-FX-01): "make a destroy animation for things that destroy a
 * friendly minion in shop phase. it needs to be clean, simple, but be obvious that it destroyed the unit. right now
 * they kinda just go away."
 *
 * WHY THEY WENT AWAY. Every Shop death reaches the UI as a `shopDeathFx` `death` cue, read in `RowFlip`'s layout
 * effect in the commit where the body has ALREADY left the board. The authored `death-dissolve` was anchored with
 * `anchorsForUnits(null, uid)`, which looks the uid up in the live DOM, found nothing, and returned null: the smoke
 * never played, and the card was simply absent from the next frame.
 *
 * WHAT PLAYS NOW. The body's last DOM node (cached by `RowFlip` every render, before it unmounts) is cloned into a
 * GHOST at its old slot, in the same layout effect, so there is never a frame without it. The ghost plays COMBAT'S
 * death (owner rule: Shop and combat effects feel the same), with the Shop's one missing piece in front of it:
 *
 *   1. STRUCK (0 to `struckMs`): combat's hit dip (`@keyframes struck`), the anticipation a fight gets from its
 *      killing blow. The Shop has no blow, so the dip is it.
 *   2. POP (`popMs`): combat's `dyingpop`, flash bright, swell, then shrink, drop and grey out. The authored
 *      `death-dissolve` smoke plays under it, now anchored on the remembered rect.
 *   An Echo body has no pop and no smoke: it takes the dip, then stands whole until its purple skull draws it in (`pull`,
 *   `echoSkull/`, R-FX-ECHO-SKULL-01), as in combat. A RISING body fades in place (combat's `dying rising`): it is coming straight back.
 *
 * The survivors close the gap with the row's ordinary commit slide (held `shiftDelayMs` first), as before.
 *
 * Presentation only: the run state has already committed when this starts. One Web Animation per ghost, transform
 * and opacity (plus the one-shot filter flash `dyingpop` already uses in combat), nothing loops, no layout reads (the
 * box is the cached one). The ghost is removed on finish, and `clearShopDestroyGhosts` drops every live one at once
 * (the Shop unmounting, a phase flip), so a skip reaches the same final screen. Reduced motion: one short fade.
 */

import { DESTROY_BEAT, destroyWindowMs } from '../choreographer/destroyBeat';
import { shopFxLater } from './shopFxQueue';
import { shopActionEpoch } from './actionPressure';
import { onShopHurry } from './shopHurry';
import { fallLeadMs } from '../freeFall';

/** Timings, in ms. `struckMs` + `popMs` is the whole beat; the smoke tail runs a little past it. */
export const SHOP_DESTROY_FX = {
  /** Combat's hit dip, the anticipation. Same shape as `@keyframes struck` (a dip to 94% at 45%). */
  struckMs: 140,
  /** Combat's `dyingpop` / `dyingfade` length (`--death-dur` at 1x). */
  popMs: 320,
  /** An Echo body stands this long at most: its skull has drawn it in by then (R-FX-ECHO-SKULL-01). */
  pullMs: 620,
  /** Reduced motion: one plain fade. */
  reducedMs: 220,
} as const;

/** `pop` = combat's death pop; `pull` = an Echo body, drawn into its skull; `fade` = a Rising body (its re-form is the drama). */
export type ShopDestroyVariant = 'pop' | 'pull' | 'fade';

/** The cue shape this module reads (a subset of `ShopDeathFx`, so the UI need not import the sim type). */
export interface ShopDestroyCue { kind: string; uid: string; rise?: boolean }

export interface ShopDestroyPlan {
  uid: string;
  variant: ShopDestroyVariant;
  /** Play the authored `death-dissolve` smoke under it: a plain death only (an Echo body has its skull). */
  smoke: boolean;
}

/**
 * PURE: which bodies get a destroy ghost this action, and how. One per `death` cue (deduped by uid, in cue order).
 * A body that will Rise fades; one with an `echo` cue in the batch is drawn into its skull; every other body pops, with the smoke. `echo` and
 * `rise` cues never make a ghost of their own (an Echo on a body that stays, a risen body arriving).
 */
export function planShopDestroys(cues: readonly ShopDestroyCue[]): ShopDestroyPlan[] {
  const echoed = new Set(cues.filter((c) => c.kind === 'echo').map((c) => c.uid));
  const out: ShopDestroyPlan[] = [];
  const seen = new Set<string>();
  for (const c of cues) {
    if (c.kind !== 'death' || seen.has(c.uid)) continue;
    seen.add(c.uid);
    out.push({ uid: c.uid, variant: c.rise ? 'fade' : echoed.has(c.uid) ? 'pull' : 'pop', smoke: !c.rise && !echoed.has(c.uid) });
  }
  return out;
}

/** Where a body stood, read in the same pass that measures every board card (`RowFlip`'s refresh): no extra
 *  layout work. `left/top/width/height` are OFFSET coordinates inside `host`, so the ghost sits exactly where the
 *  card did even when the stage is scaled. */
export interface ShopDestroyBox {
  el: HTMLElement;
  host: Element;
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface ShopDestroyOptions {
  reduced?: boolean;
  /** Rapid Shop input (R-PERF-APM-01): skip the anticipation, pop at once. */
  rapid?: boolean;
}

/**
 * THE DESTROY BEAT, Shop half (owner 2026-12-04: "it overlaps with summons etc, where it probably needs a quick beat and
 * little sound effect"; `choreographer/destroyBeat.ts`). How long a Shop action's other presentation waits for its
 * destroys: `count` ghosts, `DESTROY_BEAT.staggerMs` apart, each reserving `DESTROY_BEAT.beatMs` (reduced motion: its
 * plain fade). Rapid input reserves nothing: under it only the newest action is presented in full (R-PERF-APM-01).
 */
export function shopDestroyBeatMs(count: number, opts: ShopDestroyOptions = {}): number {
  if (count <= 0 || opts.rapid) return 0;
  if (opts.reduced) return (count - 1) * DESTROY_BEAT.staggerMs + SHOP_DESTROY_FX.reducedMs;
  return destroyWindowMs(count);
}

/**
 * The window's end, as a clock the action's other watchers read in the same commit (`shopDestroyBeatRemainingMs`):
 * the arrival dust, the buff wave and its withheld numbers start when it ends. Set by `RowFlip`'s cue layout effect,
 * which runs before every watcher that reads it (a child's layout effects run before its parent's, and every passive
 * effect after them). One number, not a queue: a later action's window replaces it.
 */
let beatEndsAt = 0, beatSetAt = 0, beatEpoch = 0;
onShopHurry((ms, mine) => { if (mine(beatEpoch, beatSetAt)) beatEndsAt = Math.max(nowMs(), beatEndsAt - ms); });
const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());
export function startShopDestroyBeat(ms: number): void {
  beatSetAt = nowMs(); beatEpoch = shopActionEpoch();
  beatEndsAt = ms > 0 ? beatSetAt + ms : 0;
}
/** How much of the current destroy window is left (0 when none is running). */
export function shopDestroyBeatRemainingMs(): number {
  // …and the fall of the minion whose play this is (R-PLAY-FREE-FALL-01): nothing it causes shows before it lands.
  return Math.max(0, beatEndsAt - nowMs(), fallLeadMs());
}

/** PURE: the ghost's keyframes and total length for one variant. Exported for the test. */
export function shopDestroyKeyframes(variant: ShopDestroyVariant, opts: ShopDestroyOptions = {}): { frames: Keyframe[]; ms: number } {
  const { struckMs, popMs, reducedMs } = SHOP_DESTROY_FX;
  if (opts.reduced) return { frames: [{ opacity: 1 }, { opacity: 0 }], ms: reducedMs };
  const lead = opts.rapid ? 0 : struckMs;
  const ms = lead + popMs;
  const at = (t: number): number => t / ms;
  const frames: Keyframe[] = [];
  if (lead > 0) {
    frames.push(
      { offset: 0, transform: 'none', opacity: 1, easing: 'ease-out' },
      { offset: at(lead * 0.45), transform: 'translateY(5px) scale(0.94)', opacity: 1, easing: 'ease-in' },
    );
  }
  if (variant === 'fade') {
    frames.push(
      { offset: at(lead), transform: 'none', opacity: 1, easing: 'ease' },
      { offset: 1, transform: 'none', opacity: 0 },
    );
    return { frames, ms };
  }
  if (variant === 'pull') {
    // Whole until its Echo skull takes it (`echoSkull/` hides it then); the fade is for a skull that could not.
    const whole = SHOP_DESTROY_FX.pullMs;
    frames.push(
      { offset: at(lead) * (ms / whole), transform: 'none', opacity: 1 },
      { offset: 0.85, transform: 'none', opacity: 1, easing: 'ease' },
      { offset: 1, transform: 'none', opacity: 0 },
    );
    if (lead > 0) frames[1]!.offset = (lead * 0.45) / whole;
    return { frames, ms: whole };
  }
  // Combat's `dyingpop`, the same three stops, rescaled into the pop window.
  frames.push(
    { offset: at(lead), transform: 'none', opacity: 1, filter: 'none', easing: 'ease' },
    { offset: at(lead + popMs * 0.28), transform: 'scale(1.1) rotate(-2deg)', opacity: 1, filter: 'brightness(1.5) saturate(0.5)', easing: 'ease' },
    { offset: 1, transform: 'scale(0.5) translateY(14px) rotate(4deg)', opacity: 0, filter: 'grayscale(1) brightness(0.65)' },
  );
  return { frames, ms };
}

interface GhostEntry { uid: string; ghost: HTMLElement; anim: Animation | null; timer: ReturnType<typeof setTimeout> }
const live = new Set<GhostEntry>();
function dropGhost(e: GhostEntry): void {
  clearTimeout(e.timer);
  e.anim?.cancel();
  e.ghost.remove();
  live.delete(e);
}
/** uid → when its ghost started: a body is destroyed once, so a second cue for it (the End of Turn beat, then the
 *  commit's legacy stamp) must not play it twice. */
const played = new Map<string, number>();
const DEDUPE_MS = 3000;

/** Classes a live card may carry that must not ride into the ghost (a drag, a pending pop, a selection). */
const STRIP = ['deal', 'popin', 'popdelay', 'dragsrc', 'sel', 'selected', 'hovered', 'targetable', 'cardbuff'];

/**
 * Spawn the ghost for one destroyed body and play it. Returns the beat's length in ms (0 when nothing played).
 * Call it in the commit where the body leaves (a layout effect), so the ghost is in the first frame without it.
 */
export interface ShopDestroyPlay extends ShopDestroyOptions {
  /** Start this many ms late (the second of two destroys in one action), holding the card's first frame. */
  delayMs?: number;
  /** Called as the ghost starts: its sound. */
  onStart?: () => void;
}

export function playShopDestroyGhost(uid: string, box: ShopDestroyBox, variant: ShopDestroyVariant, play: ShopDestroyPlay = {}): number {
  const opts: ShopDestroyOptions = { reduced: play.reduced, rapid: play.rapid };
  if (typeof document === 'undefined') return 0;
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const prev = played.get(uid);
  if (prev !== undefined && now - prev < DEDUPE_MS) return 0;
  for (const [u, t] of played) if (now - t >= DEDUPE_MS) played.delete(u);
  if (!box.host.isConnected || box.width <= 0 || box.height <= 0) return 0;
  played.set(uid, now);
  const g = box.el.cloneNode(true) as HTMLElement;
  g.removeAttribute('data-uid');
  g.removeAttribute('id');
  g.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  g.querySelectorAll('[data-uid]').forEach((n) => n.removeAttribute('data-uid'));
  g.classList.remove(...STRIP);
  g.classList.add('shopdestroy-ghost');
  g.dataset.leaves = variant;
  g.setAttribute('aria-hidden', 'true');
  const s = g.style;
  s.removeProperty('animation');
  s.removeProperty('translate');
  s.removeProperty('transition');
  s.position = 'absolute';
  s.left = `${box.left}px`;
  s.top = `${box.top}px`;
  s.width = `${box.width}px`;
  s.height = `${box.height}px`;
  s.margin = '0';
  s.pointerEvents = 'none';
  box.host.appendChild(g);
  const { frames, ms } = shopDestroyKeyframes(variant, opts);
  const delay = Math.max(0, play.delayMs ?? 0);
  const entry: GhostEntry = { uid, ghost: g, anim: null, timer: setTimeout(() => dropGhost(entry), delay + ms + 80) };
  if (typeof g.animate === 'function') {
    // A staggered ghost holds its first frame (the card as it stood) through its delay: `fill: both`.
    entry.anim = g.animate(frames, { duration: ms, delay, fill: 'both' });
    entry.anim.onfinish = () => dropGhost(entry);
  }
  live.add(entry);
  // Its sound rings as it starts (once per ghost, staggered with it). A paced step, so rapid input can drop it.
  if (play.onStart) { if (delay > 0) shopFxLater(play.onStart, delay); else play.onStart(); }
  return delay + ms;
}

/** The ghost standing in for this body right now: the last picture of the card there is (Sylus's Echo Again copies it). */
export function shopDestroyGhostOf(uid: string): HTMLElement | null {
  for (const e of live) if (e.uid === uid) return e.ghost;
  return null;
}

/** Drop every live ghost at once: the Shop unmounting or the phase flipping. Same final screen, no tail. */
export function clearShopDestroyGhosts(): void {
  for (const e of [...live]) dropGhost(e);
  beatEndsAt = 0;
}

/** Test hook: forget which uids already played. */
export function resetShopDestroyFxForTest(): void {
  clearShopDestroyGhosts();
  played.clear();
}

/** Live ghost count (the capture rig and the test read it). */
export function liveShopDestroyGhosts(): number {
  return live.size;
}
