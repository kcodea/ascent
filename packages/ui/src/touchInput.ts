/**
 * TOUCH: tap reaches everything hover reaches (owner ask 2026-09-26: "no hover-only information anywhere critical").
 *
 * The game's information surfaces are hover-driven: CSS `:hover` tips (the hero-power tip on the hero panel, the
 * shop-button tips, the Gold pill, quest badges, `data-tip` bubbles) and React `onPointerEnter` previews (the Hunch
 * spell, the Ancients meter, quest / rune rewards, the lobby scout). On a finger those either never open or close
 * the instant the finger lifts. One global controller gives touch the semantics of a mouse that stays where you
 * tapped:
 *
 *  - TAP = HOVER. A touch tap (released without moving past the drag slop) marks the tapped element and every
 *    ancestor with `.tt-on`; styles.css mirrors each hover-reveal rule on `.tt-on`, so its tip opens. It stays
 *    open until the next touch lands somewhere else (TAP-AWAY closes), exactly like a parked cursor.
 *  - PREVIEWS STAY OPEN. After a tap the browser fires `pointerout` / `pointerleave` at once (a touch pointer
 *    ceases to exist on release), which closed every `onPointerLeave` preview before it could be read. Those two
 *    events are held back for a tap; when the next touch lands elsewhere, a `pointerout` is replayed on the old
 *    target with the new one as `relatedTarget`, so React's enter/leave runs exactly as a moving mouse would.
 *  - DRAGS ARE UNTOUCHED: a touch that moves past the slop is a drag, and none of the above applies to it.
 *  - LONG-PRESS (owner 2026-10-18, R-TOUCH-LONGPRESS-01): a finger held still for `LONG_PRESS_MS` (inside the same
 *    `TAP_SLOP`) is the touch RIGHT-CLICK. It fires ONE synthetic `contextmenu` at the held element, so every
 *    existing right-click path answers it with no per-surface wiring: the emote menu on your portrait, muting a
 *    spectator, pinning a lobby-rail scout. An element with no right-click of its own (a hero-select card) gets its
 *    HOVER face instead (`.tt-on` plus a synthetic `mouseover`, so React `onMouseEnter` previews open). A short tap
 *    keeps its old action, movement past the slop cancels the hold (a drag starts exactly as before), the browser's
 *    own long-press `contextmenu` (Android) is swallowed so it never fires twice, and the click a long-press release
 *    would send is eaten. A haptic tick (`navigator.vibrate(10)`) marks the moment it fires where the browser supports
 *    it (not iOS Safari).
 *  - CARDS NEVER LONG-PRESS (owner 2026-10-25, R-TOUCH-TAPINSPECT-01: "holding on a minion shouldnt do the inspect,
 *    only tapping should"). A hold on a card (`NO_HOLD`) does nothing, so holding then moving is an ordinary drag. A
 *    TAP on a card opens the full Inspect overlay instead (Card.tsx, `tapInspectAllowed`): the Shop, your board and
 *    hand, combat, and read-only cards (scout, Compendium, end screens).
 *  - CHOICES PICK ON A TAP (owner 2026-10-26, R-TOUCH-TAPSELECT-01: "tapping in a discover/etc should select. the tap to
 *    inspect should only work on board/shop etc"). A Discover / Choose One / power offer option or a Runeforge rune
 *    (`isSelectOption`) is picked by a tap, as before; a HOLD there is the long-press again and opens its Inspect (the
 *    card's, with Pick; a rune's RuneInspect).
 *
 * Nothing here runs for a mouse or a pen: every handler returns on `pointerType !== 'touch'`.
 */

import { upgradeImages } from './fullResArt';
import { PHONE_FOOT_FRAC, cssSafeInsets, pageScale, phoneBottomStrip } from './stage';
import { PHONE_POP_DEFAULTS, getPhonePopConfig } from './phonePopConfig';

/** px a touch may travel and still count as a tap (screen px, a physical distance). Matches the drag threshold's
 *  intent: a finger wobbles more than a mouse. */
export const TAP_SLOP = 10;
/** `TAP_SLOP` in CSS px: on the page scale (R-PHONE-PAGESCALE-01) pointer coordinates are layout px, `1 / scale` per
 *  screen px, so a finger's wobble is measured on the SCREEN, as before. `TAP_SLOP` everywhere else. */
export function tapSlopPx(): number { return TAP_SLOP / pageScale(); }
/** ms a finger must stay down (inside `TAP_SLOP`) for a long-press (owner 2026-10-18 audit: "hold ~350 ms"). */
export const LONG_PRESS_MS = 350;
/** ms after a long-press release during which the browser's follow-up click is swallowed. */
export const LONG_PRESS_CLICK_EAT_MS = 350;

let lastType = 'mouse';
let downAt = 0;
let downX = 0;
let downY = 0;
let moved = false;
let tapTarget: Element | null = null;   // the element the last tap left "hovered"
let lastTapWasTap = false;
let pressedWhileAiming = false;   // the finger landed while a target was being picked (see `tapInspectAllowed`)
const SYNTHETIC = '__ttSynthetic';

/** Was the most recent pointer a finger? */
export function lastPointerWasTouch(): boolean { return lastType === 'touch'; }
/** Was the most recent pointer a finger that tapped (did not drag)? Valid from pointerup through the click. */
export function lastTouchWasTap(): boolean { return lastType === 'touch' && lastTapWasTap; }

let chainLeaf: Element | null = null;   // the tapped element whose ancestor chain wears .tt-on
function clearChain(): void {
  chainLeaf = null;
  document.querySelectorAll('.tt-on').forEach((el) => el.classList.remove('tt-on'));
}
function markChain(el: Element | null): void {
  clearChain();
  chainLeaf = el;
  for (let n: Element | null = el; n && n !== document.body; n = n.parentElement) n.classList.add('tt-on');
}

let pickBypass = false;
/** ANY TAP CLOSES the enlarged view (owner 2026-12-16, R-TOUCH-TAPINSPECT-01: "clicking again ANYWHERE should uninspect the
 *  card"): on touch, a tap on the enlarged card itself closes it too (it used to open the card again, larger). Everything in
 *  the view but its own Buy / Pick button. For the overlay's CAPTURE click; true = handled. A mouse keeps its old behaviour. */
export function tapClosesInspect(e: { target: EventTarget | null; stopPropagation: () => void }, close: () => void): boolean {
  if (!lastPointerWasTouch() || (e.target as Element | null)?.closest?.('.inspect-act')) return false;
  e.stopPropagation();
  close();
  return true;
}
/**
 * Should this click open the card Inspect overlay (R-TOUCH-TAPINSPECT-01)? For a finger TAP on any card: the shop, your
 * board and hand, combat, a Discover or Choose One option, a scout card, the Compendium. Never while a targeting
 * gesture (hero power, Equipment, targeted Battlecry, spell cast) or a drag is live (there a tap is the pick), nor for
 * the tap that ENDED one: a Shout's aim resolves as the finger lands and a hero power's or Equipment's as it lifts, so
 * by the click the aim is gone and only what was true at the press tells (owner 2026-12-17), never
 * for a card inside another control (that control's tap wins), and never for the Inspect view's own Pick
 * (`clickAsPick`). Mouse users keep left-click, right-click Inspect and the hover reveal.
 */
export function tapInspectAllowed(el: Element): boolean {
  if (pickBypass || pressedWhileAiming || !lastTouchWasTap()) return false;
  const b = document.body.classList;
  if (b.contains('aiming') || b.contains('dragging')) return false;
  const card = el.closest('.card, .runecard');
  if (!card) return false;
  // A choice's tap PICKS it (R-TOUCH-TAPSELECT-01); its Inspect is a hold. On the watch screen (a teammate, a mentor)
  // nothing can be picked and the hold opens the ping fan, so there the tap inspects (R-PING-08).
  if (isSelectOption(card) && !optionTapInspectGate?.()) return false;
  return !card.parentElement?.closest('button, [role="button"], a[href]');
}
/**
 * Is this a CHOICE OPTION (owner 2026-10-26, R-TOUCH-TAPSELECT-01: "in a discover select, you can't select an option
 * because tapping a minion inspects. tapping in a discover/etc should select. the tap to inspect should only work on
 * board/shop etc")? A clickable card outside the play zones (a Discover, Choose One or hero power offer option: the
 * cards `inspectActionFor` gives Pick) or a Runeforge rune. A TAP there picks it at once, as before #2312; a HOLD opens
 * its Inspect (the long-press right-click: the card Inspect with Pick, or the rune's RuneInspect).
 */
export function isSelectOption(el: Element | null): boolean {
  if (!el || typeof el.closest !== 'function') return false;
  if (el.closest('.runecard')) return true;
  return inspectActionFor(el)?.kind === 'pick';
}
/** Pure: does a long-press fire on `target`? Not on a play-zone card (its Inspect is a tap; holding it starts a drag),
 *  but on a choice option, whose tap is the pick. */
export function holdFiresOn(target: Element): boolean {
  // The shell's Compendium (DEV switch): nothing there drags, so a hold on a card opens its large view too.
  if (target.closest('.phb')) return true;
  if (!target.closest(NO_HOLD) || isSelectOption(target)) return true;
  // LIVE PINGS (owner 2026-10-29: "long-press on phone opens the same menu"; R-PING-04): in a game, a hold on a shop,
  // board or hand card opens the ping menu (a tap still inspects). Everywhere else a card hold still does nothing.
  return !!cardHoldGate?.(target);
}
let cardHoldGate: ((card: Element) => boolean) | null = null;
let optionTapInspectGate: (() => boolean) | null = null;
/** The ping layer says when a TAP on a choice option inspects it instead of picking it (the watch screen; null: never). */
export function setOptionTapInspectGate(fn: (() => boolean) | null): void { optionTapInspectGate = fn; }
let ctxTaken = false;
/** A capture-phase right-click handler took the long-press's synthetic `contextmenu` and stopped it (the ping layer on a
 *  UI spot), so the document never sees it: count it as handled all the same (no hover-face fallback). */
export function noteContextTaken(): void { ctxTaken = true; }
/** The ping layer says which card holds open its menu (null: none). */
export function setCardHoldGate(fn: ((card: Element) => boolean) | null): void { cardHoldGate = fn; }
/** Click `el` as the commit it always was (the Inspect view's Pick), past the tap-to-inspect above. */
export function clickAsPick(el: HTMLElement): void {
  pickBypass = true;
  try { el.click(); } finally { pickBypass = false; }
}

/**
 * Is this a TOUCH DEVICE (a phone or tablet: no hover, a coarse pointer)? Help, rules and Settings text that says
 * "Right-click" / "Hover" / "Press Tab" picks its touch wording off this (R-TOUCH-WORDING-01). A touchscreen laptop
 * with a mouse reports `hover: hover` and keeps the mouse wording.
 */
export function isTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
  try { return window.matchMedia('(hover: none) and (pointer: coarse)').matches; } catch { return false; }
}
/**
 * Pure: a help line's MOUSE wording in TOUCH words (R-TOUCH-WORDING-01), for the rules answers with no hand-written
 * `aTouch`: "Right-click" becomes "Tap and hold" (the long-press is the touch right-click) and "Hover" becomes "Tap" (a
 * tap is the touch hover). Case and the `**bold**` markers are kept.
 */
export function touchWording(text: string): string {
  return text
    .replace(/\b([Rr])ight-clicking\b/g, (_m, r: string) => (r === 'R' ? 'Tapping and holding' : 'tapping and holding'))
    .replace(/\b([Rr])ight-click(s?)\b/g, (_m, r: string, s: string) => (r === 'R' ? `Tap${s} and hold` : `tap${s} and hold`))
    .replace(/\b([Hh])overing\b/g, (_m, h: string) => (h === 'H' ? 'Tapping' : 'tapping'))
    .replace(/\b([Hh])over(s?)\b/g, (_m, h: string, s: string) => (h === 'H' ? `Tap${s}` : `tap${s}`));
}
/** `mouse` on a mouse device, `touch` on a touch device. */
export function touchText(mouse: string, touch: string): string { return isTouchDevice() ? touch : mouse; }

/**
 * THE HERO POWER / EQUIPMENT AIM, on release (owner 2026-10-18, R-TOUCH-AIMTAP-01): does this pointerup resolve the
 * aim (fire on a valid target, or cancel off one)? A press-drag-release always does (`moved`). A release with NO
 * movement does only if the press STARTED after the aim armed (`pressedSinceArm`): that is the second tap of
 * tap-the-power-then-tap-the-minion. A finger tap sends no pointermove at all, so the old `moved`-only test left the
 * power armed forever on a phone. The release of the very press that ARMED it (the power arms on pointerdown) never
 * resolves, so a plain tap on the power still just arms it.
 */
export function aimReleaseResolves(moved: boolean, pressedSinceArm: boolean): boolean {
  return moved || pressedSinceArm;
}

/** Pure: is a release after `heldMs` on `target` a HOLD on a card (no tap, R-TOUCH-TAPINSPECT-01)? */
export function isHeldRelease(heldMs: number, target: Element | null): boolean {
  return heldMs >= LONG_PRESS_MS && !!target?.closest?.(NO_HOLD) && !isSelectOption(target);
}

/** The long-press state machine, pure apart from the timer it is handed (unit-tested in touchInput.test.ts). */
export interface LongPress {
  /** A finger landed at (x, y) on `target`: start the hold. */
  down(target: Element | null, x: number, y: number): void;
  /** The finger moved: past the slop cancels the hold (it is a drag or a scroll). */
  move(x: number, y: number): void;
  /** The finger lifted. True when the hold had already fired (so the release is NOT a tap). */
  up(): boolean;
  /** The gesture was cancelled by the browser. */
  cancel(): void;
  /** Has the current (or just-released) gesture fired its long-press? */
  fired(): boolean;
  /** Is a finger down with the hold fired? A drag must not start under the view it opened. */
  active(): boolean;
}
export interface LongPressDeps {
  /** Fire on `target`. Return false if nothing took it (then it does not count as fired). */
  fire(target: Element | null, x: number, y: number): boolean;
  setTimer(fn: () => void, ms: number): unknown;
  clearTimer(id: unknown): void;
  delay?: number;
  slop?: number;
}
export function createLongPress(deps: LongPressDeps): LongPress {
  const delay = deps.delay ?? LONG_PRESS_MS;
  const slop = (): number => deps.slop ?? tapSlopPx();
  let timer: unknown = null;
  let down = false;
  let didFire = false;
  let x0 = 0;
  let y0 = 0;
  let tgt: Element | null = null;
  const stop = (): void => { if (timer !== null) { deps.clearTimer(timer); timer = null; } };
  return {
    down(target, x, y) {
      stop();
      down = true; didFire = false; x0 = x; y0 = y; tgt = target;
      timer = deps.setTimer(() => {
        timer = null;
        if (down) didFire = deps.fire(tgt, x0, y0);
      }, delay);
    },
    move(x, y) {
      if (!down || timer === null) return;
      if (!isTap(x0, y0, x, y, slop())) stop();
    },
    up() { stop(); down = false; return didFire; },
    cancel() { stop(); down = false; },
    fired: () => didFire,
    active: () => down && didFire,
  };
}

let longPress: LongPress | null = null;
/** True while a finger is down on a long-press that has fired. */
export function longPressActive(): boolean { return !!longPress?.active(); }
/** Did the LAST finger's long-press fire? Still true through that finger's own release (this module hears the release before the
 *  drag does), and cleared by the next press. A drag asks this one, or letting go of an open ping menu would drop the card
 *  wherever the finger had wandered: sold or reordered with nothing seen to move (owner 2026-12-17). */
export function longPressTookFinger(): boolean { return !!longPress?.fired(); }

let lastTouchEl: Element | null = null;
/** The element the most recent finger landed on (the card an Inspect was opened from, for its Buy / Pick button). */
export function lastTouchTarget(): Element | null { return lastTouchEl; }

/** What the Inspect overlay's touch action button does for the card it was opened from (R-TOUCH-INSPECTACT-01). */
export type InspectAction = { kind: 'buy'; uid: string } | { kind: 'pick'; el: HTMLElement } | null;
/**
 * Pure: from the element a finger opened Inspect on, the action the enlarged view offers. A SHOP offer gets Buy (the
 * same `buy` action a drag into your half sends; the reducer still refuses it without the Gold or a hand slot). A
 * clickable card OUTSIDE the play zones (a Discover, Choose One or quest option, where a tap commits) gets Pick, which
 * clicks that card. Anything else (your board, your hand, combat) has no button.
 */
export function inspectActionFor(el: Element | null): InspectAction {
  const card = (el && typeof el.closest === 'function' ? el.closest('.card') : null) as HTMLElement | null;
  if (!card || card.closest('.unit')) return null;
  const zone = card.closest('[data-zone]');
  if (zone) {
    if (zone.getAttribute('data-zone') !== 'tavern' || !card.closest('.row')) return null;
    const uid = card.getAttribute('data-uid');
    return uid ? { kind: 'buy', uid } : null;
  }
  return card.getAttribute('role') === 'button' ? { kind: 'pick', el: card } : null;
}

/** Pure: does a gesture from (x0,y0) to (x1,y1) stay inside the tap slop? */
export function isTap(x0: number, y0: number, x1: number, y1: number, slop = tapSlopPx()): boolean {
  return Math.hypot(x1 - x0, y1 - y0) <= slop;
}

/** ms a finger must rest on a hand card before its pop loads the full-resolution art (R-PHONE-DRAG-01): a press that
 *  turns into a drag inside it never fetches or decodes the originals. */
export const POP_UPGRADE_DELAY_MS = 160;
/** The class a finger's press puts on the hand card under it (see `installTouchInput`). */
export const PRESS_CLASS = 'tt-press';
/** How tall the popped hand card is, as a share of the safe screen height (owner 2026-10-24: "it should be very large",
 *  then "It's still popping very vertically"; 2026-10-26, R-PHONE-POP-01: "the hand pop still goes a bit too vertical"):
 *  its top just below the Shop row, at the board's lower row. The live value is the dev tuner's (`phonePopConfig.ts`). */
export const POP_HEIGHT_FRAC = PHONE_POP_DEFAULTS.heightFrac;
export interface PopInput {
  /** The card's untransformed box on screen (px): its rest transform taken back out. */
  left: number; top: number; width: number;
  /** The card's whole visual extent (plate and tribe label included) relative to `top`, screen px. */
  extentTop: number; extentBottom: number;
  /** Screen px per layout px of the card. */
  k: number;
  vw: number; vh: number;
  safe: { top: number; right: number; bottom: number; left: number };
  /** Screen px the foot sits above the resting card's own foot (R-PHONE-POP-01; the tuner's `footLift`, default 0). */
  footLift?: number;
  /** The input's px per SCREEN px: 1, except on the page scale (R-PHONE-PAGESCALE-01), where rects are layout px and
   *  one screen px is `1 / scale` of them. The fixed gaps are screen px. */
  u?: number;
}
/**
 * Pure: the pop of a hand card on a zoomed phone, as `translate(tx, ty) scale(s)` about the card's top-left (layout px).
 * The whole card fills `frac` of the safe height. Its FOOT stays on the resting hand row's foot (R-PHONE-POP-01: the card
 * grows up from where it rests, never lifting off the hand), raised by `footLift` screen px, and never below the run's
 * foot line (`PHONE_FOOT_FRAC` of the screen above the bottom edge). Horizontally as close to where it rests as the
 * screen allows, its ends nudged inside the safe edges.
 */
export function popGeometry(p: PopInput, frac = POP_HEIGHT_FRAC): { s: number; tx: number; ty: number } {
  const availH = p.vh - p.safe.top - p.safe.bottom;
  const h = Math.max(1, p.extentBottom - p.extentTop);
  const s = (frac * availH) / h;
  const w = s * p.width;
  const want = p.left + p.width / 2;
  const u = p.u ?? 1;
  const lo = p.safe.left + 8 * u + w / 2, hi = p.vw - p.safe.right - 8 * u - w / 2;
  const cx = lo > hi ? p.vw / 2 : Math.min(hi, Math.max(lo, want));
  const foot = Math.min(p.top + p.extentBottom - (p.footLift ?? 0) * u, p.vh - PHONE_FOOT_FRAC * p.vh);
  const top = Math.max(p.safe.top, foot - s * h);
  const k = p.k > 0 ? p.k : 1;
  return { s, tx: (cx - w / 2 - p.left) / k, ty: (top - s * p.extentTop - p.top) / k };
}
/** Pure: the safe area a pop fits in. Its foot clears the phone's gesture strip, the same share of the screen on every
 *  phone (R-PHONE-PARITY-01), whatever bottom inset this browser reports, so the pop has one proportion everywhere. */
export function popSafe(vh: number, safe: { top: number; right: number; bottom: number; left: number }): { top: number; right: number; bottom: number; left: number } {
  return { ...safe, bottom: phoneBottomStrip(vh, safe.bottom) };
}
/** Reads a pressed hand card's geometry ONCE (on the press, never per frame) and writes its pop as CSS variables. */
function writePop(el: HTMLElement): void {
  if (!document.documentElement.hasAttribute('data-phone-zoom')) return;
  // Layout offsets (untransformed: the fan's tuck and tilt never enter), placed through the card's offset parent's box.
  const op = el.offsetParent as HTMLElement | null;
  if (!op || !op.offsetWidth) return;
  const pr = op.getBoundingClientRect();
  const k = pr.width / op.offsetWidth;
  let top = 0, bottom = el.offsetHeight;
  for (const part of el.querySelectorAll<HTMLElement>('.cardplate, .plate-tribe')) {
    if (!part.offsetHeight) continue;
    let y = 0; let p: HTMLElement | null = part;
    while (p && p !== el) { y += p.offsetTop; p = p.offsetParent as HTMLElement | null; }
    if (p !== el) continue;
    top = Math.min(top, y); bottom = Math.max(bottom, y + part.offsetHeight);
  }
  const tune = getPhonePopConfig();
  const g = popGeometry({
    footLift: tune.footLift,
    left: pr.left + (el.offsetLeft + op.clientLeft) * k, top: pr.top + (el.offsetTop + op.clientTop) * k, width: el.offsetWidth * k,
    extentTop: top * k, extentBottom: bottom * k, k, vw: innerWidth, vh: innerHeight, safe: popSafe(innerHeight, cssSafeInsets()), u: 1 / pageScale(),
  }, tune.heightFrac);
  el.style.setProperty('--pop-s', String(g.s));
  el.style.setProperty('--pop-tx', g.tx + 'px');
  el.style.setProperty('--pop-ty', g.ty + 'px');
}

/** The class the body wears while a hand card is pressed. */
export const BODY_PRESS_CLASS = 'tt-handpress';
/** Pure: the hand card a touch landed on, or null. */
export function handCardOf(el: Element | null): Element | null {
  // A press on a ping mark (`.ping-mark`, inside the card) is a tap on the MARK: the card stays put, so the tap clears it.
  if (el?.closest?.('.ping-mark')) return null;
  return el?.closest?.('.row.hand .card') ?? null;
}

/** Elements with a HOVER face worth opening on a long-press when they have no right-click of their own. */
const HOVER_FACE = 'button, [role="button"], .gtip, [data-tip], .lobbyseat, .herocard';
/** What a long-press never fires on (R-TOUCH-TAPINSPECT-01): cards, whose Inspect is a TAP. A hold there does nothing,
 *  so holding then moving is a plain drag. Choice options (`isSelectOption`, R-TOUCH-TAPSELECT-01) are the exception:
 *  their tap picks, so their hold inspects. */
export const NO_HOLD = '.card, .runecard';

let installed = false;
export function installTouchInput(): () => void {
  if (installed || typeof window === 'undefined') return () => {};
  installed = true;

  let synthTook = false;                  // did a game handler cancel our synthetic contextmenu (seen at document)?
  let hoverHeld: Element | null = null;   // a long-press that fell back to the HOVER face
  let eatClickUntil = 0;
  const synth = <E extends Event>(ev: E): E => { (ev as unknown as Record<string, unknown>)[SYNTHETIC] = true; return ev; };
  const isSynth = (ev: Event): boolean => !!(ev as unknown as Record<string, unknown>)[SYNTHETIC];
  const fire = (target: Element | null, x: number, y: number): boolean => {
    if (!target || !target.isConnected) return false;
    const b = document.body.classList;
    if (b.contains('dragging') || b.contains('aiming')) return false; // there the finger is the drag / the aim
    if (!holdFiresOn(target)) return false; // a card's Inspect is a tap; holding it is (the start of) a drag
    // 1. The game's own right-click, wherever there is one (Inspect, emotes, mute, rail scout).
    // "Took it" is read at DOCUMENT level: the app's window listener (main.tsx) cancels every contextmenu to hide the
    // browser menu, so `dispatchEvent`'s own return value would say "handled" for anything.
    const cm = synth(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, composed: true, button: 2, buttons: 2, clientX: x, clientY: y }));
    synthTook = false;
    ctxTaken = false;
    target.dispatchEvent(cm);
    let took = synthTook || ctxTaken;
    // 2. No right-click here: open its HOVER face, held until the next touch lands elsewhere (like a tap's).
    if (!took && target.closest(HOVER_FACE)) {
      markChain(target);
      target.dispatchEvent(synth(new MouseEvent('mouseover', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, relatedTarget: null })));
      hoverHeld = target;
      took = true;
    }
    if (took) { try { navigator.vibrate?.(10); } catch { /* unsupported (iOS Safari) */ } }
    return took;
  };
  const lp = createLongPress({ fire, setTimer: (fn, ms) => window.setTimeout(fn, ms), clearTimer: (id) => window.clearTimeout(id as number) });
  longPress = lp;

  const onOver = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' || isSynth(e)) return;
    // A new touch is landing. Close the previous tap's hover the way a moving mouse would: a pointerout on the old
    // target, towards the new one, BEFORE the new target's pointerover is handled.
    const prev = tapTarget;
    tapTarget = null;
    const held = hoverHeld;
    hoverHeld = null;
    if (held && held.isConnected && held !== e.target && !held.contains(e.target as Node | null)) {
      held.dispatchEvent(synth(new MouseEvent('mouseout', { bubbles: true, cancelable: true, composed: true, relatedTarget: e.target as Element | null, clientX: e.clientX, clientY: e.clientY })));
    }
    if (prev && prev.isConnected && prev !== e.target) {
      const out = synth(new PointerEvent('pointerout', { bubbles: true, cancelable: true, composed: true, pointerType: 'touch', pointerId: e.pointerId, isPrimary: true, relatedTarget: e.target as Element | null, clientX: e.clientX, clientY: e.clientY }));
      prev.dispatchEvent(out);
      const leave = synth(new PointerEvent('pointerleave', { bubbles: false, pointerType: 'touch', pointerId: e.pointerId, isPrimary: true, relatedTarget: e.target as Element | null }));
      prev.dispatchEvent(leave);
    }
  };
  // A finger on a HAND card marks it `.tt-press` (and the body `.tt-handpress`, so the hand zone can rise above the HUD
  // without a `:has()`) until the finger lifts: on a zoomed phone the resting hand shows only the top of each card, and
  // the press pops the whole card up (touchUi.css). Classes only; nothing measures.
  let pressed: Element | null = null;
  // The popped card loads its full-resolution art while it is up (R-PHONE-CRISP-01) and gives it back on release.
  let restorePop: () => void = () => {};
  // The upgrade waits for the press to SETTLE (R-PHONE-DRAG-01, owner 2026-10-26: "the drag seems to be low fps/not as
  // smooth"): every hand drag starts as a press, and upgrading at once fetched, decoded and swapped in ~16 MB of
  // originals while the card was already flying. A press that becomes a drag (past the slop) never upgrades.
  let upgradeTimer = 0;
  const dropUpgrade = (): void => { if (upgradeTimer) { window.clearTimeout(upgradeTimer); upgradeTimer = 0; } restorePop(); restorePop = () => {}; };
  const unpress = (): void => { if (pressed) { dropUpgrade(); pressed.classList.remove(PRESS_CLASS); document.body.classList.remove(BODY_PRESS_CLASS); pressed = null; } };
  const onDown = (e: PointerEvent): void => {
    lastType = e.pointerType;
    unpress();
    if (e.pointerType !== 'touch') { lp.cancel(); clearChain(); return; }
    downX = e.clientX; downY = e.clientY; moved = false; lastTapWasTap = false; downAt = performance.now();
    // Read in the capture phase, before the aim's own pointerdown resolves it.
    pressedWhileAiming = document.body.classList.contains('aiming');
    const t = e.target as Element | null;
    lastTouchEl = t;
    if (e.isPrimary !== false) { pressed = handCardOf(t); if (pressed) { writePop(pressed as HTMLElement); pressed.classList.add(PRESS_CLASS); document.body.classList.add(BODY_PRESS_CLASS); if (document.documentElement.hasAttribute('data-phone-zoom')) { const card = pressed; upgradeTimer = window.setTimeout(() => { upgradeTimer = 0; if (pressed === card && !moved) restorePop = upgradeImages(card); }, POP_UPGRADE_DELAY_MS); } } }
    if (e.isPrimary !== false) lp.down(t, e.clientX, e.clientY);
    else lp.cancel(); // a second finger is a pinch / two-finger gesture, never a long-press
    // Tap-away: a touch anywhere but on the tapped element closes its tip (a touch on it keeps it open).
    if (!t || !chainLeaf || !chainLeaf.contains(t)) clearChain();
  };
  const onMove = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') return;
    lp.move(e.clientX, e.clientY);
    if (moved) return;
    if (!isTap(downX, downY, e.clientX, e.clientY)) { moved = true; dropUpgrade(); }
  };
  const onUp = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') return;
    unpress();
    if (!isTap(downX, downY, e.clientX, e.clientY)) moved = true;
    if (lp.up()) {
      // The release of a long-press is not a tap: no hover mark, no tap-inspect, and its click is eaten.
      lastTapWasTap = false;
      tapTarget = null;
      eatClickUntil = performance.now() + LONG_PRESS_CLICK_EAT_MS;
      return;
    }
    // A HOLD on a card (R-TOUCH-TAPINSPECT-01) is not a tap: released without moving it does nothing at all (no Inspect,
    // no Pick, no hover mark), and its click is eaten.
    if (!moved && isHeldRelease(performance.now() - downAt, e.target as Element | null)) {
      lastTapWasTap = false;
      tapTarget = null;
      eatClickUntil = performance.now() + LONG_PRESS_CLICK_EAT_MS;
      return;
    }
    lastTapWasTap = !moved && !document.body.classList.contains('dragging');
    if (!lastTapWasTap) { tapTarget = null; return; }
    const t = e.target as Element | null;
    tapTarget = t;
    markChain(t);
  };
  // Hold back the release's out / leave for a TAP so hover-opened previews stay readable (see the header).
  const onOutOrLeave = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch' || isSynth(e)) return;
    if (tapTarget && lastTapWasTap) e.stopImmediatePropagation();
  };
  const onCancel = (e: PointerEvent): void => { if (e.pointerType === 'touch') { unpress(); lp.cancel(); moved = true; lastTapWasTap = false; } };
  // The BROWSER's long-press menu (Android Chrome fires `contextmenu` at ~500 ms): our hold already answered at
  // 350 ms, so a native one from a finger is swallowed before React sees it (no double fire, no OS menu). A mouse
  // right-click (lastType 'mouse') is untouched, and so is our own synthetic one.
  const onContext = (e: MouseEvent): void => {
    if (isSynth(e) || lastType !== 'touch') return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const onDocContext = (e: MouseEvent): void => { if (isSynth(e)) synthTook = e.defaultPrevented; };
  const onClick = (e: MouseEvent): void => {
    if (!eatClickUntil) return;
    const eat = performance.now() <= eatClickUntil;
    eatClickUntil = 0;
    if (eat) { e.preventDefault(); e.stopImmediatePropagation(); }
  };

  const cap = { capture: true } as const;
  window.addEventListener('pointerover', onOver, cap);
  window.addEventListener('pointerdown', onDown, cap);
  window.addEventListener('pointermove', onMove, { capture: true, passive: true });
  window.addEventListener('pointerup', onUp, cap);
  window.addEventListener('pointerout', onOutOrLeave, cap);
  window.addEventListener('pointerleave', onOutOrLeave, cap);
  window.addEventListener('pointercancel', onCancel, cap);
  window.addEventListener('contextmenu', onContext, cap);
  window.addEventListener('click', onClick, cap);
  document.addEventListener('contextmenu', onDocContext);
  return () => {
    window.removeEventListener('pointerover', onOver, cap);
    window.removeEventListener('pointerdown', onDown, cap);
    window.removeEventListener('pointermove', onMove, cap);
    window.removeEventListener('pointerup', onUp, cap);
    window.removeEventListener('pointerout', onOutOrLeave, cap);
    window.removeEventListener('pointerleave', onOutOrLeave, cap);
    window.removeEventListener('pointercancel', onCancel, cap);
    window.removeEventListener('contextmenu', onContext, cap);
    window.removeEventListener('click', onClick, cap);
    document.removeEventListener('contextmenu', onDocContext);
    lp.cancel();
    longPress = null;
    clearChain();
    installed = false;
  };
}
