/**
 * A REBIRTH'S DEATH AND RETURN, playing it (R-REBIRTH-FX-01). The picture is `rebirthDraw.ts`, the card `rebirthBody.ts`, the sound
 * `rebirthSound.ts`. Like a Rise's (`riseReturn/riseFx.ts`) it adds no time of its own: the card burns from the moment it dies, and is whole
 * on the frame the return's own beat starts.
 *
 *   burnRebirth    the body died: its card is painted, taken off the board and burned down to an ember
 *   gatherRebirth  its return is `inMs` away
 *   landRebirth    the body is back
 *
 * The body that dies and the one that returns can have different uids (the Shop) and stand in different places. PERF: scenes are pooled and
 * their shaders linked at boot. A play is three draws. A card is painted twice, each on a frame of its own, never while it is drawn.
 */
import { CardFollow } from '../cardFollow';
import { FireStage, moveCard } from '../felFire/fireStage';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { canDrawRise, onRiseClear } from '../riseReturn/riseFx';
import { cardCentre, cardReady, frameBox, levelBox } from '../shardStream/cardCut';
import { CARD_W } from '../shardStream/shardDraw';
import { sfx, type SfxHandle } from '../sfx';
import { paintWhole } from '../swapPortal/portalCard';
import { RebirthBody, type BodyPose } from './rebirthBody';
import { drawRebirth, REBIRTH, REBIRTH_FUEL, settle } from './rebirthDraw';
import { wearNumbers } from './rebirthNumbers';

const POOL_MAX = 4, SETTLE_MS = 420;
class Stage extends FireStage {
  readonly body = new RebirthBody(REBIRTH_FUEL);
  constructor() { super(REBIRTH_FUEL); this.overBox.addChildAt(this.body.mesh, 0); }
  release(): void { this.unmount(); this.body.clear(); }
  override destroy(): void { this.body.destroy(); super.destroy(); }
}
const pool: Stage[] = [];

/** The Attack and Health a body comes back with. */
export interface Returning { attack: number; health: number }
interface Scene {
  uid: string; speed: number; scale: number; stage: Stage; follow: CardFollow | null; at: { x: number; y: number }; tilt: number; up: number; seed: number;
  /** Ms since the death, the picture's clock, ms since the landing (null: not yet) and to it (null: not known), all at 1x. */
  b: number; t: number; landed: number | null; left: number | null; span: number; t0: number; from: { x: number; y: number }; to: { x: number; y: number } | null;
  /** The dying card, until both its pictures are painted. */
  body: { unit: HTMLElement; card: Element; to: Element | null; undo: (() => void) | null } | null; back: Returning | null; leaves: boolean; hidden: HTMLElement | null; numbers: number[];
  sounds: (SfxHandle | null)[]; end: () => void;
}
const live = new Map<string, Scene>();
export const rebirthReturnsLive = (): number => live.size;
let seeds = 0;

/** Give the real card back. */
function show(s: Scene): void { s.hidden?.removeAttribute('data-riseout'); s.hidden?.removeAttribute('data-rebirthout'); s.hidden = null; }
function open(uid: string, speed: number, f: CardFollow): Scene {
  live.get(uid)?.end();
  const scale = f.w / CARD_W, stage = pool.pop() ?? new Stage(), { now } = f.update();
  stage.mount(scale);
  let done = false;
  const s: Scene = {
    uid, speed, scale, stage, follow: f, at: { x: now.x / scale, y: now.y / scale }, tilt: now.tilt, up: 0, seed: 1 + (seeds++ % 7) * 5, b: 0, t: 0, landed: null, left: null, span: 1, t0: 0,
    from: { x: 0, y: 0 }, to: null, body: null, back: null, leaves: false, hidden: null, numbers: [-45, 82, 44, 82], sounds: [],
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall); stop();
      if (live.get(s.uid) === s) live.delete(s.uid);
      s.body?.undo?.();
      show(s);
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(() => s.end(), 20000); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    const step = dt * (s.speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    s.b += step;
    if (s.landed !== null) s.landed += step; else if (s.left !== null) s.left = Math.max(0, s.left - step);
    if (s.landed !== null ? s.landed > REBIRTH.glow : s.left === null ? s.b > (s.leaves ? REBIRTH.leave : REBIRTH.hang + REBIRTH.fade) : s.left <= 0 && (s.span += step) > 4000) { s.end(); return; }
    s.t = s.landed !== null ? REBIRTH.hit + s.landed : s.left === null ? Math.min(REBIRTH.rest, s.b) : s.t0 + (REBIRTH.hit - 0.01 - s.t0) * (1 - s.left / Math.max(s.span, s.left));
    frame(s);
  });
  live.set(uid, s);
  return s;
}

/** One card is painted a frame, so a board full of them costs no frame its time. */
let paintedAt = -1;
function paint(s: Scene): void {
  const { body } = s.stage, b = s.body;
  if (!b) return;
  const { unit, card } = b, now = performance.now();
  if (now - paintedAt < 3) return;
  if (!body.has(0)) {
    if (!cardReady(card)) { if (s.b > 200) s.body = null; return; }
    paintedAt = now;
    const box = levelBox(card, s.tilt), f = frameBox(card, box), picture = paintWhole(card, { box });
    if (!picture || !f) { s.body = null; return; }
    body.give(0, picture, pixiFx.renderer);
    const mid = cardCentre(f), k = CARD_W / f.w;
    s.numbers = ['.badge.atk', '.badge.hp'].flatMap((q, i) => { const el = card.querySelector(q), r = el && box(el); return r ? [(r.left + r.width / 2 - mid.x) * k, (r.top + r.height / 2 - mid.y) * k] : s.numbers.slice(i * 2, i * 2 + 2); });
    s.hidden = unit;
    unit.setAttribute('data-riseout', ''); unit.setAttribute('data-rebirthout', '');
    return;
  }
  // As it comes back: the same card with the numbers it returns with, painted while the ember waits.
  if (s.leaves || s.b < 60) return;
  if (b.to) { // the Shop's new body is already standing there, unseen
    if (!cardReady(b.to) && s.b < 400) return;
    paintedAt = now;
    s.body = null;
    const picture = paintWhole(b.to);
    if (picture) body.give(1, picture, pixiFx.renderer);
    return;
  }
  if (!s.back) return;
  if (!b.undo) { b.undo = wearNumbers(card, s.back); return; } // …and a frame for a milestone's ring to decode
  if (s.b < 200 && [...card.querySelectorAll<HTMLImageElement>('.badge[data-reborn] .msframe')].some((i) => !i.complete)) return;
  paintedAt = now;
  const picture = paintWhole(card, { box: levelBox(card, s.tilt), badges: '.badge[data-reborn]' });
  b.undo();
  s.body = null;
  if (picture) body.give(1, picture, pixiFx.renderer);
}

const pose: BodyPose = { x: 0, y: 0, s: 1, rot: 0, white: 0, mode: 1, r: 9, edge: 0 };
function frame(s: Scene): void {
  const { over, under, body } = s.stage;
  over.buf.reset(); under.buf.reset();
  if (s.to && s.landed === null) { const p = s.left! / Math.max(1, s.span), e = 1 - p * p * (3 - 2 * p); s.at.x = s.from.x + (s.to.x - s.from.x) * e; s.at.y = s.from.y + (s.to.y - s.from.y) * e; }
  else if (s.follow) { const { now } = s.follow.update(); s.at.x = now.x / s.scale; s.at.y = now.y / s.scale; }
  if (s.landed === null) paint(s);
  const seen = s.landed !== null || s.left !== null ? 1 : 1 - Math.min(1, Math.max(0, s.b - (s.leaves ? REBIRTH.leave - 300 : REBIRTH.hang)) / (s.leaves ? 300 : REBIRTH.fade));
  drawRebirth({ u: under.buf, o: over.buf }, s.t, s.b, s.at, s.seed, s.up, seen, LITE_ART, pose);
  pose.rot = s.landed === null ? s.tilt * Math.exp(-s.b / 90) : 0;
  body.draw(s.t > REBIRTH.rest ? 1 : 0, pose, s.seed, s.numbers);
  over.commit(); under.commit();
}

/**
 * A body with Rebirth has died. `unit`: its element (a `.unit`, or the Shop's copy of the card); `rest`: the middle of its slot; `back`: what
 * it returns with, or `to`: the new body that will stand there (the Shop); `returns`: false when a full board leaves it no place; `up`: which way the blow knocks it.
 */
export function burnRebirth(uid: string, unit: HTMLElement | null, o: { speed?: number | undefined; rest?: { x: number; y: number } | null; back?: Returning | null; to?: Element; returns?: boolean; up?: number } = {}): boolean {
  const speed = o.speed ?? 1, f = unit && canDrawRise(speed) ? CardFollow.of(unit, o.rest) : null;
  if (!unit || !f) return false;
  const s = open(uid, speed, f);
  s.up = o.up ?? 0; s.back = o.back ?? null; s.leaves = o.returns === false;
  // A card another effect has already taken apart (Brakka's cut, Jensen's blast) keeps that ending: only the fire is left of it.
  if (!unit.hasAttribute('data-cut') && !unit.hasAttribute('data-blown')) s.body = { unit, card: unit.querySelector('.card') ?? unit, to: o.to ?? null, undo: null };
  s.sounds.push(sfx.rebirthBurn(speed));
  return true;
}
/** Its return is `inMs` of real time away. `to`: the card that will stand there, when it is not in the same slot. */
export function gatherRebirth(uid: string, inMs: number, to: Element | null = null): void {
  const s = live.get(uid);
  if (!s || s.landed !== null || s.left !== null) return;
  s.left = s.span = Math.max(1, inMs * s.speed);
  s.t0 = s.t;
  const f = to ? CardFollow.of(to) : null;
  if (f) { s.from = { ...s.at }; s.to = { x: f.x0 / s.scale, y: f.y0 / s.scale }; }
  s.sounds.push(sfx.rebirthBack(s.left, s.speed));
}
/** It is back: `unit` is the new body (its card is whole from this frame), `died` the uid it fell under. */
export function landRebirth(unit: HTMLElement | null, o: { died: string; speed?: number | undefined; rest?: { x: number; y: number } | null }): void {
  const speed = o.speed ?? 1, was = live.get(o.died), f = unit && canDrawRise(speed) ? CardFollow.of(unit, o.rest) : null;
  if (!f) { was?.end(); return; }
  if (!was || was.left === null) sfx.rebirthBack(0, speed);
  const s = was ?? open(o.died, speed, f);
  s.follow = f;
  s.scale = f.w / CARD_W;
  s.stage.overBox.scale.set(s.scale); s.stage.underBox.scale.set(s.scale);
  s.body?.undo?.(); s.body = null; s.to = null;
  show(s);
  s.landed = 0;
  f.own(moveCard(f.card, SQUEEZE, SETTLE_MS, speed));
}
/** The card's own squeeze as it lands. */
const SQUEEZE: Keyframe[] = Array.from({ length: 43 }, (_, i) => ({ scale: i === 42 ? '1' : settle(i * 10).toFixed(4) }));

/** End every one now, with its sound: a seek, a reset, the hard stop, leaving the Shop. */
export function clearRebirths(): void { for (const s of [...live.values()]) { for (const h of s.sounds) h?.stop(); s.end(); } }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): one scene built, its shaders linked on the canvases they draw on, its sounds decoded. */
export function warmRebirthReturn(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmRebirth();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { if (pool.length === 0) pool.push(new Stage()); const p = pool[0]!; if (slot === 'under') p.under.link(renderer); else { p.over.link(renderer); p.body.link(renderer); } }, 0);
  });
  onRiseClear(clearRebirths);
}

// DEV / perf bench: where each one on screen has got to. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __rebirthT?: () => number[] }).__rebirthT = () => [...live.values()].map((s) => Math.round(s.t));
}
