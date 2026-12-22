/**
 * EXECUTE, playing it (R-FX-EXECUTE-THROUGH-01). The picture is `executeDraw.ts`, the sounds `executeSound.ts`. It adds no time to a fight.
 *
 *   giveExecute    a minion was given Execute: the light leaves its giver, and the look appears where it lands
 *   aimExecute     a swing that will execute is about to land: the wearer's two lights run together, the kill's sound starts
 *   strikeExecute  the hit: the look goes out, one bolt through the victim, the card in pieces
 *   clearExecutes  a seek, a reset, the hard stop, leaving the fight: all of it ends now and every card is whole
 *
 * The victim's real card stays hidden (`data-executed`) until its body leaves the board: the kill is over before the dying pose is.
 * PERF: scenes are pooled and their shaders linked at boot (`warmExecute`). A play is three draws.
 */
import { Container, type Renderer } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { unitSelector } from '../fx/combatAnchors';
import { holdExecute } from '../fx/executeHold';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { cardReady, CutCard, levelBox, paintCard } from '../shardStream/cardCut';
import { CARD_W, type Pt } from '../shardStream/shardDraw';
import { sfx, type SfxHandle } from '../sfx';
import { drawGain, drawKill, drawLead, EXECUTE, EXECUTE_CARD, EXECUTE_FUEL, piecePose } from './executeDraw';

/** Above this playback speed (a Skip) nothing is drawn. */
const MAX_SPEED = 8;
const POOL_MAX = 4;

class Stage {
  private readonly top = new Container();
  private readonly floor = new Container();
  readonly over = new FireLayer(EXECUTE_FUEL, 500);
  readonly under = new FireLayer(EXECUTE_FUEL, 500);
  readonly card = new CutCard(EXECUTE_CARD);
  private offs: Array<() => void> = [];
  constructor() { this.top.addChild(this.over.mesh, this.card.mesh); this.floor.addChild(this.under.mesh); }
  mount(scale: number): void {
    this.top.scale.set(scale); this.floor.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.top), pixiFx.mountLayer(this.floor, 'under')];
  }
  release(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.over.clear(); this.under.clear(); this.card.clear();
    this.card.mesh.position.set(0, 0); this.card.mesh.rotation = 0;
  }
  destroy(): void { this.release(); this.over.destroy(); this.under.destroy(); this.card.destroy(); this.top.destroy(); this.floor.destroy(); }
}
const pool: Stage[] = [];
const live = new Set<() => void>();
export const executesLive = (): number => live.size;

const calm = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Can Execute be drawn now? False (a Skip, reduced motion, no canvas): the swing keeps its ordinary hit, and a look simply appears. */
export const executeDraws = (speed: number): boolean => typeof document !== 'undefined' && pixiFx.renderer !== null && speed > 0 && speed <= MAX_SPEED && !calm();

/** One scene on the FX clock. `step` gets the ms at 1x since the last frame, and answers false when it is over. */
function run(scale: number, speed: number, step: (dt: number, s: Stage) => boolean, ended?: () => void): () => void {
  const stage = pool.pop() ?? new Stage();
  stage.mount(scale);
  let done = false;
  const end = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall); stop(); live.delete(end);
    stage.release();
    if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    ended?.();
  };
  const wall = setTimeout(end, 6000); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    stage.over.buf.reset(); stage.under.buf.reset();
    if (!step(dt * (speed / Math.max(0.01, pixiFx.getTimeScale())), stage)) { end(); return; } // the FX clock already carries a Skip's extra speed
    stage.over.commit(); stage.under.commit();
  });
  live.add(end);
  return end;
}

// ───────────────────────────────────────────── getting it ─────────────────────────────────────────────
/** Looks that have just landed, for `ExecuteAura` to fade in: uid -> how long, in real ms. */
const landing = new Map<string, number>();
/** Fade a look in if it has just landed on `uid` (`Card.tsx`, as it mounts). */
export function fadeInLook(uid: string | undefined, el: HTMLElement | null): void {
  const ms = uid ? landing.get(uid) : undefined;
  if (ms === undefined || !el || typeof el.animate !== 'function') return;
  landing.delete(uid!);
  el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease-in-out' });
}

export interface GiveOptions {
  speed?: number;
  /** Ms at 1x until the light leaves. */
  launchAt?: number;
  sound?: boolean;
  onLand?: () => void;
  register?: (id: number) => void;
}
/** `uid` was given Execute. `from`: where the light leaves (screen px), read as it leaves; null: nothing to come from. */
export function giveExecute(uid: string, from: () => Pt | null, o: GiveOptions = {}): void {
  const speed = o.speed !== undefined && o.speed > 0 ? o.speed : 1, wait = Math.max(0, o.launchAt ?? 0), register = o.register ?? ((): void => {});
  holdExecute(uid, (wait + EXECUTE.wear) / speed + 50); // safety net; `land` releases it on time
  const land = (fade: boolean): void => {
    if (fade) { landing.set(uid, EXECUTE.fade / speed); setTimeout(() => landing.delete(uid), 400); }
    holdExecute(uid, 0);
    o.onLand?.();
  };
  const launch = (): void => {
    const f = executeDraws(speed) ? CardFollow.of(document.querySelector(unitSelector(uid))) : null;
    if (o.sound !== false && speed <= MAX_SPEED) sfx.executeGain(speed);
    if (!f) { land(false); return; }
    const scale = f.w / CARD_W, at = from(), up = f.y0 > window.innerHeight / 2 ? -1 : 1;
    const start = at && Math.hypot(at.x - f.x0, at.y - f.y0) > f.w * 0.6 ? { x: at.x / scale, y: at.y / scale } : null;
    let t = 0;
    run(scale, speed, (dt, s) => {
      t += dt;
      if (t > EXECUTE.gainEnd) return false;
      const { now } = f.update();
      drawGain(s.over.buf, s.under.buf, t, { x: now.x / scale, y: now.y / scale }, start, up, LITE_ART);
      return true;
    });
    register(setTimeout(() => land(true), EXECUTE.wear / speed) as unknown as number);
  };
  if (wait <= 0) launch(); else register(setTimeout(launch, wait / speed) as unknown as number);
}

// ───────────────────────────────────────────── the kill ─────────────────────────────────────────────
export interface Strike {
  victim: string;
  el: HTMLElement | null;
  wearer: HTMLElement | null;
  /** Which way the blow goes (radians), from the wearer's slot to the victim's. */
  dir: number;
  /** Take the card apart. False when its body comes straight back, or falls some way of its own. */
  whole: boolean;
}
interface Kill { b: number; hit: boolean; end: () => void; land: () => void; sound: SfxHandle | null }
const kills = new Map<string, Kill>();
const hidden = new Set<HTMLElement>();
const spent = new Set<() => void>();
let paintedAt = -1;

/** Is this minion being executed on screen now? Its own picture is the hit it takes: nothing stock goes on top. */
export const beingExecuted = (uid: string): boolean => kills.has(uid);

/** `list`: everyone this swing executes. The wearer is drawn once, by the first of them. */
function open(k: Strike, list: readonly Strike[], leadMs: number, speed: number): Kill | null {
  kills.get(k.victim)?.end();
  const f = k.el ? CardFollow.of(k.el) : null;
  if (!k.el || !f) return null;
  const el = k.el, w = k.wearer && list.find((o) => o.wearer === k.wearer) === k ? CardFollow.of(k.wearer) : null, share = 1 / list.length, scale = f.w / CARD_W, at: Pt = { x: 0, y: 0 }, you: Pt = { x: 0, y: 0 };
  let tilt = 0, whole = k.whole, late = 0, began = false;
  const place = (): void => { const { now } = f.update(); at.x = now.x / scale; at.y = now.y / scale; tilt = now.tilt; };
  const s: Kill = { b: -Math.max(0, leadMs), hit: false, sound: null, end: () => {}, land: () => { place(); s.hit = true; s.b = 0; } };
  place();
  s.end = run(scale, speed, (dt, stage) => {
    // The hit's own first frame is drawn at 0. A swing that never lands (its attacker was pulled home) gives up after a while.
    if (!s.hit) { s.b = Math.min(0, s.b + dt); if (s.b === 0 && (late += dt) > 600) return false; } else if (began) s.b += dt; else began = true;
    if (s.b > EXECUTE.killEnd) return false;
    if (w) { const { now } = w.update(); you.x = now.x / scale; you.y = now.y / scale; }
    // Its picture, painted once and before the hit where there is time: one card a frame, however many fall together.
    if (whole && (s.hit || s.b > -60)) {
      if (el.hasAttribute('data-cut') || el.hasAttribute('data-blown') || el.hasAttribute('data-riseout')) whole = false; // already taken apart its own way
      else if (!stage.card.ready && performance.now() - paintedAt > 3 && cardReady(f.card)) {
        paintedAt = performance.now();
        if (!s.hit) place();
        stage.card.setCard(paintCard(f.card, false, levelBox(f.card, tilt)), pixiFx.renderer);
      }
      if (!stage.card.ready && s.b > 120) whole = false;
    }
    if (!s.hit) { if (w && s.b > -EXECUTE.lead) drawLead(stage.over.buf, s.b, you, k.dir); return true; }
    drawKill(stage.over.buf, stage.under.buf, s.b, at, w ? you : null, k.dir, LITE_ART, share);
    const card = stage.card;
    if (!whole || !card.ready) { card.mesh.visible = false; return true; }
    if (!hidden.has(el)) { hidden.add(el); el.setAttribute('data-executed', ''); }
    card.mesh.position.set(at.x, at.y);
    card.mesh.rotation = tilt;
    if (s.b < EXECUTE.whole) card.drawGlow(0, 0, 0.96, 0.95, 1, 4);
    else card.drawPieces((j, out) => piecePose(j, s.b, k.dir - tilt, out), 4);
    return true;
  }, () => { if (kills.get(k.victim) === s) kills.delete(k.victim); });
  kills.set(k.victim, s);
  return s;
}

/** The hit is `leadMs` (at 1x) away. */
export function aimExecute(list: readonly Strike[], leadMs: number, speed: number): void {
  if (!executeDraws(speed)) return;
  list.forEach((k, i) => {
    const s = open(k, list, leadMs, speed);
    if (s && i === 0) s.sound = sfx.executeKill(leadMs, speed);
  });
}
/** The hit. Returns false when nothing could be drawn: the caller keeps its ordinary hit. */
export function strikeExecute(list: readonly Strike[], speed: number): boolean {
  if (!executeDraws(speed)) return false;
  let heard = list.some((k) => kills.get(k.victim)?.sound);
  for (const k of list) {
    const s = kills.get(k.victim) ?? open(k, list, 0, speed);
    if (!s || s.hit) continue;
    if (!heard) { heard = true; s.sound = sfx.executeKill(0, speed); }
    s.land();
  }
  for (const w of new Set(list.map((k) => k.wearer))) if (w) goOut(w, speed);
  return true;
}

/** The wearer's look goes out on the hit. The game takes the real one away in the same moment, so a copy does the fading. */
function goOut(unit: HTMLElement, speed: number): void {
  const el = unit.querySelector<HTMLElement>('.kwfx-execute, .executelive');
  if (!el || typeof el.animate !== 'function' || el.style.visibility === 'hidden') return;
  const copy = el.cloneNode(false) as HTMLElement;
  el.after(copy);
  el.style.visibility = 'hidden';
  let gone = false;
  const off = (): void => { if (gone) return; gone = true; spent.delete(off); copy.remove(); el.style.visibility = ''; };
  spent.add(off);
  const a = copy.animate([{ opacity: 1 }, { opacity: 0 }], { duration: EXECUTE.spent / speed, easing: 'ease-in-out', fill: 'forwards' });
  a.onfinish = a.oncancel = off;
}

/** End every one now, with its sound, and put every card back whole. */
export function clearExecutes(): void {
  for (const k of [...kills.values()]) k.sound?.stop();
  for (const end of [...live]) end();
  for (const off of [...spent]) off();
  for (const el of hidden) el.removeAttribute('data-executed');
  hidden.clear(); kills.clear(); landing.clear();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): one scene built, its shaders linked on the canvases they draw on, its sounds decoded. */
export function warmExecute(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmExecute();
  const stage = (): Stage => { if (pool.length === 0) pool.push(new Stage()); return pool[0]!; };
  pixiFx.onRendererReady((renderer: Renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { const s = stage(); if (slot === 'under') s.under.link(renderer); else { s.over.link(renderer); s.card.link(renderer); } }, 60);
  });
  void pixiFx.ensureUnderSlot();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearExecutes); });
}

// DEV / perf bench: how many are on screen, and a way to play them alone. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __executesLive: executesLive, __execute: { give: giveExecute, aim: aimExecute, strike: strikeExecute, clear: clearExecutes, at: () => [...kills.values()].map((k) => k.b) } });
}
