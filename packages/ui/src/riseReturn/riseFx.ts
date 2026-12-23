/**
 * A RISE'S DEATH AND RETURN, playing it (R-FX-RISE-RETURN-01). The picture is `riseDraw.ts`. It adds no time to a fight: the
 * break starts when the body dies, and the gather ends on the frame the return's own beat starts.
 *
 *   breakRise   the body died: its card is painted, taken off the board and drawn in pieces
 *   gatherRise  its return is `inMs` away (an Echo may have played for seconds in between: the pieces hang there until then)
 *   leanRises   a minion appeared beside a place that waits for its own summons
 *   landRise    the body is back
 *
 * The body that dies and the one that returns can have different uids (the Shop) and stand in different places: the gather goes
 * to where the new one stands. PERF: scenes are pooled and their shaders linked at boot (`warmRiseReturn`). A play is four draws.
 */
import { Container, type Renderer } from 'pixi.js';
import type { RiseTint } from '@game/core';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { cardReady, CutCard, levelBox, paintCard } from '../shardStream/cardCut';
import { CARD_W } from '../shardStream/shardDraw';
import { sfx, type SfxHandle } from '../sfx';
import type { RiseAhead } from './riseAhead';
import { drawGather, drawLand, drawMist, drawnIn, drawWait, ghostPose, piecePose, waitPiece, type Wait, RISE, RISE_CARD, RISE_FUEL, RISE_HUES, type RiseHue } from './riseDraw';

/** Above this playback speed (a Skip) nothing is drawn. */
const MAX_SPEED = 8;
const POOL_MAX = 4;

class Stage {
  private readonly root = new Container();
  /** Under the pieces, and over them. */
  readonly low = new FireLayer(RISE_FUEL, 400);
  readonly high = new FireLayer(RISE_FUEL, 400);
  private readonly slot = new Container();
  private cards: { pieces: CutCard; ghost: CutCard } | null = null;
  private hue: RiseHue = 'green';
  private off: (() => void) | null = null;
  constructor() { this.root.addChild(this.low.mesh, this.slot, this.high.mesh); }
  mount(scale: number, hue: RiseHue): { pieces: CutCard; ghost: CutCard } {
    this.root.scale.set(scale);
    this.hue = hue;
    this.cards = cards[hue].pop() ?? { pieces: new CutCard(RISE_CARD[hue]), ghost: new CutCard(RISE_CARD[hue]) };
    this.slot.addChild(this.cards.ghost.mesh, this.cards.pieces.mesh);
    this.off = pixiFx.mountLayer(this.root, 'under');
    return this.cards;
  }
  rescale(scale: number): void { this.root.scale.set(scale); }
  link(renderer: Renderer): void { this.low.link(renderer); }
  release(): void {
    this.off?.(); this.off = null;
    this.low.clear(); this.high.clear();
    const c = this.cards;
    this.cards = null;
    if (!c) return;
    for (const m of [c.pieces, c.ghost]) { this.slot.removeChild(m.mesh); m.clear(); m.mesh.position.set(0, 0); m.mesh.rotation = 0; }
    if (cards[this.hue].length < 2) cards[this.hue].push(c); else { c.pieces.destroy(); c.ghost.destroy(); }
  }
  destroy(): void { this.release(); this.low.destroy(); this.high.destroy(); this.root.destroy(); }
}
const cards: Record<RiseHue, { pieces: CutCard; ghost: CutCard }[]> = { green: [], blue: [], red: [] };
const pool: Stage[] = [];

interface Scene {
  uid: string; hue: RiseHue; speed: number; scale: number; stage: Stage; follow: CardFollow | null; at: { x: number; y: number }; tilt: number;
  /** Ms since the break, since the landing (null: not yet), and to the landing (null: not known), all at 1x. */
  b: number; landed: number | null; left: number | null; span: number; from: { x: number; y: number }; to: { x: number; y: number } | null;
  /** The dying card, until it is painted and drawn in pieces. */
  body: { unit: HTMLElement; card: Element } | null; picture: HTMLCanvasElement | null; hidden: HTMLElement | null;
  /** Its Echo summons before it returns, or it cannot return: the two souls wait, not the pieces. Null: the plain return. */
  wait: Wait | null;
  slam: SfxHandle | null; slammed: boolean; end: () => void;
}
const live = new Map<string, Scene>();
export const riseReturnsLive = (): number => live.size;

const calm = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Can a Rise be drawn at this speed? Never with reduced motion. */
export const canDrawRise = (speed: number): boolean => typeof document !== 'undefined' && pixiFx.renderer !== null && speed > 0 && speed <= MAX_SPEED && !calm();

function open(uid: string, hue: RiseHue, speed: number, f: CardFollow): Scene {
  live.get(uid)?.end();
  const scale = f.w / CARD_W, stage = pool.pop() ?? new Stage(), art = stage.mount(scale, hue), now = f.update().now;
  let done = false;
  const s: Scene = {
    uid, hue, speed, scale, stage, follow: f, at: { x: now.x / scale, y: now.y / scale }, tilt: now.tilt, b: 0, landed: null, left: null, span: 0,
    from: { x: 0, y: 0 }, to: null, body: null, picture: null, hidden: null, wait: null, slam: null, slammed: false,
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall); stop();
      if (live.get(s.uid) === s) live.delete(s.uid);
      s.hidden?.removeAttribute('data-riseout');
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(() => s.end(), 20000); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    const step = dt * (s.speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    s.b += step;
    if (s.landed !== null) s.landed += step; else if (s.left !== null) s.left = Math.max(0, s.left - step);
    if (s.landed !== null ? s.landed > RISE.land : s.left === null ? s.b > (s.wait?.leaves ? RISE.leave : RISE.hang + RISE.fade) : s.left <= 0 && (s.span += step) > 4000) { s.end(); return; }
    frame(s, art);
  });
  live.set(uid, s);
  return s;
}

/** One card is painted a frame, so a board full of them breaking at once costs no frame its time. */
let paintedAt = -1;
function takeApart(s: Scene, pieces: CutCard): void {
  if (!s.body) return;
  const { unit, card } = s.body, now = performance.now();
  if (now - paintedAt < 3 || !cardReady(card)) { if (s.b > 200) s.body = null; return; }
  paintedAt = now;
  s.body = null;
  s.picture = paintCard(card, false, levelBox(card, s.tilt));
  if (!s.picture) return;
  pieces.setCard(s.picture, null);
  s.hidden = unit;
  unit.setAttribute('data-riseout', '');
}

function frame(s: Scene, { pieces, ghost }: { pieces: CutCard; ghost: CutCard }): void {
  const { low, high } = s.stage, hue = RISE_HUES.indexOf(s.hue);
  low.buf.reset(); high.buf.reset();
  if (s.landed !== null) {
    pieces.mesh.visible = ghost.mesh.visible = false;
    if (s.follow) { const { now } = s.follow.update(); s.at.x = now.x / s.scale; s.at.y = now.y / s.scale; }
    drawLand(low.buf, s.at, s.landed, hue, LITE_ART);
  } else {
    const w = drawnIn(s.left, s.span), seen = s.left === null ? 1 - Math.min(1, Math.max(0, s.b - RISE.hang) / RISE.fade) : 1;
    if (s.to) { const p = s.left! / Math.max(1, s.span), e = 1 - p * p * (3 - 2 * p); s.at.x = s.from.x + (s.to.x - s.from.x) * e; s.at.y = s.from.y + (s.to.y - s.from.y) * e; }
    else if (s.follow) { const { now } = s.follow.update(); s.at.x = now.x / s.scale; s.at.y = now.y / s.scale; }
    takeApart(s, pieces);
    const { wait } = s;
    if (wait) drawWait(low.buf, high.buf, s.at, s.b, s.left, s.span, wait, hue, seen, LITE_ART);
    else drawMist(low.buf, high.buf, s.at, s.b, w, hue, seen, LITE_ART);
    if (s.left !== null) drawGather(high.buf, s.at, s.left, s.span, w, hue, LITE_ART);
    if (pieces.ready) {
      pieces.mesh.position.set(s.at.x, s.at.y);
      pieces.mesh.rotation = s.tilt * Math.exp(-s.b / 90);
      pieces.drawPieces((j, out) => (wait ? waitPiece : piecePose)(j, s.b, s.left, s.span, seen, out), 3);
      if (s.picture && s.b > 60) { ghost.setCard(s.picture, null); s.picture = null; } // a frame of its own
      const g = ghostPose(s.b, w, seen);
      ghost.mesh.position.set(s.at.x, s.at.y);
      ghost.drawGlow(0, 0, g.s, g.flash, wait ? g.a * Math.min(1, w * 2) ** 2 * (3 - 2 * Math.min(1, w * 2)) : g.a, 2.6);
    }
  }
  low.commit(); high.commit();
}

/** The colour a card's Rise wears, off the card itself (a `.unit`, the card, or the Shop's copy of it): the Risen Ancients' red and
 *  blue, else undefined, which is Rise's own green. The one reading of it, so no path can forget to ask. */
export function riseTintOf(el: Element | null): RiseTint | undefined {
  const has = (t: RiseTint): boolean => !!el && (el.matches(`.risetint-${t}`) || el.querySelector(`.risetint-${t}`) !== null);
  return has('red') ? 'red' : has('blue') ? 'blue' : undefined;
}
/** A body with Rise has died. `unit`: its element (a `.unit`, or the Shop's copy of the card); `rest`: the middle of its slot; `ahead`:
 *  what the log says comes next, which only picks the picture (`riseAhead.ts`). */
export function breakRise(uid: string, unit: HTMLElement | null, o: { tint?: RiseTint | undefined; speed?: number | undefined; rest?: { x: number; y: number } | null; ahead?: RiseAhead | undefined } = {}): boolean {
  const speed = o.speed ?? 1, f = unit && canDrawRise(speed) ? CardFollow.of(unit, o.rest) : null;
  if (!unit || !f) return false;
  const s = open(uid, o.tint ?? riseTintOf(unit) ?? 'green', speed, f);
  if (o.ahead && (o.ahead.summons || !o.ahead.returns)) s.wait = { leaves: !o.ahead.returns, leans: [] };
  // A card another effect has already taken apart (Brakka's cut, Jensen's blast) keeps that ending: only the mist pours out of it.
  if (!unit.hasAttribute('data-cut') && !unit.hasAttribute('data-blown')) s.body = { unit, card: unit.querySelector('.card') ?? unit };
  return true;
}
/** A minion has just appeared, its slot's middle at `x`, `y` on screen: the places waiting in that row lean toward it. */
export function leanRises(x: number, y: number): void {
  for (const s of live.values()) {
    if (!s.wait || s.wait.leaves || s.landed !== null || Math.abs(y / s.scale - s.at.y) > 108) continue;
    const dx = x / s.scale - s.at.x;
    s.wait.leans.push({ at: s.b, side: Math.abs(dx) < 20 ? 0 : Math.sign(dx) });
  }
}
/** Its return is `inMs` of real time away. `to`: the card that will stand there, when it is not in the same slot. */
export function gatherRise(uid: string, inMs: number, to: Element | null = null): void {
  const s = live.get(uid);
  if (!s || s.landed !== null || s.left !== null) return;
  s.left = s.span = Math.max(1, inMs * s.speed);
  const f = to ? CardFollow.of(to) : null;
  if (f) { s.from = { ...s.at }; s.to = { x: f.x0 / s.scale, y: f.y0 / s.scale }; }
  s.slam = sfx.riseSlam(inMs);
  s.slammed = true;
}
/** It is back: `unit` is the new body (its card is whole from this frame), `died` the uid it fell under. */
export function landRise(unit: HTMLElement | null, o: { died: string; tint?: RiseTint | undefined; speed?: number | undefined; rest?: { x: number; y: number } | null }): void {
  const speed = o.speed ?? 1, was = live.get(o.died), f = unit && canDrawRise(speed) ? CardFollow.of(unit, o.rest) : null;
  if (speed <= MAX_SPEED && !was?.slammed) sfx.riseSlam(0);
  if (!f) { was?.end(); return; }
  const s = was ?? open(o.died, o.tint ?? 'green', speed, f);
  s.follow = f;
  s.scale = f.w / CARD_W;
  s.stage.rescale(s.scale);
  s.body = null; s.picture = null; s.to = null;
  s.hidden?.removeAttribute('data-riseout');
  s.hidden = null;
  s.landed = 0;
}

const cleared = new Set<() => void>();
/** The souls on their way to a minion being given Rise (`riseGivenFx.ts`) end with these. */
export const onRiseClear = (f: () => void): void => { cleared.add(f); };
/** End every one now, with its sound: a seek, a reset, the hard stop, leaving the Shop. */
export function clearRiseReturns(): void {
  for (const s of [...live.values()]) { s.slam?.stop(); s.end(); }
  for (const f of cleared) f();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): one scene built, its shaders linked on the canvas they draw on, the slam decoded. */
export function warmRiseReturn(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmRiseSlam();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot !== 'under') return;
    setTimeout(() => { if (pool.length === 0) pool.push(new Stage()); pool[0]!.link(renderer); }, 0);
    RISE_HUES.forEach((h, i) => setTimeout(() => {
      if (cards[h].length === 0) cards[h].push({ pieces: new CutCard(RISE_CARD[h]), ghost: new CutCard(RISE_CARD[h]) });
      cards[h][0]!.pieces.link(renderer);
    }, 40 * (i + 1)));
  });
  void pixiFx.ensureUnderSlot();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearRiseReturns); });
}

// DEV / perf bench: how many are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __risesLive?: () => number }).__risesLive = riseReturnsLive;
}
