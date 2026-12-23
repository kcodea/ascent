/**
 * THE MEDALLION THAT FLIES when a stat reaches a milestone (R-MILESTONE-LOCKIN-01). The real badge is hidden and a copy
 * of it, built from the same markup and styles, lifts off, turns over, takes on its new parts and slaps back down.
 *
 * It lives in its own layer just above the FX canvas, so the light is always BEHIND it and its number stays readable.
 * One updater on the FX clock moves every flight: all badges are measured first, then all copies are moved, and only
 * `transform`, `opacity` and `visibility` change per frame. The light is the bound def (`lockInDraw.ts`), started and
 * stopped with the copy.
 *
 * Several at once ripple left to right and lift less, so they never pile up.
 */
import type { StatKind } from '../choreo/statMilestones';
import { combatHeld } from '../combatHold';
import { absoluteCssUrl } from '../floatConfig';
import { pixiFx } from '../pixiFx';
import { publicArt } from '../phoneArt';
import { stageHost, stageScale, xToStage, yToStage } from '../stage';
import { handLockInShot, type LockInShot } from './lockInDraw';
import { LOCK_IN_END_MS, LOCK_MS, PARTS_MS, SLAP_MS, liftFor, lockInPose, partAngles, partOut, RING_R, thudAt } from './lockInPose';
import { claimPopSlot } from './popStack';

/** Flights that start within this of each other are one moment. */
const BATCH_MS = 140;
/** One minion to the next, and a minion's second stat after its first. */
const UNIT_LAG_MS = 38;
const STAT_LAG_MS = 55;
/** The copy is laid out this much bigger and scaled down, so its number is still sharp at its biggest. */
const SHARP = 2.5;
/** The medallion's thickness, px, and how many slices draw its edge (fewer when a whole board goes). */
const THICK = 7.5;
const SLICES = 6;
const SLICES_MANY = 3;
/** The ring in the frame art, as fractions of the art: its centre and its rim. */
const RING_ART: Record<StatKind, { x: number; y: number; r: number }> = {
  attack: { x: 0.484, y: 0.439, r: 0.399 },
  health: { x: 0.484, y: 0.441, r: 0.4 },
};
const RING_ART_6: Record<StatKind, { x: number; y: number; r: number }> = {
  attack: { x: 0.497, y: 0.436, r: 0.378 },
  health: { x: 0.495, y: 0.483, r: 0.375 },
};

/** What a copy of a medallion is made from. */
interface CoinLook {
  badge: HTMLElement;
  stat: StatKind;
  /** The tier it reached, and the one it wore. */
  tier: number;
  from: number;
  /** The number it showed before. */
  fromText: string;
}
export interface CoinLaunch extends CoinLook {
  /** The fight's speed (1 in the Shop). */
  speed: number;
  /** Start the light, following `at` (the badge's live screen point). `first` is true for one flight of a moment, so a
   *  batch sounds once. Returns its stop, or null when it cannot play. */
  light: (at: () => { x: number; y: number } | null, first: boolean) => (() => void) | null;
  /** The parts lock on. */
  onLock: (first: boolean) => void;
}

interface Batch { at: number; cards: Map<HTMLElement, number>; count: number; lit: boolean; locked: boolean; /** Minions already flying, and whether both stats of one were. */ near: number; nearBoth: boolean }
/** A copy on the stage, and where it is. */
interface Coin extends CoinLook {
  /** ms into the flight; negative while it waits its turn. */
  t: number;
  k: number;
  shot: LockInShot;
  at: { x: number; y: number };
  el: HTMLElement;
  spin: HTMLElement;
  shade: HTMLElement;
  old: HTMLElement;
  fresh: HTMLElement;
  value: HTMLElement | null;
  hot: HTMLElement;
  glint: HTMLElement;
  parts: HTMLElement[];
  whole: boolean;
  /** The landed medallion: an exact copy of the resting badge, from the slap on. */
  seat: HTMLElement | null;
  seatHot: HTMLElement | null;
  seatW: number;
  seatH: number;
  /** How far its card leans, radians (a fanned hand, a tilting drag). */
  lean: number;
  /** Its card's top left corner on screen. */
  cardAt: { x: number; y: number } | null;
}
interface Flight extends CoinLaunch, Coin {
  card: HTMLElement;
  uid: string | undefined;
  /** The badge's own size on its card. */
  own: number;
  /** Gives the hidden badge back. */
  show: () => void;
  batch: Batch;
  stop: (() => void) | null;
  did: { start: boolean; lock: boolean; slap: boolean };
}

const flights: Flight[] = [];
let batch: Batch | null = null;
let layer: HTMLElement | null = null;
let stopTicking: (() => void) | null = null;

/** Hide a badge while its medallion flies. The hiding is an ANIMATION, not a style or a class: the game clones cards (a
 *  destroyed card's ghost, a Shop deal's), and a clone copies styles but not animations, so a ghost keeps its badge. */
function hide(badge: HTMLElement): () => void {
  badge.setAttribute('data-ms-fly', '');
  const a = badge.animate?.([{ visibility: 'hidden' }, { visibility: 'hidden' }], { duration: 1, fill: 'forwards' });
  return () => { a?.cancel(); badge.removeAttribute('data-ms-fly'); };
}

/** Is this badge's medallion in the air (so the badge itself is hidden)? */
export function medallionAway(badge: HTMLElement | null): boolean {
  return badge?.hasAttribute('data-ms-fly') ?? false;
}

const art = (stat: StatKind, tier: number): string => publicArt(`frames/milestone-${stat === 'attack' ? 'atk' : 'hp'}-${tier}.webp`);
const ringOf = (stat: StatKind, tier: number): { x: number; y: number; r: number } => (tier >= 6 ? RING_ART_6 : RING_ART)[stat];
const pct = (n: number): string => `${(n * 100).toFixed(1)}%`;

function node(cls: string, parent: HTMLElement): HTMLElement {
  const el = document.createElement('span');
  el.className = cls;
  parent.appendChild(el);
  return el;
}

/** One version of the medallion: its edge slices, then the badge's own layers (tint disc, frame art, number). */
function face(f: CoinLook, tier: number, text: string, slices: number, parent: HTMLElement): HTMLElement {
  const src = art(f.stat, tier);
  const el = node(`${f.badge.className} mscoin-face`, parent);
  el.dataset.milestone = String(tier);
  for (let i = 0; i < slices; i++) {
    const e = node('mscoin-edge', el);
    e.style.setProperty('--art', absoluteCssUrl(src)); // R-ASSET-CSSVAR-01
    e.style.setProperty('--z', `${(THICK * (i / (slices - 1) - 0.5)).toFixed(2)}px`);
    e.style.setProperty('--lit', String(Math.round(25 + 60 * Math.sin(Math.PI * (0.15 + (0.75 * i) / (slices - 1))))));
  }
  // The badge's own classes, so every frame, tint and number style (and the owner's tuned values) applies to the copy.
  const top = node(`${f.badge.className} mscoin-top`, el);
  top.dataset.milestone = String(tier);
  node('mstint', top);
  const img = document.createElement('img');
  img.className = 'msframe';
  img.alt = '';
  img.decoding = 'sync';
  img.src = src;
  top.appendChild(img);
  const value = node('value', top);
  value.textContent = text;
  return el;
}

/** The wedge of the frame art round direction `a`, outside the ring: one part of the medallion. Cut with one shape (out
 *  along the edge of the wedge, back along the ring): a soft gradient mask here cost a 68 ms GPU stall. */
function partNode(f: CoinLook, i: number, angles: readonly number[], parent: HTMLElement): HTMLElement {
  const a = angles[i]!;
  const tau = Math.PI * 2;
  let lo = Math.PI;
  let hi = Math.PI;
  for (const b of angles) {
    if (b === a) continue;
    const d = (((b - a) % tau) + tau) % tau;
    hi = Math.min(hi, d / 2);
    lo = Math.min(lo, (tau - d) / 2);
  }
  const ring = ringOf(f.stat, f.tier);
  const steps = 24;
  const pts: string[] = [];
  const arc = (r: number, s: number): void => {
    const q = a - lo + ((lo + hi) * s) / steps;
    pts.push(`${pct(ring.x + Math.cos(q) * r)} ${pct(ring.y + Math.sin(q) * r)}`);
  };
  for (let s = 0; s <= steps; s++) arc(1.6, s);
  for (let s = steps; s >= 0; s--) arc(ring.r + 0.012, s);
  const holder = node(`${f.badge.className} mscoin-part`, parent);
  holder.dataset.milestone = String(f.tier);
  const img = document.createElement('img');
  img.className = 'msframe';
  img.alt = '';
  img.decoding = 'sync';
  img.src = art(f.stat, f.tier);
  img.style.clipPath = `polygon(${pts.join(',')})`;
  holder.appendChild(img);
  return holder;
}

/** The badge to ride: its live screen box's centre. Null when it is gone. */
function centre(badge: HTMLElement): { x: number; y: number; w: number } | null {
  if (!badge.isConnected) return null;
  const r = badge.getBoundingClientRect();
  return r.width > 0 && r.height > 0 ? { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width } : null;
}

/** How big a card is drawn against its laid-out size. A card in hand leans, and a leaning card's screen box is bigger than
 *  the card, so the lean is taken back out: a box of w by h turned by `a` and scaled by `s` measures s(w cos a + h sin a)
 *  wide. (Solving for the lean from the box alone fails on a nearly square card: one in a fight came out 13% too big.) */
export function cardScale(card: HTMLElement, lean: number): number {
  const w = card.offsetWidth;
  const h = card.offsetHeight;
  const r = card.getBoundingClientRect();
  if (!(w > 0) || !(r.width > 0)) return 1;
  return r.width / (w * Math.cos(lean) + h * Math.abs(Math.sin(lean))) / (stageScale() || 1);
}

/** How big the badge's MEDALLION is drawn on its card against its authored 60 px, with any pop playing on it left out.
 *  Never from the badge's own box: that is the narrower number pill under the art, and a copy sized from it flew at 72%
 *  and blipped up to full size when the real badge came back (owner report 2026-12-18). */
function badgeScale(badge: HTMLElement): number {
  const own = Number.parseFloat(getComputedStyle(badge).scale);
  return Number.isFinite(own) && own > 0 ? own : 1;
}

/** How far a card leans on screen: the line through its two stat badges, which is level on a card that stands straight. */
function leanOf(card: HTMLElement): number {
  const l = card.querySelector<HTMLElement>('.badge.atk');
  const r = card.querySelector<HTMLElement>('.badge.hp');
  const a = l && centre(l);
  const b = r && centre(r);
  return a && b && b.x > a.x ? Math.atan2(b.y - a.y, b.x - a.x) : 0;
}

/**
 * The medallion as it LANDS: the resting badge itself, copied whole (glow, shading, tint, art, number), at its own size
 * and flat. The flying copy is drawn for depth and for size, so it never matched to the pixel and the look shifted when
 * the real badge came back (owner 2026-12-18). Swapped in on the slap, under the flash, so nothing is left to change.
 */
function seatCopy(f: Coin): void {
  const seat = f.badge.cloneNode(true) as HTMLElement;
  seat.removeAttribute('data-ms-fly');
  seat.classList.add('mscoin-seat');
  const cs = getComputedStyle(f.badge);
  f.seatW = Number.parseFloat(cs.width) || f.badge.offsetWidth || 60;
  f.seatH = Number.parseFloat(cs.height) || f.badge.offsetHeight || 60;
  Object.assign(seat.style, { width: `${f.seatW}px`, height: `${f.seatH}px`, left: '0', top: '0', scale: '1' });
  const hot = f.hot.cloneNode() as HTMLElement;
  const frame = seat.querySelector<HTMLImageElement>('.msframe');
  if (frame) { frame.decoding = 'sync'; frame.after(hot); } else seat.appendChild(hot);
  f.seat = seat;
  f.seatHot = hot;
  f.value = seat.querySelector<HTMLElement>('.value');
  f.el.replaceWith(seat);
}

/** Build a copy of a medallion in `parent`, at rest at screen point `at`. */
function buildCoin(f: CoinLook, parent: HTMLElement, at: { x: number; y: number }, k: number, t: number, slices: number): Coin {
  const el = node('mscoin', parent);
  const shade = node('mscoin-shade', el);
  const spin = node('mscoin-spin', el);
  const old = face(f, f.from, f.fromText, slices, spin);
  const fresh = face(f, f.tier, '', slices, spin);
  const ring = ringOf(f.stat, f.tier);
  fresh.style.setProperty('--ring', `circle(${pct(ring.r)} at ${pct(ring.x)} ${pct(ring.y)})`);
  fresh.classList.add('bare');
  const top = fresh.querySelector<HTMLElement>('.mscoin-top')!;
  const value = fresh.querySelector<HTMLElement>('.value');
  const hot = document.createElement('img');
  hot.className = 'mscoin-hot';
  hot.alt = '';
  hot.decoding = 'sync';
  hot.src = art(f.stat, f.tier);
  top.appendChild(hot);
  const shine = node('mscoin-shine', top);
  const glint = node('mscoin-glint', shine);
  if (value) top.appendChild(value); // the number stays on top of the light on the metal
  const angles = partAngles(f.stat, f.tier);
  const parts = angles.map((_, i) => partNode(f, i, angles, el));
  return {
    badge: f.badge, stat: f.stat, tier: f.tier, from: f.from, fromText: f.fromText,
    t, k, at, shot: { t, x: 0, y: 0, k, stat: f.stat, tier: f.tier, ...liftFor(1, false) },
    el, spin, shade, old, fresh, value, hot, glint, parts, whole: false, seat: null, seatHot: null, seatW: 60, seatH: 60, lean: 0, cardAt: null,
  };
}

/** A medallion that takes off among others keeps to the row's smaller lift, though it crossed a moment later. */
function inTheAir(): { near: number; nearBoth: boolean } {
  const near = new Set(flights.map((x) => x.card)).size;
  return { near, nearBoth: flights.length > near };
}

/** Fly one badge's medallion. Returns false when it cannot (nothing on screen to fly). */
export function launchMedallion(f: CoinLaunch): boolean {
  const card = f.badge.closest<HTMLElement>('.card');
  if (!card || !f.badge.isConnected || combatHeld() || card.classList.contains('dragsrc')) return false;
  if (launching.push({ f, card }) === 1) queueMicrotask(launchAll);
  return true;
}

/**
 * Several stats cross on one step. Each launch measures its card and then builds a coin on the stage, so launching them
 * one at a time laid the page out again for every coin. They are all measured, then all built, still before the frame is
 * drawn (R-PERF-COIN-BATCH-01).
 */
const launching: { f: CoinLaunch; card: HTMLElement }[] = [];
/** Exported for tests: the game runs it itself, at the end of the step that launched them. */
export function launchAll(): void {
  const ready = launching.splice(0).flatMap(({ f, card }) => {
    const here = combatHeld() ? null : centre(f.badge);
    if (!here) return [];
    const own = badgeScale(f.badge);
    return [{ f, card, here, own, k: cardScale(card, leanOf(card)) * own }];
  });
  for (const r of ready) build(r);
}

function build({ f, card, here, own, k }: { f: CoinLaunch; card: HTMLElement; here: { x: number; y: number }; own: number; k: number }): void {
  for (const x of [...flights]) if (x.badge === f.badge) end(x); // a higher milestone takes over from one in the air

  const now = performance.now();
  if (!batch || now - batch.at > BATCH_MS) batch = { at: now, cards: new Map(), count: 0, lit: false, locked: false, ...inTheAir() };
  const nth = batch.cards.get(card) ?? 0;
  batch.cards.set(card, nth + 1);
  const order = [...batch.cards.keys()].indexOf(card);
  const delay = order * UNIT_LAG_MS + nth * STAT_LAG_MS;
  const many = batch.count++ >= 3;

  layer ??= node('mscoins', stageHost());
  if (!layer.isConnected) stageHost().appendChild(layer);
  const flight: Flight = {
    ...f,
    ...buildCoin(f, layer, here, k, -delay, many ? SLICES_MANY : SLICES),
    card, uid: card.dataset.uid, own, show: hide(f.badge), batch, stop: null, did: { start: false, lock: false, slap: false },
  };
  flights.push(flight);
  pose(flight);
  stopTicking ??= pixiFx.addUpdater(tick);
}

function end(f: Flight): void {
  const i = flights.indexOf(f);
  if (i < 0) return;
  flights.splice(i, 1);
  f.stop?.();
  f.el.remove();
  f.seat?.remove();
  f.show();
  if (flights.length === 0) { stopTicking?.(); stopTicking = null; batch = null; }
}

/** Put every medallion in the air back on its card, now. */
export function groundMedallions(): void {
  launching.length = 0;
  for (const f of [...flights]) end(f);
}

/** Picked up, its card is the `.dragcard` in the player's hand (there is only ever one). */
const lifted = (badge: HTMLElement): boolean => badge.closest('.dragcard') !== null;

/**
 * Where this medallion's badge is now. A minion can be picked up, played from hand, moved or dropped mid-flight, and each
 * of those draws it as a DIFFERENT element: the card in the player's hand, then a new card in its new row. The medallion
 * moves over to that one and carries on. Null when the minion is gone (sold, destroyed): the flight ends with it.
 */
function follow(f: Flight): { x: number; y: number } | null {
  const held = (): boolean => f.card.classList.contains('dragsrc');
  const here = held() ? null : centre(f.badge);
  if (here) return here;
  const sel = f.stat === 'attack' ? '.badge.atk' : '.badge.hp';
  const next = (held() ? document.querySelector<HTMLElement>(`.dragcard .card ${sel}`) : null)
    ?? (f.uid === undefined ? null : document.querySelector<HTMLElement>(`[data-zone] .card[data-uid="${f.uid}"]:not(.dragsrc) ${sel}`));
  const card = next?.closest<HTMLElement>('.card');
  const at = next && centre(next);
  if (!next || !card || !at) return null;
  f.show();
  f.badge = next;
  f.card = card;
  f.show = hide(next);
  f.own = badgeScale(next);
  return at;
}

function tick(dtMs: number): void {
  if (combatHeld()) { groundMedallions(); return; }
  // Measure everything first, then move everything: one layout a frame however many are flying.
  const gone: Flight[] = [];
  for (const f of flights) {
    const c = follow(f);
    if (!c) gone.push(f);
    else { f.at = c; f.cardAt = f.card.getBoundingClientRect(); f.lean = leanOf(f.card); f.k = cardScale(f.card, f.lean) * f.own; f.shot.k = f.k; } // live: a card may still be settling from a pop or a lift
  }
  for (const f of gone) end(f);
  layer?.classList.toggle('lifted', flights.some((f) => lifted(f.badge)));
  for (const f of [...flights]) {
    f.t += dtMs * f.speed;
    const { batch: b, shot } = f;
    shot.t = f.t;
    if (f.t < LOCK_MS) Object.assign(shot, liftFor(b.cards.size + b.near, b.nearBoth || b.count > b.cards.size));
    if (!f.did.start && f.t >= 0) {
      f.did.start = true;
      f.stop = handLockInShot(shot, () => f.light(() => (flights.includes(f) ? f.at : null), !b.lit));
      b.lit = true;
    }
    if (!f.did.lock && f.t >= LOCK_MS) { f.did.lock = true; f.onLock(!b.locked); b.locked = true; }
    if (!f.did.slap && f.t >= SLAP_MS) { f.did.slap = true; seatCopy(f); thud(f); }
    if (f.t >= LOCK_IN_END_MS) end(f);
    else pose(f);
  }
}

const deg = (r: number): string => `${((r * 180) / Math.PI).toFixed(2)}deg`;

/** The number keeps rolling on the real badge underneath; the copy shows the same digits. */
function showDigits(f: Coin): void {
  const live = f.badge.querySelector<HTMLElement>('.value');
  if (!live || !f.value || live.textContent === f.value.textContent) return;
  f.value.textContent = live.textContent;
  if (live.dataset.fit) f.value.dataset.fit = live.dataset.fit; else delete f.value.dataset.fit;
}

/** Move one copy to where it is at its own clock. */
function pose(f: Coin): void {
  const dir = f.stat === 'attack' ? -1 : 1;
  const p = lockInPose(f.t, dir, f.shot);
  const x = xToStage(f.at.x) + p.ox * f.k;
  const y = yToStage(f.at.y) + p.oy * f.k;
  if (f.seat) {
    const tilt = Math.abs(p.th) < 0.002 ? '' : ` perspective(340px) rotate3d(${Math.cos(p.ax).toFixed(4)}, ${Math.sin(p.ax).toFixed(4)}, 0, ${deg(p.th)})`;
    const k = f.k * p.s;
    const left = x - f.seatW / 2;
    const top = y - f.seatH / 2;
    const s = f.seat.style;
    if (f.cardAt && !tilt && Math.abs(k - 1) < 0.003 && Math.abs(f.lean) < 0.002) {
      // At rest the browser puts the CARD on whole pixels and draws the badge at its offset in it. Built the same way, the
      // copy falls on the same pixels; placed any other way it sat up to 1 px off and stepped when the real one came back.
      const cx = xToStage(f.cardAt.x);
      const cy = yToStage(f.cardAt.y);
      s.left = `${(left - cx).toFixed(2)}px`;
      s.top = `${(top - cy).toFixed(2)}px`;
      s.transform = `translate(${Math.round(cx)}px, ${Math.round(cy)}px)`;
    } else {
      s.left = s.top = '0px';
      s.transform = `translate(${left.toFixed(2)}px, ${top.toFixed(2)}px) rotate(${deg(f.lean)}) scale(${k.toFixed(4)})${tilt}`;
    }
    f.seatHot!.style.opacity = (0.55 * p.flash).toFixed(3);
    f.seatHot!.style.display = p.flash < 0.01 ? 'none' : '';
    showDigits(f);
    return;
  }
  f.el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${deg(f.lean)}) scale(${((f.k * p.s) / SHARP).toFixed(4)})`;
  f.spin.style.transform = `rotate(${deg(p.rot)}) rotate3d(${Math.cos(p.ax).toFixed(4)}, ${Math.sin(p.ax).toFixed(4)}, 0, ${deg(p.th)})`;
  const isNew = p.face === 'new';
  f.old.style.visibility = isNew ? 'hidden' : 'visible';
  f.fresh.style.visibility = isNew ? 'visible' : 'hidden';
  f.spin.classList.toggle('flat', Math.abs(p.th) < 0.04);
  const up = Math.max(0, p.z);
  f.shade.style.opacity = up < 0.03 ? '0' : (0.85 - 0.25 * Math.min(1, up)).toFixed(3);
  f.shade.style.transform = `translate(${((19 * up * SHARP) / p.s).toFixed(1)}px, ${((29 * up * SHARP) / p.s).toFixed(1)}px)`;
  f.hot.style.opacity = (0.55 * p.flash).toFixed(3);
  const g = p.glint;
  f.glint.style.opacity = g > 0 && g < 1 ? '0.55' : '0';
  f.glint.style.transform = `translateX(${(-70 + 200 * Math.max(0, g)).toFixed(1)}%)`;
  if (isNew) showDigits(f);
  if (isNew && !p.bare && !f.whole) { f.whole = true; f.fresh.classList.remove('bare'); }
  const angles = partAngles(f.stat, f.tier);
  for (let i = 0; i < f.parts.length; i++) {
    const el = f.parts[i]!;
    const on = f.t > PARTS_MS && f.t < LOCK_MS;
    const out = partOut(f.t, i);
    el.style.opacity = on ? Math.min(1, (1 - out) / 0.25).toFixed(3) : '0';
    if (!on) continue;
    const far = RING_R * 2.5 * out * SHARP;
    el.style.transform = `translate(${(Math.cos(angles[i]!) * far).toFixed(1)}px, ${(Math.sin(angles[i]!) * far).toFixed(1)}px) scale(${(1 + 0.35 * out).toFixed(3)})`;
  }
}

/** The card under it takes the hit. Added on top of whatever the card is already doing. */
function thud(f: Flight): void {
  const dir = f.stat === 'attack' ? -1 : 1;
  const frames: Keyframe[] = [];
  const ms = 320;
  for (let i = 0; i <= 12; i++) {
    const fade = 1 - i / 12;
    const q = thudAt((ms * i) / 12, dir);
    frames.push({ transform: `translateY(${(q.y * fade).toFixed(2)}px) rotate(${deg(q.rot * fade)}) scale(${(1 + (q.s - 1) * fade).toFixed(4)})` });
  }
  try {
    const a = f.card.animate(frames, { duration: ms / f.speed, composite: 'add' });
    const slot = claimPopSlot(f.card, a);
    a.addEventListener('finish', slot.release);
    a.addEventListener('cancel', slot.release);
  } catch { /* no additive animations here: the card simply holds still */ }
}

/** How long each is held: a pose replaced before the GPU has drawn it warms nothing. */
const WARM_HOLD_MS = 50;
/** The poses that between them draw everything a medallion ever draws: the turn, the flying parts, the flash and glint. */
const WARM_POSES = [60, 130, 220, 260, LOCK_MS + 20, LOCK_MS + 70, SLAP_MS + 5, SLAP_MS + 120];
/**
 * Draw one medallion through its whole motion, unseen, behind the boot splash (`bootWarm.ts`). The first one a session
 * draws makes the GPU build programs for its masks and cut-outs, 130-210 ms each, which landed on the takeoff and again
 * on the slap (measured 2026-12-18). Resolves when it is done. Never rejects.
 */
export async function warmMedallion(): Promise<void> {
  if (typeof document === 'undefined') return;
  const host = node('mscoins mscoins-warm', document.getElementById('stage') ?? document.body);
  try {
    const urls = (['attack', 'health'] as const).map((stat) => art(stat, 3));
    await Promise.all(urls.map((src) => { const img = new Image(); img.src = src; return img.decode().catch(() => undefined); }));
    const coins = (['attack', 'health'] as const).map((stat, i) => {
      const badge = document.createElement('span');
      badge.className = `badge ${stat === 'attack' ? 'atk' : 'hp'} up`;
      node('value', badge).textContent = '150';
      return buildCoin({ badge, stat, tier: 3, from: 2, fromText: '149' }, host, { x: 300 + i * 300, y: 300 }, i === 0 ? 1 : 1.6, 0, SLICES);
    });
    for (const t of WARM_POSES) {
      for (const c of coins) { c.t = t; pose(c); }
      await new Promise((r) => setTimeout(r, WARM_HOLD_MS));
    }
  } finally { host.remove(); }
}
