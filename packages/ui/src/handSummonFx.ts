import type { CombatEvent, Side } from '@game/core';
import { inHandRange, WHOLE_LOG, type HandRange } from './ownHandRange';
import { handCardElement } from './handBuffFx';
import { getHandSummonConfig, handSummonDurationMs, handSummonLandAt, type HandSummonConfig } from './handSummonConfig';
import { Texture } from 'pixi.js';
import { CARD_INDEX } from '@game/content';
import { HandSummonScene, accentOf } from './handSummonScene';
import { getTribeColorConfig } from './tribeColorConfig';
import { handSummonTextureList, handSummonTextures } from './handSummonTextures';
import { isPhone } from './deviceClass';
import { pixiFx } from './pixiFx';
import { sfx } from './sfx';
import { toScreen, toStage } from './stage';

/**
 * SUMMONED FROM HAND (owner ask 2026-10-23: "build an animation for when a minion is summoned from hand"; reworked
 * 2026-11-30: "the summon from hand animation also needs to be fixed up and cleaned up. it should have its own beat in
 * combat and be very clean when it triggers").
 *
 * ONE READ: this card in my hand just put a minion there.
 *  - THE HAND CARD ACKNOWLEDGES. It lifts a little toward the board and settles back, with a soft light behind it. It
 *    never leaves the hand (the card stays for Griff and for every Spirit summon): no copy flies, nothing in the hand
 *    moves sideways, and it takes its spent look as the minion lands, not before.
 *  - ONE TIGHT STREAK OF LIGHT leaves the card and travels a shallow arc to the board slot.
 *  - THE SLOT IS OPEN BEFORE IT ARRIVES: the arrival's slot-grow is hurried to finish ahead of the landing, so the
 *    neighbours make room first and nothing shuffles after the minion shows.
 *  - THE MINION FORMS in its slot as the light arrives: it fades in from a little small, rises through one slight
 *    overshoot and eases back to rest (the curve the owner tuned on 2026-10-23, unchanged).
 *  - A SMALL LANDING WITH WEIGHT: light behind the card, a low ground wave, a few sparks, some pale dust. All of it
 *    that lingers is drawn UNDER the cards (`handSummonScene.ts`).
 *
 * ONE animation for every source and both phases (R-HANDSUMMON-FX-01): Griff, a Spirit's hand-summon (Seedling Spirit's
 * Rally, Tide Caller's Echo), Rune of the Waking Reserve and Undying Legion, in combat AND in the Shop, for the
 * player, a replay and a spectator alike. The FROM point is a pluggable SOURCE per side (`setHandSummonSource`): the
 * player's hand, and the foe's face-down hand (`OpponentHand.tsx`), whose card acknowledges the same way.
 *
 * IN COMBAT IT IS ITS OWN BEAT (R-HANDSUMMON-BEAT-01): a `summon` that carries `fromHandUid` compiles to a
 * `handSummon` moment and the clock holds that moment for the effect's whole length (`choreo/clock.ts`,
 * `handSummonBeatMs`). This file only draws; it keys off the moment the summoned body is DRAWN.
 *
 * PRESENTATION ONLY. Nothing here decides an outcome.
 *
 * PERF (the north star): the Pixi scene is POOLED and built at boot (`warmHandSummonFx`), so a play creates no sprite
 * and uploads no texture. The DOM side is three paused Web Animations (the hand card's lift, its spent look, the
 * minion forming: transform, opacity and one short `filter` hold) whose playheads are written from the FX clock, so
 * the picture, the cards and the sound cannot drift apart, a Skip races them together and a stepped clock gives every
 * frame. Rects are read ONCE, at launch. Nothing loops; `clearHandSummonFx` ends everything at once.
 */

/** One flight: the hand card a body came from, the board body it became, and whose hand it left (default player). */
export interface HandSummonFlight { handUid: string; boardUid: string; side?: Side; cardId?: string }

/** A hand card, reduced to what the origin match needs. */
export interface HandCardLike { uid: string; cardId: string; golden?: boolean; attack: number; health: number }

/** At or above this playback speed (a Skip's turbo, a fast-forward) the flight is dropped: the stock pop reads. */
export const HAND_SUMMON_MAX_SPEED = 4;
/** Keyframe density: samples per curve. */
const SAMPLES = 24;

/** Smoothstep on [a, b]: 0 before, 1 after, C1-continuous between. */
export function smooth(a: number, b: number, t: number): number {
  if (b <= a) return t >= b ? 1 : 0;
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
}

/** Pure: which way a hand card lifts (screen y): +1 = up, out of your hand at the bottom; -1 = down, out of the foe's
 *  face-down hand at the top, so both lift toward their own board. */
export function liftSign(side: Side | undefined): 1 | -1 {
  return side === 'enemy' ? -1 : 1;
}

export { handSummonDurationMs };

/**
 * WHERE A FLIGHT STARTS. A source resolves a hand uid to the hand card's element, its screen centre, its
 * LAYOUT size (stage px, unaffected by transforms) and its resting tilt. Null = not on screen: no flight, the stock
 * summon plays. Registered per side: the player's hand is the default; the enemy has none yet (an opponent hand area
 * registers one with `setHandSummonSource('enemy', …)` while it is mounted: `OpponentHand.tsx`).
 */
export interface HandSummonOrigin {
  el: HTMLElement; cx: number; cy: number; w: number; h: number; rotateDeg: number;
  /** The VISIBLE width in screen px (a plated hand card's plate is wider than its box); defaults to the box. */
  visualW?: number;
  /** The card's box on screen (px), as drawn: the rim flash hugs it and the light leaves its edge. Defaults to the
   *  layout size, which under the hand's own scale is smaller than what is drawn (round 4: the rim sat low and short). */
  rectW?: number; rectH?: number;
}
export type HandSummonSource = (handUid: string) => HandSummonOrigin | null;

/**
 * The player's combat-grant uids, in hand-preview order (R-HAND-GRANT-SUMMON-01: a minion granted mid-fight is in the
 * combat hand under the uid its `toHand` carries, and a Spirit may summon a copy of it that same fight). The preview
 * card of a grant has no `data-uid` (it is not a run card yet), so the source finds it by position: preview i is the
 * i-th entry here. Recruit publishes the list for the fight on screen; empty outside combat.
 */
let playerGrantUids: readonly (string | undefined)[] = [];
export function setPlayerGrantUids(uids: readonly (string | undefined)[]): void {
  playerGrantUids = uids;
}

/** Pure: the player's grant uids for a fight, in the order the hand previews them (every player `toHand` whose card
 *  the client knows, as `handPreviews` filters them). A grant that carries no uid keeps its slot as undefined. */
export function playerGrantUidsOf(events: readonly CombatEvent[], known: (cardId: string) => boolean, own: HandRange = WHOLE_LOG): (string | undefined)[] {
  const out: (string | undefined)[] = [];
  for (const [i, e] of events.entries()) {
    if (e.type !== 'toHand' || e.side !== 'player' || !known(e.cardId) || !inHandRange(i, own)) continue;
    const uid = (e as { uid?: unknown }).uid;
    out.push(typeof uid === 'string' && uid ? uid : undefined);
  }
  return out;
}

/** The hand card for a uid: a run card by its `data-uid`, else a combat grant's preview card by its position. */
export function playerHandCardElement(uid: string): HTMLElement | null {
  const el = handCardElement(uid);
  if (el || typeof document === 'undefined') return el;
  const i = playerGrantUids.indexOf(uid);
  if (i < 0) return null;
  return document.querySelectorAll<HTMLElement>('[data-zone="hand"] .card:not([data-uid])')[i] ?? null;
}

/** The player's hand: the mounted hand card with that uid (a run card, or a combat grant's preview). */
export const playerHandSource: HandSummonSource = (uid) => {
  const el = playerHandCardElement(uid);
  if (!el) return null;
  const r = el.getBoundingClientRect(); // the tilted card's bounding box: its centre IS the card's centre
  if (r.width <= 0) return null;
  const rot = parseFloat(getComputedStyle(el).getPropertyValue('--fan-rot')) || 0;
  const plate = el.querySelector<HTMLElement>('.cardplate')?.getBoundingClientRect();
  const w = el.offsetWidth || toStage(r.width);
  // The DRAWN card is its plate when it has one (wider and taller than the element's own box): measure that.
  const box = plate && plate.width > 0 ? plate : r;
  return {
    el, cx: box.left + box.width / 2, cy: box.top + box.height / 2, w, h: el.offsetHeight || toStage(r.height), rotateDeg: rot,
    visualW: Math.max(toScreen(w), plate?.width ?? 0), rectW: box.width, rectH: box.height,
  };
};

const sources: Partial<Record<Side, HandSummonSource>> = { player: playerHandSource };

/** Register (or clear, with null) the source a side's hand-summons fly from. Returns the previous one. */
export function setHandSummonSource(side: Side, src: HandSummonSource | null): HandSummonSource | undefined {
  const prev = sources[side];
  if (src) sources[side] = src; else delete sources[side];
  return prev;
}

/** How far back from a `summon` a Rune of the Waking Reserve trigger may sit (its twilight pulse, nextStep). */
const WAKING_LOOKBACK = 6;

/**
 * Pure: one side's combat summons that came OUT OF THE HAND, board uid → the hand card uid it came from (`side`
 * defaults to the player; the enemy's are matched against the foe's recorded starting hand, R-OPP-HAND-01).
 *
 *  - A Spirit's hand-summon stamps `fromHandUid` on its `summon` (the same field that greys the hand card).
 *  - Rune of the Waking Reserve copies the highest-stat hand minion but deliberately leaves the card UNMARKED (no
 *    `fromHandUid`, so it does not grey). Its summon follows the rune's `questTrigger`; the light then leaves the
 *    hand card with the summoned body's id (gilding matched first, then the highest Attack + Health, the rune's own
 *    pick rule). No hand card of that id on screen → no effect, the stock summon plays.
 *
 * The enemy's hand is drawn face down (`OpponentHand`), which registers the `'enemy'` source.
 */
export function combatHandSummonOrigins(events: readonly CombatEvent[], hand: readonly HandCardLike[], side: Side = 'player'): Map<string, string> {
  const out = new Map<string, string>();
  for (let i = 0; i < events.length; i++) {
    const e = events[i];
    if (e?.type !== 'summon' || e.side !== side) continue;
    if (e.fromHandUid) { out.set(e.minion.uid, e.fromHandUid); continue; }
    let waking = false;
    for (let j = i - 1; j >= 0 && j >= i - WAKING_LOOKBACK; j--) {
      const p = events[j];
      if (!p || p.type === 'summon') break;
      if (p.type === 'questTrigger' && p.flag === 'runeWakingReserve' && p.side === side) { waking = true; break; }
    }
    if (!waking) continue;
    const same = hand.filter((h) => h.cardId === e.minion.cardId);
    if (same.length === 0) continue;
    const gild = same.filter((h) => !!h.golden === !!e.minion.golden);
    const pool = gild.length ? gild : same;
    const top = pool.reduce((a, b) => (b.attack + b.health > a.attack + a.health ? b : a));
    out.set(e.minion.uid, top.uid);
  }
  return out;
}

/**
 * Pure: the Shop's hand-summons in one commit. A hand card newly in `handCopiedThisTurn` (the Shop twin's once-per-turn
 * latch, written only by `summonCopyFromHandShop`) paired with the NEW board body of the same card id. Board uids that
 * End-of-Turn playback already drew (`alreadyShown`) are skipped: the body is on screen, there is nothing to fly.
 */
export function shopHandSummonFlights(
  prevCopied: readonly string[], copied: readonly string[],
  prevBoard: ReadonlySet<string>, board: readonly { uid: string; cardId: string }[],
  hand: readonly { uid: string; cardId: string }[], alreadyShown: ReadonlySet<string> = new Set(),
): HandSummonFlight[] {
  const before = new Set(prevCopied);
  const fresh = board.filter((c) => !prevBoard.has(c.uid) && !alreadyShown.has(c.uid));
  const used = new Set<string>();
  const out: HandSummonFlight[] = [];
  for (const handUid of copied) {
    if (before.has(handUid)) continue;
    const card = hand.find((h) => h.uid === handUid);
    if (!card) continue;
    const body = fresh.find((c) => c.cardId === card.cardId && !used.has(c.uid));
    if (!body) continue;
    used.add(body.uid);
    out.push({ handUid, boardUid: body.uid, cardId: body.cardId });
  }
  return out;
}

/** Pure: the launch offset (ms, before speed) of the i-th flight drawn on one frame. */
export function handSummonLaunchAt(i: number, c: HandSummonConfig = getHandSummonConfig()): number {
  return i * c.staggerMs;
}

// ── runtime ─────────────────────────────────────────────────────────────────────────────────────────────────────

/** Every play in flight: calling one ends it at once (cards restored, the picture removed). */
const live = new Set<() => void>();
/** Board uids whose body is still waiting on its flight: the stock arrival dust and summon sound stand down for them
 *  (the landing plays both). Cleared when the minion has settled, or by the teardown. */
const inFlight = new Set<string>();
/** `performance.now()` when the last running flight settles: the combat clock waits for it (`handSummonRemainingMs`). */
let settlesAt = 0;

const nowMs = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Is this board body's arrival owned by a hand-summon flight right now? */
export function isHandSummonInFlight(uid: string): boolean {
  return inFlight.has(uid);
}

/** How long (real ms) until every running flight has landed and settled; 0 when none runs. The combat clock holds
 *  the next beat at least this long, so no swing starts over a minion that is still arriving. */
export function handSummonRemainingMs(): number {
  return inFlight.size ? Math.max(0, settlesAt - nowMs()) : 0;
}

/** The card element of a drawn board body (combat `.unit` or Shop `.card`), or null. */
function boardCardOf(el: Element | null): HTMLElement | null {
  if (!el) return null;
  if (el.classList.contains('card')) return el as HTMLElement;
  return el.querySelector<HTMLElement>('.card');
}

/** CSS mount animations that pop the arriving card in: finished up front, the landing IS its entrance. */
const POPS = new Set(['cardpop', 'summonpop', 'handpop']);

/**
 * The body's FINAL slot rect. A combat arrival grows its slot in (`summonexpand` on the unit), so the rect at launch
 * is not where it ends. Seek that animation to its end, read once, seek back: one forced layout, no visible frame
 * (this runs in a layout effect, before paint).
 */
function finalRectOf(card: HTMLElement, unit: Element | null): DOMRect {
  const grow = unit && unit !== card
    ? unit.getAnimations().filter((a) => (a as { animationName?: string }).animationName === 'summonexpand')
    : [];
  const saved = grow.map((a) => a.currentTime);
  for (const a of grow) {
    const end = a.effect?.getComputedTiming().endTime;
    if (typeof end === 'number' && Number.isFinite(end)) a.currentTime = Math.max(0, end - 1);
  }
  const r = card.getBoundingClientRect();
  grow.forEach((a, i) => { a.currentTime = saved[i] ?? 0; });
  return r;
}

/** Options for one launch. `ownSound`: the landing plays the summon sound (false when the beat already played it). */
export interface HandSummonLaunchOpts { speed?: number; ownSound?: (f: HandSummonFlight) => boolean }

/**
 * Launch the flights (call it in a LAYOUT effect, after the commit that drew the bodies and before paint, so a body
 * is hidden on its very first frame). `findBoardEl` resolves a board uid to its element; `speed` is the playback
 * multiplier (1 in the Shop). A flight whose origin or body is not on screen is skipped, and that body keeps the
 * stock arrival: degrading never hides a minion.
 */
export function launchHandSummonFlights(
  flights: readonly HandSummonFlight[], findBoardEl: (uid: string) => Element | null, opts: HandSummonLaunchOpts = {},
): void {
  if (flights.length === 0 || typeof document === 'undefined') return;
  const spd = opts.speed && opts.speed > 0 ? opts.speed : 1;
  if (spd >= HAND_SUMMON_MAX_SPEED) return;
  const c = getHandSummonConfig(); // read LIVE, so a tuner change applies to the very next summon
  const ready: { f: HandSummonFlight; from: HandSummonOrigin; card: HTMLElement; unit: Element | null; to: DOMRect }[] = [];
  for (const f of flights) {
    const from = sources[f.side ?? 'player']?.(f.handUid) ?? null;
    const unit = findBoardEl(f.boardUid);
    const card = boardCardOf(unit);
    if (!from || !card) continue;
    for (const a of card.getAnimations()) if (POPS.has((a as { animationName?: string }).animationName ?? '')) a.finish();
    const to = finalRectOf(card, unit);
    if (to.width <= 0) continue;
    ready.push({ f, from, card, unit, to });
  }
  // Left to right by the body's slot, so a pair drawn together reads in board order.
  ready.sort((a, b) => a.to.left - b.to.left);
  ready.forEach((r, i) => launchOne(r.f, r.from, r.card, r.unit, r.to, handSummonLaunchAt(i, c) / spd, spd, opts.ownSound?.(r.f) ?? true, c));
}

// ───────────────────────────────────────────── the pool ─────────────────────────────────────────────
/**
 * SCENES ARE BUILT ONCE AND REUSED. `warmHandSummonFx` builds the first at boot, off the play path; a play takes a
 * free one, aims and rewinds it, and hands it back when it ends. Two summons overlapping (the Shop's stagger) build
 * one more, which then stays in the pool.
 */
const pool: HandSummonScene[] = [];
let sceneSeed = 1;
function acquire(): HandSummonScene | null {
  const free = pool.pop();
  if (free) return free;
  const tex = handSummonTextures();
  return tex ? new HandSummonScene(tex, sceneSeed++) : null;
}
function release(scene: HandSummonScene): void {
  scene.reset();
  if (pool.length < 3) pool.push(scene); else scene.destroy();
}
/** How many scenes wait in the pool (tests). */
export const handSummonScenesPooled = (): number => pool.length;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A Web Animation held paused: its playhead is written from the FX clock. Null where the element cannot animate. */
function paused(el: HTMLElement | null, frames: Keyframe[], duration: number, composite: CompositeOperation = 'replace'): Animation | null {
  if (!el || !el.isConnected || typeof el.animate !== 'function') return null;
  const a = el.animate(frames, { duration, composite, fill: 'both', easing: 'linear' });
  a.pause();
  return a;
}

/**
 * Pure: the hand card's FIRE POSE at `t` (1x ms), 0..1: it rises (eased out), HOLDS until the impact (round 5: it used
 * to sink back while its light was still in flight), then drops back over `ackBackMs` as it greys.
 */
export function ackCurve(t: number, c: Pick<HandSummonConfig, 'ackMs' | 'ackBackMs' | 'departAt' | 'travelMs'>): number {
  if (t <= 0) return 0;
  if (t < c.ackMs) { const u = t / c.ackMs; return 1 - (1 - u) * (1 - u) * (1 - u); }
  const land = c.departAt + c.travelMs;
  return 1 - smooth(land, land + c.ackBackMs, t);
}
/** Pure: how long the fire pose runs (1x ms). */
export function ackLengthMs(c: Pick<HandSummonConfig, 'ackMs' | 'ackBackMs' | 'departAt' | 'travelMs'>): number {
  return Math.max(c.ackMs, c.departAt + c.travelMs) + c.ackBackMs;
}
/** Pure: the hand card's scale at `t`. Yours swells to `ackScale` and holds; the foe's small face-down card swells to
 *  `foeScale`, settles to `foeHold` and holds, so the source reads at its size. Both drop back after the impact. */
export function poseScale(t: number, c: HandSummonConfig, foe: boolean): number {
  const a = ackCurve(t, c);
  if (!foe) return 1 + (c.ackScale - 1) * a;
  const up = t < c.ackMs ? 1 + (c.foeScale - 1) * (1 - (1 - t / c.ackMs) ** 3) : c.foeHold + (c.foeScale - c.foeHold) * (1 - smooth(c.ackMs, c.ackMs + 80, t));
  const land = c.departAt + c.travelMs;
  return t < land ? up : 1 + (up - 1) * a;
}

/**
 * Pure: the minion's LANDING POP over `u` (0..1 of `settleMs`), round 5: cut in at full strength at `popFrom` a few px
 * high, up to `popScale` in two frames, down through `popDip`, and eased to rest. It slams, it never deflates.
 */
export function landingPop(u: number, c: Pick<HandSummonConfig, 'popFrom' | 'popScale' | 'popDip' | 'dropPx' | 'settleMs'>): { scale: number; dy: number } {
  const x = Math.min(1, Math.max(0, u));
  const k1 = Math.min(0.45, 33 / Math.max(1, c.settleMs)), k2 = Math.min(0.8, 100 / Math.max(1, c.settleMs));
  const ss = (v: number): number => v * v * (3 - 2 * v);
  const dy = x < k2 ? -c.dropPx * (1 - (x / k2) ** 2) : 0;
  if (x < k1) { const v = x / k1; return { scale: c.popFrom + (c.popScale - c.popFrom) * (1 - (1 - v) * (1 - v)), dy }; }
  if (x < k2) return { scale: c.popScale + (c.popDip - c.popScale) * ss((x - k1) / (k2 - k1)), dy };
  return { scale: c.popDip + (1 - c.popDip) * ss((x - k2) / (1 - k2)), dy };
}

/** The hand card's spent look waits for the impact, then eases in over this long (ms). */
const SPENT_EASE_MS = 220;
/** Pure: a spent card's filter with its spent part taken out (what it looked like a moment ago). Null = not spent. */
export function unspentFilter(filter: string): string | null {
  if (!/grayscale\(/.test(filter)) return null;
  return filter.replace(/grayscale\([^)]*\)/, 'grayscale(0)').replace(/brightness\([^)]*\)/, 'brightness(1)');
}

/** The card art shown faint inside the travelling card: one texture per image, kept for the session. */
const artTextures = new Map<string, Texture>();
function artTextureOf(img: HTMLImageElement | null): Texture | null {
  if (!img || !img.complete || img.naturalWidth < 2) return null;
  const key = img.currentSrc || img.src;
  let t = artTextures.get(key);
  if (!t) {
    try { t = Texture.from(img); } catch { return null; }
    artTextures.set(key, t);
  }
  return t;
}

/** Pure: the hand card's centre at the top of its pose, in screen px: its lift plus the shift its swell makes about
 *  its own transform origin (`k` = screen px per layout px). */
export function poseCentre(cx: number, cy: number, layoutW: number, layoutH: number, origin: string, k: number, scale: number, liftLayout: number, sign: number): { x: number; y: number } {
  const parts = origin.split(/\s+/).map((v) => parseFloat(v));
  const ox = Number.isFinite(parts[0]) ? parts[0]! : layoutW / 2, oy = Number.isFinite(parts[1]) ? parts[1]! : layoutH / 2;
  return { x: cx + k * (layoutW / 2 - ox) * (scale - 1), y: cy + k * ((layoutH / 2 - oy) * (scale - 1) - sign * liftLayout) };
}

function launchOne(f: HandSummonFlight, from: HandSummonOrigin, card: HTMLElement, unit: Element | null, to: DOMRect, delay: number, spd: number, ownSound: boolean, c: HandSummonConfig): void {
  const landAt = handSummonLandAt(c);
  const length = handSummonDurationMs(c);
  const sign = liftSign(f.side);
  const foe = f.side === 'enemy';
  inFlight.add(f.boardUid);
  settlesAt = Math.max(settlesAt, nowMs() + (delay + length) / spd);
  const quiet = prefersReducedMotion();

  // ── THE MINION: hidden until the impact, then cut in at FULL strength (no cross-fade) and the landing pop. ──
  const cs = getComputedStyle(card);
  const base = cs.transform && cs.transform !== 'none' ? ` ${cs.transform}` : '';
  const at = (ms: number): number => Math.min(1, Math.max(0, ms / length));
  const formKf: Keyframe[] = [
    { offset: 0, opacity: 0, transform: `translateY(0px) scale(1)${base}` },
    { offset: at(landAt - 0.5), opacity: 0, transform: `translateY(0px) scale(1)${base}` },
  ];
  for (let i = 0; i <= SAMPLES; i++) {
    const u = i / SAMPLES, p = quiet ? { scale: 1, dy: 0 } : landingPop(u, c);
    formKf.push({ offset: at(landAt + u * c.settleMs), opacity: 1, transform: `translateY(${p.dy.toFixed(2)}px) scale(${p.scale.toFixed(4)})${base}` });
  }
  if ((formKf[formKf.length - 1]!.offset as number) < 1) formKf.push({ offset: 1, opacity: 1, transform: `translateY(0px) scale(1)${base}` });
  const formAnim = paused(card, formKf, length);

  // ── THE NEIGHBOURS MAKE ROOM, on the same clock as the throw: the arrival's slot-grow (`summonexpand`) is held at its
  // start and its playhead written from the FX clock, ending on the impact frame (linear keyframes, one smoothstep). ──
  const grow = unit && unit !== card
    ? unit.getAnimations().filter((a) => (a as { animationName?: string }).animationName === 'summonexpand')
    : [];
  const growLen = grow.map((a) => { const end = a.effect?.getComputedTiming().endTime; return typeof end === 'number' && Number.isFinite(end) ? end : 0; });
  for (const a of grow) {
    try {
      a.pause(); a.currentTime = 0;
      const fx = a.effect as KeyframeEffect | null;
      if (fx?.setKeyframes) fx.setKeyframes(fx.getKeyframes().map((k) => ({ ...k, easing: 'linear' })));
    } catch { /* gone */ }
  }
  const slideFrom = landAt - c.slideMs;
  // …and the impact nudges them a few px away, and back (80 ms).
  const nudgeLen = landAt + 80;
  const nudges: Animation[] = [];
  if (!quiet && c.nudgePx > 0 && unit) {
    for (const [el, dir] of [[unit.previousElementSibling, -1], [unit.nextElementSibling, 1]] as const) {
      if (!(el instanceof HTMLElement) || !el.classList.contains('unit')) continue;
      const a = paused(el, [
        { offset: 0, transform: 'translateX(0px)' }, { offset: landAt / nudgeLen, transform: 'translateX(0px)', easing: 'ease-out' },
        { offset: (landAt + 35) / nudgeLen, transform: `translateX(${dir * c.nudgePx}px)`, easing: 'ease-in-out' }, { offset: 1, transform: 'translateX(0px)' },
      ], nudgeLen, 'add');
      if (a) nudges.push(a);
    }
  }

  // ── THE HAND CARD'S FIRE POSE: rises toward the board, swells, HOLDS until the impact, drops. Added to its own
  // transform (the hand's fan stays). ──
  const liftStage = foe ? c.ackLiftPx * 0.6 : c.ackLiftPx; // layout px (the 1080p reference); the stage scales it
  const ackLen = ackLengthMs(c);
  const ackKf: Keyframe[] = [];
  const N = SAMPLES * 3;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * ackLen, a = quiet ? 0 : ackCurve(t, c), s = quiet ? 1 : poseScale(t, c, foe);
    ackKf.push({ offset: i / N, transform: `translateY(${(-sign * liftStage * a).toFixed(2)}px) scale(${s.toFixed(4)})` });
  }
  const ackAnim = paused(from.el, ackKf, ackLen, 'add');
  // Its spent look waits for the IMPACT: it greys after the card has landed, never while the light is in flight.
  const filterEl = foe ? (from.el.querySelector<HTMLElement>('img') ?? from.el) : from.el;
  const unspent = filterEl.isConnected && typeof getComputedStyle === 'function' ? unspentFilter(getComputedStyle(filterEl).filter || '') : null;
  const spentLen = landAt + 40 + SPENT_EASE_MS;
  const spentAnim = unspent ? paused(filterEl, [
    { offset: 0, filter: unspent }, { offset: (landAt + 40) / spentLen, filter: unspent, easing: 'ease-in-out' }, { offset: 1 },
  ], spentLen) : null;

  // ── THE PICTURE (Pixi). ──
  const scene = acquire();
  const tc = { x: to.left + to.width / 2, y: to.top + to.height / 2 };
  let unOver: (() => void) | null = null, unUnder: (() => void) | null = null;
  if (scene) {
    const lite = isPhone();
    const fire = foe ? c.foeHold : c.ackScale;
    const layoutH = from.el.offsetHeight || from.h, layoutW = from.el.offsetWidth || from.w;
    const elH = from.el.getBoundingClientRect().height; // read once: screen px per layout px
    const k = layoutH > 0 && elH > 0 ? elH / layoutH : 1;
    const pose = poseCentre(from.cx, from.cy, layoutW, layoutH, getComputedStyle(from.el).transformOrigin || '', k, fire, liftStage, sign);
    const tribe = f.cardId ? CARD_INDEX[f.cardId]?.tribe : undefined;
    const { accent, accentLight } = accentOf(tribe ? getTribeColorConfig()[tribe] : undefined);
    const art = foe ? artTextureOf(from.el.querySelector<HTMLImageElement>('img')) : artTextureOf(from.el.querySelector<HTMLImageElement>('img.artimg'));
    scene.play({
      from: { x: from.cx, y: from.cy }, fromW: from.rectW ?? from.visualW ?? toScreen(from.w), fromH: from.rectH ?? toScreen(from.h),
      poseX: pose.x, poseY: pose.y, fireScale: fire, to: tc, w: to.width, h: to.height, lift: sign,
      rimAt: c.ackMs, peelMs: c.peelMs, departAt: c.departAt, landAt, arcPx: c.arcPx, carrierSize: c.carrierSize, arriveScale: c.popFrom,
      accent, accentLight, art, rimFlash: c.rimFlash, landGlow: c.landGlow, landWave: c.landWave,
      sparks: lite ? 0 : Math.round(c.landSparks), dust: lite ? 0 : Math.round(c.landDust), quiet,
    });
    unOver = pixiFx.mountLayer(scene.over);
    unUnder = pixiFx.mountLayer(scene.under, 'under');
  }
  const sceneEnd = scene ? scene.length : length;
  const total = Math.max(length, sceneEnd, ackLen, spentLen, nudgeLen);

  let t = -delay, done = false, rang = false, formed = false;
  const slide = (): void => {
    const u = smooth(slideFrom, landAt, t);
    grow.forEach((a, i) => { try { a.currentTime = u * Math.max(0, (growLen[i] ?? 0) - 0.01); } catch { /* gone */ } });
  };
  const settle = (): void => {
    if (formed) return;
    formed = true;
    try { formAnim?.cancel(); } catch { /* gone with its element */ }
    for (const a of grow) { try { a.finish(); } catch { /* gone */ } }
    inFlight.delete(f.boardUid);
  };
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    settle();
    for (const a of [ackAnim, spentAnim, ...nudges]) { try { a?.cancel(); } catch { /* gone with its element */ } }
    unOver?.(); unUnder?.();
    if (scene) release(scene);
    live.delete(finish);
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    const before = t;
    t += dtMs * spd;
    if (t < 0) return;
    scene?.update(before < 0 ? t : dtMs * spd);
    if (!formed) { if (formAnim) formAnim.currentTime = Math.min(t, length - 0.01); slide(); }
    if (ackAnim) ackAnim.currentTime = Math.min(t, ackLen - 0.01);
    if (spentAnim) spentAnim.currentTime = Math.min(t, spentLen - 0.01);
    for (const a of nudges) a.currentTime = Math.min(t, nudgeLen - 0.01);
    if (!rang && t >= landAt) { rang = true; if (ownSound && c.sound) sfx.summon(f.cardId); }
    if (t >= length) settle(); // the minion is at rest: the next beat may start while the rings and dust fade under it
    if (t >= total) finish();
  });
  // A hidden tab stops the frame clock: the wall clock guarantees the end either way.
  const wall = setTimeout(finish, (delay + total) / spd + 600);
  live.add(finish);
}

/**
 * WARM-UP, once at boot (`Game.tsx`): so the FIRST hand summon has no long frame. Paints the textures, builds one
 * scene and uploads every texture to each FX canvas as it comes up.
 */
let warmed = false;
export function warmHandSummonFx(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const tex = handSummonTextures();
  if (!tex) return;
  const first = acquire();
  if (first) pool.push(first);
  const all = handSummonTextureList(tex);
  pixiFx.onRendererReady((renderer) => {
    const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } }).texture;
    if (!system?.initSource) return;
    // One upload per macrotask, so the warm-up never makes a long frame of its own.
    let i = 0;
    const step = (): void => {
      if (i >= all.length) return;
      try { system.initSource!(all[i]!.source); } catch { /* a lost context: the first draw uploads it as before */ }
      i += 1;
      setTimeout(step, 0);
    };
    setTimeout(step, 0);
  });
  void pixiFx.ensureUnderSlot();
  // End Combat / Return to Shop: nothing from the fight may stay on screen (R-COMBAT-HARDSTOP-01). Registered here, at
  // boot, and loaded lazily: a static import pulled the hard stop's sfx dependency into every module (and test mock)
  // that imports this file.
  void import('./combatHardStop').then((m) => { m.onCombatHardStop(clearHandSummonFx); });
}

/**
 * DEV PREVIEW (the 🃏 Hand Summon tuner): play the current look on whatever is on screen, with no real summon. The
 * first `n` hand cards fly to the right-most `n` board minions (each of those hides and re-forms in place). Returns
 * how many flights it launched; 0 when there is no hand card or no board minion to use.
 */
export function previewHandSummon(n = 1): number {
  if (typeof document === 'undefined') return 0;
  const hand = [...document.querySelectorAll<HTMLElement>('[data-zone="hand"] .card[data-uid]')];
  const board = [...document.querySelectorAll<HTMLElement>('[data-zone="warband"] [data-uid]')]
    .filter((el) => el.classList.contains('unit') || (el.classList.contains('card') && !el.closest('.unit')));
  const k = Math.min(n, hand.length, board.length);
  if (k === 0) return 0;
  const targets = board.slice(board.length - k);
  const flights: HandSummonFlight[] = [];
  for (let i = 0; i < k; i++) {
    const t = targets[i]!;
    flights.push({ handUid: hand[i]!.dataset.uid!, boardUid: t.dataset.uid!, cardId: t.dataset.card ?? hand[i]!.dataset.card });
  }
  const byUid = new Map(targets.map((el) => [el.dataset.uid!, el]));
  launchHandSummonFlights(flights, (uid) => byUid.get(uid) ?? null);
  return k;
}

/** End every flight now: the picture removed, the hand card and the minion back to their own look (the minion shows
 *  at once), no further sound. A seek, a Skip, a phase flip or an unmount calls it, so a stranded flight can never
 *  hide a minion. */
export function clearHandSummonFx(): void {
  for (const end of [...live]) end();
  live.clear();
  inFlight.clear();
  settlesAt = 0;
}
/** How many hand summons are still playing (tests, the capture tool). */
export function handSummonFxLive(): number {
  return live.size;
}
// DEV / perf bench: the capture rig and the bench read how many hand summons are playing. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __hsLive?: () => number }).__hsLive = handSummonFxLive;
}
