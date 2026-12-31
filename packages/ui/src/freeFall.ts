import { useSyncExternalStore } from 'react';
import { shopActionEpoch, shopInputRapid } from './fx/actionPressure';
import { shopFxLater } from './fx/shopFxQueue';
import { hurryShop } from './fx/shopHurry';
import { forgetLandingSpots, noteLandingSpot } from './landingSpot';
import { formPace } from './cardForm/formConfig';
import { burnCopy, burnMs, type Clear } from './cardForm/formFx';
import { fallLandMs, fallMotion, getFallConfig, poseTransform, REF_W, sampleTimes } from './freeFallMotion';
import { rectToStage, toScreen, toStage } from './stage';
import { prefersReducedMotion } from './heroAttack/easing';

/**
 * FREE FALL: a minion played from the hand drops onto the board (R-PLAY-FREE-FALL-01, owner 2026-12-22: "create a
 * moment where we have an animation of that minion frame drop and free fall onto the board").
 *
 * The play itself counts the instant the card is let go. Only its PRESENTATION has a fall in it:
 *
 *   release     `armFall`: the plate burns away where it was let go (`cardForm/formFx.ts`) while the bare minion hangs and falls
 *   the commit  `startFall` (RowFlip, once the card is laid out in its slot): one baked transform animation on the real
 *               board card and one on its shadow. Nothing runs per frame but the light of the plate.
 *   touchdown   everything queued with `onTouchdown` runs on that frame: the landing dust, the thump, the voice
 *   on-play     `playMs` after release (its own clock, tuned apart from the landing): what the play set off, a Shout's burst,
 *               buffs, summons and offers, waits for it through `fallLeadMs`, `afterFall`, `onPlayed` and `useFallHold`
 *
 *   grab        `grabMs` after release (its own clock too): until then it cannot be hovered or picked up (`data-nograb`,
 *               styles.css). It can come before the landing: a minion picked up in the air is simply in the hand again.
 *               The grab itself sets off whatever its play is still waiting to do (`grabbed`).
 *
 * Every path ends in a landing: a play whose card never reaches the board, a cancelled animation and a missed commit
 * all land at once or on the backstop, so no sound, effect or offer can be lost with it.
 */

interface ScreenRect { left: number; top: number; width: number; height: number }

export interface HeldMinion {
  /** The held card's minion FRAME, screen px (its plate and text are not part of what lands). */
  frame: ScreenRect;
  /** Its `.card` box and its plate box, screen px. */
  card: ScreenRect;
  plate: ScreenRect | null;
  /** The held card itself: its plate and text are copied off it, so call `armFall` while it is still mounted. */
  el: HTMLElement | null;
  /** How much bigger than its settled held size it still is (`gripOf`). */
  grip?: number;
  /** The held card's own layout width, before its zoom. */
  width: number;
  /** The hand's velocity at release, screen px per ms. */
  vx: number; vy: number;
}

interface Fall {
  held: HeldMinion;
  rapid: boolean;
  waiting: (() => void)[];
  shell: HTMLElement | null;
  backstop: number;
}

/** Released and not down yet, by uid. */
const falls = new Map<string, Fall>();
/** WHAT A PLAY SETS OFF, by uid: when it starts, and what waits for it. Outlives the fall when it starts after the landing. */
interface OnPlay { at: number; since: number; epoch: number; rapid: boolean; waiting: (() => void)[]; again: (() => void)[]; timer: number }
const plays = new Map<string, OnPlay>();
/** Just dropped and not to be picked up yet, by uid: the timer that lets go of it. */
const locks = new Map<string, number>();
/** Told when a dropped minion is picked up while its plate's light still plays, by uid (`liftedOut`). */
const lifts = new Map<string, () => void>();
const watchers = new Set<() => void>();
const now = (): number => performance.now();
const tell = (): void => { for (const w of [...watchers]) w(); };

/** The minion's frame inside a card (its standard or Taunt frame), or the card box itself when it has neither. */
export function minionFrameRect(card: Element): DOMRect {
  const f = card.querySelector('.cframe-img:not(.cshadow), .tframe-img:not(.cshadow)')?.getBoundingClientRect();
  return f && f.width > 0 ? f : card.getBoundingClientRect();
}

/** How much bigger than its settled held size a dragged card is right now: 1 once its grab-shrink (`.dragshrink`) is over. */
export function gripOf(card: Element): number {
  const at = card.closest('.dragshrink'), m = at && /^matrix\(([\d.]+)/.exec(getComputedStyle(at).transform);
  return m ? Math.max(1, Number(m[1])) : 1;
}

/**
 * The held card without its minion: the plate, its tribe gem and its text, in the card's own classes so every plate look
 * draws as it did in the hand. Never carries the uid: nothing may find it as a card.
 */
function plateShell(card: HTMLElement): HTMLElement {
  const shell = card.cloneNode(true) as HTMLElement;
  for (const el of [shell, ...shell.querySelectorAll('[data-uid]')]) el.removeAttribute('data-uid');
  shell.querySelectorAll('.tierbadge, .handpad, .stepcounter, .alignarc').forEach((el) => el.remove());
  shell.querySelector('.archbox')?.replaceChildren(); // the minion itself; its box stays, so the text keeps its place
  shell.classList.remove('popin', 'popdelay');
  shell.setAttribute('aria-hidden', 'true');
  return shell;
}

/** THE DROP'S SWITCH. Off from 2026-12-23 (Kevin), back on from 2026-12-29 (Mike). Off, `armFall` refuses every play, so a minion
 *  slides into its slot and all it does starts at once, as before the drop. The Free Fall tuner can flip it for one session. */
const FREE_FALL_ON = true;
let fallOn = FREE_FALL_ON;
/** The fast drop (no hang, no plate effect, `rapidMs`, when plays come quickly). Off since 2026-12-29, Mike: "just toggle it off". */
const FAST_DROP_ON = false;
let fastDropOn: boolean = FAST_DROP_ON;
export function setFastDrop(on: boolean): void { fastDropOn = on; }
/** How fast it plays: 1, unless a DEV panel slows it down to be looked at. */
const fallRate = (): number => getFallConfig().speed * formPace();
export const freeFallOn = (): boolean => fallOn;
export function setFreeFallOn(on: boolean): void { fallOn = on; }

/**
 * A minion was let go over the board: from here until it lands it is falling. Call BEFORE the play is dispatched (its
 * sounds and effects ask on the way through). False = no fall (reduced motion, or a browser without Web Animations);
 * the play then lands the plain way, at once.
 */
export function armFall(uid: string, held: HeldMinion): boolean {
  if (!fallOn) return false;
  if (typeof document === 'undefined' || typeof Element.prototype.animate !== 'function' || prefersReducedMotion() || held.frame.width <= 0) return false;
  land(uid);
  setOff(uid);
  const rapid = fastDropOn && shopInputRapid();
  const landsIn = fallLandMs(rapid) / fallRate();
  falls.set(uid, {
    held, rapid, waiting: [],
    shell: !rapid && held.plate && held.el ? plateShell(held.el) : null,
    backstop: window.setTimeout(() => land(uid), landsIn + 400),
  });
  const play: OnPlay = { at: 0, since: now(), epoch: shopActionEpoch(), rapid, waiting: [], again: [], timer: 0 };
  plays.set(uid, play);
  if (import.meta.env?.DEV) lastPlay = play;
  startPlayClock(uid);
  startGrabClock(uid);
  tell();
  return true;
}

/** Is this minion still in the air? */
export function isFalling(uid: string): boolean { return falls.has(uid); }

/** Run `fn` the moment `uid` lands: at once when it is not falling. */
export function onTouchdown(uid: string, fn: () => void): void {
  const f = falls.get(uid);
  if (f) f.waiting.push(fn); else fn();
}

/** (Re)start a play's clock: its effects start `playMs` from now, or with the landing in a fast drop. */
function startPlayClock(uid: string): void {
  const p = plays.get(uid);
  if (!p) return;
  const F = getFallConfig(), ms = (p.rapid ? fallLandMs(true) : F.playMs) / fallRate();
  window.clearTimeout(p.timer);
  p.at = now() + ms;
  p.timer = window.setTimeout(() => setOff(uid), ms);
}

/** (Re)start the wait before it can be picked up again: `grabMs` from now, or the landing in a fast drop. */
function startGrabClock(uid: string, card?: HTMLElement): void {
  const F = getFallConfig(), ms = (falls.get(uid)?.rapid ? fallLandMs(true) : F.grabMs) / fallRate();
  window.clearTimeout(locks.get(uid));
  if (ms <= 0) { letGrab(uid); return; }
  card?.setAttribute('data-nograb', '');
  locks.set(uid, window.setTimeout(() => letGrab(uid, card), ms));
}
function letGrab(uid: string, card?: HTMLElement): void {
  window.clearTimeout(locks.get(uid));
  locks.delete(uid);
  card?.removeAttribute('data-nograb');
}
/** Was it dropped too recently to be picked up again? */
export function isGrabLocked(uid: string): boolean { return locks.has(uid); }

/** Its moment has come: everything waiting on it runs, in the order it asked. */
function setOff(uid: string): void {
  const p = plays.get(uid);
  if (!p) return;
  plays.delete(uid);
  window.clearTimeout(p.timer);
  runAll(p.waiting);
  tell();
}

/** Run `fn` when what `uid`'s play sets off starts: at once when it was not just dropped. */
export function onPlayed(uid: string, fn: () => void): void {
  const p = plays.get(uid);
  if (p) p.waiting.push(fn); else fn();
}

/**
 * How long THIS action's effects still wait for the minion that caused them (`playMs` from its release; 0 = nothing was just
 * dropped, or something else was done since). In a fast drop (FAST_DROP_ON) nothing waits.
 */
export function fallLeadMs(): number {
  let ms = 0;
  for (const p of plays.values()) if (!p.rapid && shopActionEpoch() <= p.epoch + 1) ms = Math.max(ms, p.at - now());
  return ms;
}

/** Present part of this action once its minion's on-play moment comes (at once when none was just dropped). `again`: the DEV
 *  tuner's "Drop it again" shows it again. */
export function afterFall(fn: () => void, again = false): void {
  if (again && import.meta.env?.DEV) lastPlay?.again.push(fn);
  const ms = fallLeadMs();
  if (ms > 0) shopFxLater(fn, ms); else fn();
}

/** Hold an overlay until the on-play moment of the minion that opened it. Re-renders its caller only when `wanted` and the answer changes. */
export function useFallHold(wanted: boolean): boolean {
  return useSyncExternalStore((w) => { watchers.add(w); return () => { watchers.delete(w); }; }, () => wanted && plays.size > 0, () => false);
}

/** Down. Everything waiting on it runs, in the order it asked; one that throws never stops the next. */
function land(uid: string): void {
  const f = falls.get(uid);
  if (!f) return;
  falls.delete(uid);
  window.clearTimeout(f.backstop);
  if (import.meta.env?.DEV) last = { uid, fall: f };
  runAll(f.waiting);
  tell();
}
function runAll(fns: (() => void)[]): void {
  for (const fn of fns) { try { fn(); } catch (e) { console.warn('[free fall] a landing cue failed', e); } }
}

/** The last drop, kept in a DEV build only (`replayLastFall`). */
let last: { uid: string; fall: Fall } | null = null;
let lastPlay: OnPlay | null = null;

/** DEV tuner: the last drop again, from the same spot with the same throw, its landing dust, its sounds and its Shout included. */
export function replayLastFall(): boolean {
  const card = last && document.querySelector<HTMLElement>(`[data-zone="warband"] .row .card[data-uid="${last.uid}"]`);
  if (!last || !card || falls.size > 0) return false;
  const { uid, fall } = last, landsIn = fallLandMs(fall.rapid) / fallRate();
  falls.set(uid, { ...fall, shell: fall.shell?.cloneNode(true) as HTMLElement ?? null, backstop: window.setTimeout(() => land(uid), landsIn + 400) });
  if (lastPlay) { plays.set(uid, { ...lastPlay, epoch: -1, waiting: [...lastPlay.waiting, ...lastPlay.again], timer: 0 }); startPlayClock(uid); }
  return startFall(uid, card);
}

/** The play's card never reached the board (it was merged or destroyed in the same action): land it at once. */
export function abandonFall(uid: string): void { land(uid); setOff(uid); letGrab(uid); }

/** The minion the light of its plate stays clear of is somewhere else now. The light plays on to its end (Mike 2026-12-31: "this should always play
 *  in full no matter what comes after"), and closes over the gap it left. */
function liftedOut(uid: string): void { lifts.get(uid)?.(); }
/** How long it takes to close over it, ms. */
const CLOSE_MS = 140;

/**
 * It was picked up again. Whatever its play has not shown yet goes off NOW (owner 2026-12-30: "the effects should go off the
 * moment it is grabbed"): its landing sounds if it was still in the air, and its on-play effects, however long they had left.
 */
export function grabbed(uid: string): void {
  liftedOut(uid);
  land(uid);
  const p = plays.get(uid), left = p ? p.at - now() : 0;
  setOff(uid);
  if (p && !p.rapid) hurryShop(left, p.epoch + 1, p.since);
}

/** A soft oval: static paint, only ever moved, scaled and faded. */
const SHADOW = 'radial-gradient(closest-side, rgba(18,10,6,1) 34%, rgba(18,10,6,.9) 45%, rgba(18,10,6,.5) 58%, rgba(18,10,6,.14) 70%, transparent 82%)';

/** The slot a falling card will land in, screen px: its layout box, which no animation on it moves. */
export function restingRect(el: HTMLElement): DOMRect {
  const host = el.offsetParent;
  if (!el.hasAttribute('data-falling') || !host) return el.getBoundingClientRect();
  const h = host.getBoundingClientRect(), k = toStage(1) || 1;
  return new DOMRect(h.left + el.offsetLeft / k, h.top + el.offsetTop / k, el.offsetWidth / k, el.offsetHeight / k);
}

/**
 * Drop the armed minion into `card`, its real board card, already laid out in its slot. False when `uid` is not falling
 * (the caller slides it home instead).
 */
export function startFall(uid: string, card: HTMLElement): boolean {
  const f = falls.get(uid), row = card.offsetParent as HTMLElement | null;
  if (!f) return false;
  // The fall is its entrance: the mount pop ends here, or it would fade in over the first frames (see `buySlide.ts`).
  for (const a of card.getAnimations()) if (/^(cardpop|handpop)/.test((a as { animationName?: string }).animationName ?? '')) a.finish();
  const seatAt = card.getBoundingClientRect(), frameAt = minionFrameRect(card), seat = rectToStage(seatAt), seatFrame = rectToStage(frameAt);
  if (!row || seat.width <= 0) { abandonFall(uid); return true; }
  const rowBox = rectToStage(row.getBoundingClientRect());
  const heldFrame = rectToStage(f.held.frame), W = seat.width, scale = heldFrame.width / seatFrame.width;
  const mid = (r: ScreenRect): { x: number; y: number } => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  const a = mid(heldFrame), b = mid(seatFrame), s = mid(seat);
  // Frame centre to frame centre. The frame is not dead centre in the card, so its own offset scales with it.
  const x0 = a.x - s.x - (b.x - s.x) * scale, y0 = a.y - s.y - (b.y - s.y) * scale;
  const landMs = fallLandMs(f.rapid, (Math.hypot(x0, y0) * REF_W) / W);
  const at = fallMotion({ x: x0, y: y0, scale, vx: toStage(f.held.vx), vy: toStage(f.held.vy), cardW: W, rapid: f.rapid, grip: f.held.grip ?? 1 });
  const F = getFallConfig(), rate = fallRate();
  const paced = (a: Animation): Animation => { if (rate !== 1) a.playbackRate = rate; return a; };
  const poses = sampleTimes(landMs).map(at), end = landMs + F.pressMs;
  const body = poses.map((p) => ({ transform: poseTransform(p, W) }));

  /* THE LAYER: the shadow, the plate and its light, in the row itself so they sort under the falling minion and over
     its neighbours. `data-fallrow` lifts the row over the table for exactly as long as something falls. */
  const layer = document.createElement('div');
  layer.className = 'fall-layer';
  layer.setAttribute('aria-hidden', 'true');
  const box = (cls: string, l: number, t: number, w: number, h: number): HTMLElement => {
    const d = document.createElement('div');
    d.className = cls;
    d.style.cssText = `left:${l}px;top:${t}px;width:${w}px;height:${h}px`;
    layer.appendChild(d);
    return d;
  };
  const seatL = seat.left - rowBox.left, seatT = seat.top - rowBox.top, k = W / REF_W;
  const shadow = box('fall-shadow', seatL + W / 2 - 110 * k, seatT + seat.height / 2 - 130 * k, 220 * k, 260 * k);
  shadow.style.background = SHADOW;
  paced(shadow.animate(sampleTimes(landMs + 90).map((t) => {
    const p = at(t), far = F.shadow * k * p.z;
    const fade = t < landMs ? Math.min(1, t / 50) : Math.max(0, 1 - (t - landMs) / 90);
    return { offset: t / (landMs + 90), opacity: fade * (0.75 - 0.25 * p.z), transform: `translate(${p.x - far * 0.75}px, ${p.y + far * 0.8}px) scale(${1.18 - 0.18 * p.z})` };
  }), { duration: landMs + 90, fill: 'both' }));

  let lifted = false, liftedAt = -1;
  if (!f.rapid && f.held.plate) {
    const drift = box('fall-drift', 0, 0, 0, 0);
    const c = rectToStage(f.held.card), p = rectToStage(f.held.plate);
    let plate: HTMLElement | null = null;
    if (f.shell) {
      // Drawn at the held card's own zoom, like the drag card it was copied from, so it is as crisp and as big.
      plate = document.createElement('div');
      plate.className = 'fall-plate';
      const own = f.held.width || W, zoom = c.width / own;
      plate.style.cssText = `--ccw:${own}px;--cw:${own / 0.85}px;left:${(c.left - rowBox.left) / zoom}px;top:${(c.top - rowBox.top) / zoom}px;width:${own}px;height:${c.height / zoom}px;zoom:${zoom}`;
      plate.appendChild(f.shell);
      drift.appendChild(plate);
      // Its words and its blue "let go" glow go first, so no line of text hangs in the air.
      for (const el of f.shell.querySelectorAll<HTMLElement>('.drawer > :not(.plate-frame), .plate-tribe, .plateglow')) el.animate([{}, { opacity: 0 }], { duration: 70, easing: 'ease-in-out', fill: 'both' });
    }
    // It stays where it was let go and burns there, swelling about its own middle, while the minion drops out of it.
    drift.style.transformOrigin = `${p.left + p.width / 2 - rowBox.left}px ${p.top + p.height / 2 - rowBox.top}px`;
    // Its light is drawn over the table, so it stays out of the minion, wherever that is by now: three circles down its oval.
    const mx = b.x - s.x, my = b.y - s.y, clear = (ms: number): Clear[] => {
      if (lifted && liftedAt < 0) liftedAt = ms;
      const left = lifted ? 1 - (ms - liftedAt) / CLOSE_MS : 1;
      if (left <= 0) return [];
      const q = at(Math.min(ms * F.speed, end)), z = q.scale * W / 142, y = s.y + q.y + my * q.scale;
      return [-21, 0, 21].map((d) => ({ x: toScreen(s.x + q.x + mx * q.scale), y: toScreen(y + d * z), r: toScreen(86 * z * left) }));
    };
    const shell = f.shell;
    // On the next frame, once the page is laid out again: reading it now would do that work twice.
    if (shell) requestAnimationFrame(() => { burnCopy(shell, drift, 'drop', { clear }); });
  }
  row.appendChild(layer);
  row.setAttribute('data-fallrow', '');
  card.setAttribute('data-falling', '');
  // From here the drop is seen, so its effects and its grab count from here too.
  startPlayClock(uid);
  startGrabClock(uid, card);
  noteLandingSpot(uid, { x: seatAt.left + seatAt.width / 2, y: seatAt.top + seatAt.height / 2, fx: frameAt.left + frameAt.width / 2, fy: frameAt.top + frameAt.height / 2 }, F.playMs / rate);

  let down = false;
  const begun = now(), lift = (): void => { lifted = true; shadow.remove(); };
  lifts.set(uid, lift);
  const touchdown = (): void => {
    if (down) return;
    down = true;
    card.removeAttribute('data-falling');
    layer.setAttribute('data-down', '');
    if (!row.querySelector('[data-falling]')) row.removeAttribute('data-fallrow');
    // The plate in it burns first, however early this came. Its light is not in it, and outlives it.
    window.setTimeout(() => { if (lifts.get(uid) === lift) lifts.delete(uid); layer.remove(); }, Math.max(F.pressMs / rate, burnMs('drop') + 60 - (now() - begun)));
    if (card.isConnected) {
      // THE PRESS, added on top of wherever the card rests. A card picked up behind this one may have opened a gap while
      // it fell: it lands in its old place and then makes room, instead of jumping to it.
      const rest = getComputedStyle(card).transform;
      if (rest !== 'none' && rest !== 'matrix(1, 0, 0, 1, 0, 0)') card.animate([{ transform: 'none' }, {}], { duration: 240, easing: 'cubic-bezier(.12,.82,.12,1)' });
      paced(card.animate(sampleTimes(end - landMs).map((t) => ({ scale: String(at(landMs + t).scale) })), { duration: end - landMs }));
    }
    land(uid);
  };
  // `backwards`: a browser may give the start a time a frame ahead, and without it that frame shows the minion already in its slot.
  const fall = paced(card.animate(body, { duration: landMs, fill: 'backwards' }));
  fall.addEventListener('finish', touchdown);
  fall.addEventListener('cancel', touchdown);
  return true;
}

/** Forget every fall without landing it (tests). */
export function resetFallsForTests(): void {
  for (const f of falls.values()) window.clearTimeout(f.backstop);
  for (const p of plays.values()) window.clearTimeout(p.timer);
  for (const t of locks.values()) window.clearTimeout(t);
  falls.clear(); lifts.clear(); plays.clear(); locks.clear();
  forgetLandingSpots();
}
