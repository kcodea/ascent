/**
 * FEL FIRE (R-FELFIRE-FX-01, owner 2026-12-16): *"can we use burnthrough for the backdraft minion, and backdraft for
 * gasket's attack?"* Two attacks, one drawing surface (`fireMesh.ts`), two pictures (`felFireDraw.ts`). This file owns
 * WHEN they play and everything that has to be given back.
 *
 * - Thrown scenes (`throwScene`, then `thrownLand`): Burnthrough (Backdraft, Tyrant, Pitchforks, Imp Legion, Wildfire)
 *   and Hellfire's low roar. Launched a beat early, like every thrown hit; `THROWN_IMPACT_MS` after launch the damage
 *   beat shows (`runeSpikeLead` in `useCombatReplay`), and that beat lands the hit.
 * - Gasket (`gasketInhale`, then `gasketLand`): the replay says when the next pass's damage will show; the pull, the
 *   quiet and the roar are fitted to that moment, and the pass's own beat lands it. If the beat comes early the roar is
 *   brought to its landing; if it comes late the fire waits on its last frame. Each Gilded pass has its own.
 *
 * A binding asks for one of these with `scene` (`choreo/bindings.json`).
 *
 * PERF: plays are POOLED and built at boot (`warmFelFire`); a frame fills two arrays and makes at most two draw calls.
 * Rects are read once, when a play starts. The FX clock drives everything, so a Skip races it, and a wall-clock end
 * means a hidden tab cannot strand it. The card moves are `scale` and `translate` Web Animations added on top of whatever else
 * moves the card, always cancelled at the end.
 */
import { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { BURN, GASKET_TAIL, burnPose, drawBurnthrough, drawGasket, drawHellfire, gasketPlan, HELL, type Pt, type Victim } from './felFireDraw';
import { unitSelector } from '../fx/combatAnchors';
import { FireLayer } from './fireMesh';

/** Above this playback speed (a Skip) nothing is drawn: a whole play would last a frame or two. */
export const FEL_FIRE_MAX_SPEED = 8;
/** A minion's width in the units the pictures are drawn in. */
const CARD_W = 150;
/** How long (ms at 1x) a roar waits on its last frame for a late damage beat before it gives up. */
const LATE_MS = 400;

interface RectLike { left: number; top: number; width: number; height: number }

/** A play's two layers: in front of the minions and behind them. */
class FireStage {
  readonly over = new FireLayer();
  readonly under = new FireLayer();
  private readonly overBox = new Container();
  private readonly underBox = new Container();
  private offs: Array<() => void> = [];
  constructor() { this.overBox.addChild(this.over.mesh); this.underBox.addChild(this.under.mesh); }
  mount(scale: number): void {
    this.overBox.scale.set(scale);
    this.underBox.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.underBox, 'under')];
  }
  unmount(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.over.clear(); this.under.clear();
  }
  destroy(): void { this.over.destroy(); this.under.destroy(); this.overBox.destroy(); this.underBox.destroy(); }
}

// ───────────────────────────────────────────── the pool ─────────────────────────────────────────────
/** A Gilded Gasket has two passes on screen at once; several Imps or Demons can throw in one beat. */
const POOL_WARM = 4;
const POOL_MAX = 7;
const pool: FireStage[] = [];
function release(s: FireStage): void {
  s.unmount();
  if (pool.length < POOL_MAX) pool.push(s); else s.destroy();
}
/** How many stages wait in the pool, and how many plays are running (tests, the bench). */
export const felFirePooled = (): number => pool.length;
const live = new Set<() => void>();
export const felFireLive = (): number => live.size;

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const usable = (speed: number): boolean => typeof document !== 'undefined' && pixiFx.renderer !== null && speed <= FEL_FIRE_MAX_SPEED;
const centre = (r: RectLike, k: number): Pt => ({ x: (r.left + r.width / 2) / k, y: (r.top + r.height / 2) / k });
/** The size of a resting card: the smallest one here, since a minion winding up to attack is drawn bigger. */
const cardScale = (rects: readonly RectLike[]): number => Math.min(...rects.map((r) => r.width)) / CARD_W;
/** Is the minion on its way off the board? (class and tree checks only: no layout is read) */
const leaving = (el: Element): boolean => !el.isConnected || el.classList.contains('dying') || el.querySelector(':scope > .dying') !== null;

/** The cards a move holds, with how many. A held card keeps the picture it has while it changes size; the last move to end
 *  lets go, and it is painted sharp again once. */
const held = new Map<HTMLElement, number>();
function hold(el: HTMLElement, by: 1 | -1): void {
  const n = (held.get(el) ?? 0) + by;
  if (n > 0) { held.set(el, n); el.style.willChange = 'transform'; } else { held.delete(el); el.style.willChange = ''; }
}
/** A move the fire adds to a card, on top of whatever else moves it. It uses `scale` and `translate`, never `transform`: the
 *  compositor runs those alone, so the card is not painted again at every size (an additive `transform` was, and it stalled). */
function move(el: Element | null, frames: Keyframe[], ms: number, speed: number, fill: FillMode = 'none'): Animation | null {
  if (!el || prefersReducedMotion() || typeof (el as HTMLElement).animate !== 'function') return null;
  try {
    const a = (el as HTMLElement).animate(frames, { duration: ms / speed, easing: 'linear', fill });
    hold(el as HTMLElement, 1);
    const off = (): void => { a.onfinish = a.oncancel = null; hold(el as HTMLElement, -1); };
    a.oncancel = off;
    if (fill === 'none') a.onfinish = off;
    return a;
  } catch { return null; }
}
const unitEl = (uid: string): Element | null => document.querySelector(unitSelector(uid));
const cardOf = (el: Element): Element => el.querySelector('.card') ?? el;

/** Run one play on the FX clock. `step` draws the next `dt` ms (1x) and returns false when it is over. */
function run(stage: FireStage, speed: number, length: number, moves: ReadonlyArray<Animation | null>, step: (dt: number) => boolean, onEnd?: () => void): void {
  // The FX clock already carries a Skip's extra speed: what is added here is the fight's own speed at launch.
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale());
  let done = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    for (const a of moves) { try { a?.cancel(); } catch { /* gone with its card */ } }
    release(stage);
    live.delete(finish);
    onEnd?.();
  };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    stage.over.buf.reset(); stage.under.buf.reset();
    if (!step(dtMs * rate)) { finish(); return; }
    stage.over.commit(); stage.under.commit();
  });
  const wall = setTimeout(finish, length / speed + 800); // a hidden tab stops the frame clock
  live.add(finish);
}

// ───────────────────────────────────────────── THROWN: BURNTHROUGH AND HELLFIRE ─────────────────────────────────────────────
/** The thrown scenes, and when each one's hit is due, from launch (ms at 1x). */
export type ThrownScene = 'burnthrough' | 'hellfire';
export const THROWN_IMPACT_MS: Readonly<Record<ThrownScene, number>> = { burnthrough: BURN.impact, hellfire: HELL.impact };
const THROWN_END_MS: Readonly<Record<ThrownScene, number>> = { burnthrough: BURN.end, hellfire: HELL.end };

/** One volley, by uid: `gone` is where its source stood if that body has already left the board. */
export function throwScene(scene: ThrownScene, from: string | null, targets: readonly string[], gone: RectLike | undefined, speed: number): void {
  const src = from ? unitEl(from)?.getBoundingClientRect() : undefined;
  playThrown(scene, src ?? gone ?? null, targets.map(unitEl).filter((el): el is Element => el !== null), speed);
}

/** The struck card's moves, sampled once: it trembles as it burns, then the burst kicks it. */
const poses = (from: number, to: number): Keyframe[] => Array.from({ length: 25 }, (_, i) => {
  const q = burnPose(from + ((to - from) * i) / 24);
  return i === 24 && to === BURN.end ? { translate: '0px 0px', scale: '1' } : { translate: `${q.x.toFixed(2)}px ${q.y.toFixed(2)}px`, scale: q.s.toFixed(4) };
});
let trembleFrames: Keyframe[] | null = null;
let burstFrames: Keyframe[] | null = null;
/** Hellfire's hit: one small shove. */
const NUDGE: Keyframe[] = [{ scale: '1' }, { offset: 0.2, scale: '1.05' }, { scale: '1' }];
/** The volleys on their way: each lands when its damage shows. */
const flying = new Set<{ targets: readonly Element[]; land: () => void }>();

/** Throw a scene at each target. `from` is the source's card, or where it stood (null: it falls on the first target).
 *  The hit waits for `thrownLand`, so it, the number and the Health change are one moment however late the beat is. A
 *  target two volleys of one beat share burns open ONCE: the later volley only adds its ember. */
export function playThrown(scene: ThrownScene, from: RectLike | null, targets: readonly Element[], speed = 1): void {
  if (!usable(speed) || targets.length === 0) return;
  const rects = targets.map((el) => el.getBoundingClientRect());
  if (rects.some((r) => r.width <= 0)) return;
  const impact = THROWN_IMPACT_MS[scene], end = THROWN_END_MS[scene], burn = scene === 'burnthrough';
  const k = cardScale(rects), hits: Victim[] = rects.map((r) => ({ ...centre(r, k), close: 0, size: r.width / CARD_W / k }));
  const S = from && from.width > 0 ? centre(from, k) : { x: hits[0]!.x, y: hits[0]!.y - 260 };
  const shared = targets.map((el) => { for (const f of flying) if (f.targets.includes(el)) return true; return false; });
  const stage = pool.pop() ?? new FireStage();
  stage.mount(k);
  trembleFrames ??= poses(0, BURN.impact - 0.01);
  burstFrames ??= poses(BURN.impact, BURN.end);
  const moves: Array<Animation | null> = burn ? targets.map((el, i) => (shared[i] ? null : move(cardOf(el), trembleFrames!, BURN.impact, speed, 'forwards'))) : [];
  let t = 0, hit = false, drawn = false, late = 0;
  const me = {
    targets,
    land: (): void => {
      hit = true; t = impact; flying.delete(me);
      for (const a of moves) a?.cancel();
      targets.forEach((el, i) => { if (!shared[i] && !leaving(el)) moves.push(burn ? move(cardOf(el), burstFrames!, end - impact, speed) : move(cardOf(el), NUDGE, 190, speed)); });
    },
  };
  flying.add(me);
  run(stage, speed, end + LATE_MS, moves, (dt) => {
    if (hit && !drawn) { drawn = true; benchLanded(scene); } else t += dt; // the hit's first frame is drawn at its brightest
    if (!hit && t >= impact) { // the damage is not up yet: wait on the frame before it
      late += t - impact;
      t = impact - 0.01;
      if (late > LATE_MS) return false;
    }
    if (t >= end) return false;
    if (!burn) { drawHellfire(stage.under.buf, t, S, hits); return true; }
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i]!;
      if (shared[i]) { if (t < BURN.lands) drawBurnthrough(stage.over.buf, stage.under.buf, t, S, h, i); continue; }
      if (h.close < 1 && hit && leaving(targets[i]!)) h.close = Math.min(1, h.close + dt / 110); // its minion died: the hole shuts with it
      drawBurnthrough(stage.over.buf, stage.under.buf, t, S, h, i);
    }
    return true;
  }, () => { flying.delete(me); });
}

/** The damage on these minions is on screen now: land every volley that was flying at one of them. */
export function thrownLand(uids: readonly string[]): void {
  if (flying.size === 0) return;
  const els = new Set(uids.map(unitEl));
  for (const f of [...flying]) if (f.targets.some((el) => els.has(el))) f.land();
}

// ───────────────────────────────────────────── GASKET ─────────────────────────────────────────────
/** The passes drawing in but not landed yet, by key (one key per pass: its wave). */
const pending = new Map<number, { retime: (landIn: number) => void; land: () => void }>();

/** The passes already landed. A pass whose hits are told in pieces (a reaction cuts in between) roars once, not per piece. */
const landed = new Set<number>();

/** Everything a pass touches: Gasket, the minions it hits and the ones it spares. */
export interface GasketBodies { source: Element; victims: readonly Element[]; spared: readonly Element[] }

/** The bodies of a pass, by uid, off the live board: the struck, and everyone else on either side as spared. */
export function gasketBodies(source: string, struck: readonly string[]): GasketBodies | null {
  const src = unitEl(source);
  if (!src) return null;
  const hit = new Set(struck), victims = struck.filter((uid) => uid !== source).map(unitEl).filter((el): el is Element => el !== null);
  const spared = [...document.querySelectorAll<HTMLElement>('[data-zone="warband"] .unit[data-uid], [data-zone="tavern"] .unit[data-uid]')]
    .filter((el) => el.dataset.uid !== source && !hit.has(el.dataset.uid!) && !leaving(el));
  return { source: src, victims, spared };
}

/** Start drawing in for a pass whose damage will show `landIn` real ms from now. The same key again re-times it. */
export function gasketInhale(key: number, bodies: () => GasketBodies | null, landIn: number, speed = 1): void {
  const was = pending.get(key);
  if (was) { was.retime(landIn * speed); return; }
  if (landed.has(key)) return;
  const b = bodies();
  if (b) startPass(key, b, Math.max(1, landIn * speed), speed, false);
}

/** The pass's damage is on screen now: land its roar. A pass nobody drew in for (a seek, an odd trigger) just lands. */
export function gasketLand(key: number, bodies: () => GasketBodies | null, speed = 1): void {
  if (landed.has(key)) return;
  landed.add(key);
  const was = pending.get(key);
  if (was) { was.land(); return; }
  const b = bodies();
  if (b) startPass(key, b, 100, speed, true);
}

function startPass(key: number, b: GasketBodies, landIn: number, speed: number, cold: boolean): void {
  if (!usable(speed) || b.victims.length === 0) return;
  const sr = b.source.getBoundingClientRect(), vr = b.victims.map((el) => el.getBoundingClientRect());
  const k = cardScale(vr);
  if (sr.width <= 0 || k <= 0) return;
  const scene = { S: centre(sr, k), victims: vr.map((r) => centre(r, k)), spared: b.spared.map((el) => centre(el.getBoundingClientRect(), k)) };
  const stage = pool.pop() ?? new FireStage();
  stage.mount(k);
  let plan = gasketPlan(landIn), t = cold ? plan.land : 0, hit = cold, late = 0, drawn = !cold;
  const moves: Array<Animation | null> = [];
  if (!cold) {
    // One motion: Gasket swells as it fills, holds through the quiet, kicks out with the roar and settles. It must be
    // still again before the breath after the pass ends (200 ms): its own strike moves the whole minion then.
    const len = plan.land + 170, at = (ms: number): number => Math.min(1, Math.max(0, ms / len));
    moves.push(move(cardOf(b.source), [
      { offset: 0, scale: '1' }, { offset: at(plan.pullFrom), scale: '1', easing: 'ease-in' },
      { offset: at(plan.quietFrom), scale: '1.09' }, { offset: at(plan.roarFrom), scale: '1.07', easing: 'ease-out' },
      { offset: at(plan.roarFrom + 50), scale: '1.17', easing: 'ease-in-out' }, { offset: at(plan.land + 70), scale: '0.985', easing: 'ease-in-out' },
      { offset: 1, scale: '1' },
    ], len, speed));
  }
  const me = {
    retime: (ms: number): void => { if (!hit) { plan = gasketPlan(ms); t = 0; late = 0; } },
    land: (): void => { hit = true; t = plan.land; drawn = false; pending.delete(key); },
  };
  if (!cold) pending.set(key, me);
  run(stage, speed, landIn + LATE_MS + GASKET_TAIL, moves, (dt) => {
    if (hit && !drawn) { drawn = true; benchLanded('gasket'); } else t += dt; // the landing frame itself is drawn
    if (!hit && t >= plan.land) { // the damage is not up yet: wait on the last frame before it
      late += t - plan.land;
      t = plan.land - 0.01;
      if (late > LATE_MS) return false;
    }
    if (t >= plan.land + GASKET_TAIL) return false;
    drawGasket(stage.over.buf, stage.under.buf, t, scene, plan);
    return true;
  }, () => { if (pending.get(key) === me) pending.delete(key); });
}

// ───────────────────────────────────────────── boot and teardown ─────────────────────────────────────────────
/** End every play now and give everything back: a seek, a reset, the hard stop, an unmount. */
export function clearFelFire(): void {
  for (const end of [...live]) end();
  live.clear();
  pending.clear();
  flying.clear();
  landed.clear();
}

let warmed = false;
/**
 * WARM-UP, once at boot (`Game.tsx`), so the first play has no long frame: paint the noise, build the pool, and compile
 * the shader on both canvases. Each step is its own task.
 */
export function warmFelFire(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const build = (): void => {
    if (pool.length < POOL_WARM) pool.push(new FireStage());
    if (pool.length < POOL_WARM) setTimeout(build, 0);
  };
  setTimeout(build, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) pool.push(new FireStage());
      pool[0]![slot === 'under' ? 'under' : 'over'].link(renderer);
    }, 0);
  });
  void pixiFx.ensureUnderSlot();
  // Loaded lazily, like `handSummonFx`: a static import would pull the hard stop's sfx into every importer.
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearFelFire); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __ffLive?: () => number }).__ffLive = felFireLive;
}
/** Bench only: when a fire's landing frame was drawn, to hold against the number's own frame. */
function benchLanded(what: string): void {
  if (import.meta.env.VITE_PERF_BENCH !== '1') return;
  ((window as unknown as { __ffLands?: Array<[string, number]> }).__ffLands ??= []).push([what, performance.now()]);
}
