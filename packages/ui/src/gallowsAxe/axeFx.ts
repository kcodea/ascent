/**
 * GALLOWS' AXE THROW, playing it (R-GALLOWS-AXE-01, owner 2026-12-23: "gallows is perfect , build that"). His Rally in a fight, on both
 * sides. The picture is `axeDraw.ts`, who it is thrown at `axePlan.ts`.
 *
 * It rides HIS OWN SWING: until the contact its clock is the swing's timeline, counted back from the hit, so the axe sticks in on the
 * frame his swing lands whatever held him. After that it runs on the FX clock. His standard lunge and hit are untouched.
 */
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { pixiFx } from '../pixiFx';
import { sfx, type SfxHandle } from '../sfx';
import { toStage } from '../stage';
import { AXE_CARD_W, axeAt, drawAxe, jolt, JOLT_MS, LEAN_FROM, LEAN_MS, STORM, throwLean, type Spot, type Throw } from './axeDraw';
import { AxeMesh, loadAxe, uploadAxe } from './axeMesh';
import { AXE_SOUND_AT } from './axeMix';
import { AXE, type AxeHit } from './axePlan';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land. */
const MAX_SPEED = 8, POOL_MAX = 2;
/** The swing's own clock: its timeline, and the second on it when he connects. */
export interface SwingClock { tl: { time(): number }; contactS: number }

class AxeStage {
  readonly fire = new FireStage(STORM);
  /** Under the axes: the trail and the wound. */
  readonly low = new FireLayer(STORM);
  readonly axes = new AxeMesh();
  constructor() { this.fire.overBox.addChildAt(this.low.mesh, 0); this.fire.overBox.addChildAt(this.axes.mesh, 1); }
  release(): void { this.fire.unmount(); this.low.clear(); this.axes.clear(); }
  destroy(): void { this.low.destroy(); this.axes.destroy(); this.fire.destroy(); }
}
interface One { o: Throw; at: CardFollow }
interface Play { on: ReadonlySet<string>; t: number; stuck: boolean; leaned: boolean; still: number; sound: SfxHandle | null; rang: boolean; end: () => void }

const pool: AxeStage[] = [];
const live = new Set<Play>();
export const axesLive = (): number => live.size;
/** Whether an axe is on its way to this minion or in it: that is its hit, so the stock damage burst stays away. */
export const axeStruck = (uid: string): boolean => { for (const p of live) if (p.on.has(uid)) return true; return false; };

const STEP = 1000 / 120;
function keys(ms: number, scale: number, at: (b: number) => { x?: number; y?: number; rot: number; s?: number }): Keyframe[] {
  const n = Math.round(ms / STEP);
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = i === n ? { rot: 0 } : at((ms * i) / n) as { x?: number; y?: number; rot: number; s?: number };
    return p.x === undefined && i < n ? { rotate: `${p.rot.toFixed(4)}rad` }
      : { rotate: `${p.rot.toFixed(4)}rad`, scale: (p.s ?? 1).toFixed(4), translate: `${toStage((p.x ?? 0) * scale).toFixed(2)}px ${toStage((p.y ?? 0) * scale).toFixed(2)}px` };
  });
}
const spot = (f: CardFollow, scale: number, out: Spot): Spot => { const { now } = f.update(); out.x = now.x / scale; out.y = now.y / scale; out.s = now.s; out.tilt = now.tilt; return out; };

/** The clock of a throw with no swing under it (`freeAxes`): it starts now, and the hit is `AXE.hit` away. */
export function freeClock(speed: number): SwingClock {
  const born = performance.now();
  return { tl: { time: () => ((performance.now() - born) / 1000) * speed }, contactS: AXE.hit / 1000 };
}

/** He throws an axe at each of `hits` as he swings, or on a `freeClock` when his Rally was set off without a swing. Called as that clock starts. */
export function throwAxes(thrower: Element | null, hits: readonly AxeHit[], find: (uid: string) => Element | null, swing: SwingClock, speed: number): void {
  if (!thrower || hits.length === 0 || pixiFx.renderer === null || !(speed > 0) || speed > MAX_SPEED) return;
  const me = CardFollow.of(thrower);
  if (!me) return;
  const scale = me.w / AXE_CARD_W, S = spot(me, scale, { x: 0, y: 0, s: 1, tilt: 0 });
  const now = (): number => AXE.hit + (swing.tl.time() - swing.contactS) * 1000, t0 = Math.max(AXE.draw, now());
  const all: One[] = [], struck = new Set<string>();
  for (const h of hits.slice(0, 3)) {
    const at = CardFollow.of(find(h.uid));
    if (!at) continue;
    const T = spot(at, scale, { x: 0, y: 0, s: 1, tilt: 0 });
    struck.add(h.uid);
    all.push({ at, o: { k: all.length, S, A: null, T, up: T.y < S.y ? 1 : -1, t0, ward: h.ward } });
  }
  if (all.length === 0) return;
  const stage = pool.pop() ?? new AxeStage();
  stage.fire.mount(scale);
  let done = false;
  const play: Play = {
    on: struck, t: now(), stuck: false, leaned: false, still: 0, sound: null, rang: false,
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall); stop(); live.delete(play);
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(() => play.end(), 15000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    if (play.stuck) play.t += dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    else {
      const t = now();
      play.still = t > play.t ? 0 : play.still + dt;
      play.t = Math.max(play.t, t);
      if (play.still > 2500) { play.end(); return; } // his swing was called off
    }
    if (play.t >= AXE.end) { play.end(); return; }
    frame(play, stage, all, me, S, scale, speed);
  });
  live.add(play);
}

const at = { x: 0, y: 0, r: 0, s: 1, v: 0 };
function frame(play: Play, stage: AxeStage, all: readonly One[], me: CardFollow, S: Spot, scale: number, speed: number): void {
  const { t } = play, low = stage.low, over = stage.fire.over;
  low.buf.reset(); over.buf.reset(); stage.axes.reset();
  if (t >= LEAN_FROM && !play.leaned) {
    play.leaned = true;
    if (t < AXE.throwAt) me.own(moveCard(me.card, keys(LEAN_MS - (t - LEAN_FROM), scale, (b) => ({ rot: throwLean(t + b) })), LEAN_MS - (t - LEAN_FROM), speed));
  }
  if (t >= AXE_SOUND_AT && !play.rang) { play.rang = true; play.sound = sfx.gallowsAxe(AXE_SOUND_AT - t, speed); }
  const lands = t >= AXE.hit && !play.stuck;
  if (t < AXE.hit) spot(me, scale, S);
  for (const { o, at: card } of all) {
    spot(card, scale, o.T);
    if (!o.A && t >= AXE.throwAt - o.k * AXE.second) { const p = axeAt(o, AXE.throwAt - o.k * AXE.second, at); o.A = { x: p.x, y: p.y }; }
    if (lands && !o.ward && o.A) {
      const dx = o.T.x - o.A.x, dy = o.T.y - o.A.y, d = Math.hypot(dx, dy) || 1;
      moveCard(card.card, keys(JOLT_MS, scale, (b) => jolt(b, dx / d, dy / d)), JOLT_MS, speed); // not its own: the axe rides it
      spot(card, scale, o.T);
    }
    if (t >= o.t0) drawAxe(low.buf, stage.axes, over.buf, t, o);
  }
  if (lands) play.stuck = true;
  low.commit(); over.commit(); stage.axes.commit();
}

/** End every throw now, with its sound: a seek, a reset, the hard stop. */
export function clearAxes(): void { for (const p of [...live]) { p.sound?.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot: his axe on the GPU, the shaders linked and the sound decoded before the first throw. */
export function warmGallowsAxe(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmGallowsAxe();
  void loadAxe();
  const stage = (): AxeStage => { if (pool.length === 0) pool.push(new AxeStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); return; }
      s.low.link(renderer); s.fire.over.link(renderer); s.axes.link(renderer);
      uploadAxe(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearAxes); });
}

// DEV / perf bench: how many are in the air, and their clocks. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __axesLive: axesLive, __axeT: () => [...live].map((p) => Math.round(p.t)) });
}
