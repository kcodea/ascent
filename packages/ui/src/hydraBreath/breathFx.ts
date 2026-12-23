/**
 * HYDRASKUS, DEEP BREATHS, playing it (R-FX-HYDRA-BREATH-01, owner 2026-12-21: "G deep breaths"). One play per feast: in the
 * Shop's End of Turn his Demons' bites come one after another and the aura stays up across all of them; when his End of Turn is
 * set off in the middle of the Shop (Dusk's power, a Roomworks Shout) every bite lands in one moment and he breathes once.
 *
 * Only Hydraskus shows it, on the table under his card, following his card wherever it goes (R-FX-CARD-FOLLOW-01). His card dips
 * and swells with each breath (a compositor-only `scale`). No sound of its own: the bites keep Consume's. The picture is
 * `breathPaint.ts`; its times are `breathTiming.ts`.
 */
import { Container } from 'pixi.js';
import { Tracked, type BeatEnd } from '../drakkoBeat/beatFx';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import type { Node } from '../tribeBuff/tribeKit';
import { Pen, TRIBE_FUEL } from '../tribeBuff/tribeMesh';
import { setOf, TRIBE_CARD_W } from '../tribeBuff/tribeTiming';
import { drawBreath } from './breathPaint';
import { breathEnd, breathScale, type BreathPlan } from './breathTiming';

/** Above this playback speed (a Skip) nothing is drawn; the bites still play on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
const MAX_PICTURES = 600;
/** One keyframe of his breathing every this many ms. */
const KEY_MS = 16;
const DEMON = setOf('demon');

/** One play's drawing surface: the table under the cards. Pooled. */
class BreathStage {
  readonly under = new FireLayer(TRIBE_FUEL, MAX_PICTURES);
  private readonly box = new Container();
  private off: (() => void) | null = null;
  constructor() { this.box.addChild(this.under.mesh); }
  mount(scale: number): void { this.box.scale.set(scale); this.off = pixiFx.mountLayer(this.box, 'under'); }
  unmount(): void { this.off?.(); this.off = null; this.under.clear(); }
  destroy(): void { this.unmount(); this.under.destroy(); this.box.destroy(); }
}
const pool: BreathStage[] = [];
const live = new Set<{ end: () => void }>();
export const breathsLive = (): number => live.size;

/** His card's breathing as keyframes (`scale` alone, so the compositor runs it). */
export function scaleKeys(plan: BreathPlan): Keyframe[] {
  const end = breathEnd(plan), n = Math.max(2, Math.ceil(end / KEY_MS));
  return Array.from({ length: n + 1 }, (_, i) => ({ scale: i === n ? '1' : breathScale(plan, (end * i) / n).toFixed(4) }));
}

/** One call: Hydraskus, and when each of his feast's bites starts, ms from now at 1x (`BreathPlan`). */
export interface BreathCall {
  hydraskus: BeatEnd;
  bites: readonly number[];
  speed?: number;
  /** How far into the play it already is (the clock passed its start a frame ago): it picks up from there. */
  from?: number;
}

/** Play one feast, starting now. False when there is nothing on screen to play it on (the bites still play on time). */
export function playDeepBreaths(c: BreathCall): boolean {
  if (typeof document === 'undefined' || c.bites.length === 0) return false;
  const speed = c.speed !== undefined && c.speed > 0 && Number.isFinite(c.speed) ? c.speed : 1;
  if (speed > MAX_SPEED || pixiFx.renderer === null) return false;
  const S = Tracked.of(c.hydraskus);
  if (!S || !(S.w > 0)) return false;
  const plan: BreathPlan = { bites: [...c.bites].sort((a, b) => a - b) };
  const scale = S.w / TRIBE_CARD_W, rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const stage = pool.pop() ?? new BreathStage(), end = breathEnd(plan), pen = new Pen(), lite = LITE_ART;
  const node: Node = { x: 0, y: 0, k: 1, i: 0, hit: 0, d: 1, gap: 0, set: DEMON };
  const from = Math.max(0, c.from ?? 0);
  let t = from, done = false;
  pen.set = DEMON;
  stage.mount(scale);
  const move = S.card ? S.own(moveCard(S.card, scaleKeys(plan), end, speed)) : null;
  if (move && from > 0) move.currentTime = from / speed;
  const play = {
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      try { move?.cancel(); } catch { /* gone */ }
      live.delete(play);
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(play.end, (end + 2000) / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    t += dt * rate;
    if (t >= end) { play.end(); return; }
    S.update(scale);
    node.x = S.spot.x; node.y = S.spot.y; node.k = S.spot.k;
    pen.buf = stage.under.buf;
    pen.buf.reset();
    drawBreath(pen, plan, t, node, lite);
    stage.under.commit();
  });
  live.add(play);
  return true;
}

/** End every play now: a seek, a reset, a Skip, the hard stop. */
export function clearDeepBreaths(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot: one surface built and its shader linked before his first feast. */
export function warmDeepBreaths(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): BreathStage => { if (pool.length === 0) pool.push(new BreathStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot !== 'under') return;
    setTimeout(() => stage().under.link(renderer), 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearDeepBreaths); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __deepBreathsLive: breathsLive, __deepBreaths: playDeepBreaths });
}
