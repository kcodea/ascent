/**
 * RED RAKE, playing it (R-FX-RED-RAKE-01, owner 2026-12-22: "Red Rake: Savage"). The one effect for anything that deals damage to
 * your OWN minions and has no effect of its own, from any source: a minion (`unit`), or a point on the board (`point`: a rune's
 * badge, or the pointer for a spell or hero power). In a fight, in the Shop and at Start and End of Turn, on both sides.
 *
 * One call is one cast: every minion it damages. The answer is WHEN each one's hit lands (ms at 1x from now): that is when its Health
 * goes down, and it is the same whether or not anything can be drawn. Casts go over each other and over everything else; nothing
 * waits, and no clock is held. One set of sounds per cast, never one per minion. The picture is `rakePaint.ts`, its times `rakeTiming.ts`.
 *
 * Everything drawn on or around a card goes with the card (R-FX-CARD-FOLLOW-01). Nothing is drawn on an Attack or a Health.
 */
import { Container } from 'pixi.js';
import { atHome, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import type { BeatEnd } from '../drakkoBeat/beatFx';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { isSliding } from '../rowSlide';
import { sfx, type SfxHandle } from '../sfx';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { toStage } from '../stage';
import { frameShape } from '../tribeBuff/frameShape';
import { keepNumbersOff, type Num, readNumbers } from '../tribeBuff/tribeFx';
import type { Node } from '../tribeBuff/tribeKit';
import { CardLightMesh, noLight, OVER_FUEL, Pen, TRIBE_FUEL } from '../tribeBuff/tribeMesh';
import { BLOOD_SET, TRIBE_CARD_W } from '../tribeBuff/tribeTiming';
import { drawOver, drawUnder, type RakeScene, type Struck } from './rakePaint';
import { flinchAt, flushAt, planRake, RAKE, rakeCues, rakeHits, type RakeCut, type RakePlan, swellAt } from './rakeTiming';

/** Above this playback speed (a Skip) nothing is drawn; the Health still goes down on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
const MAX_UNDER = 400, MAX_OVER = 2600;
/** Casts drawn in full at once. Past it a new one leaves out its loose sparks and motes; past `MOST` it is not drawn (it would lie
 *  over the ones still up). The Health is never affected. */
const FULL = 2, MOST = 5;
const STEP = 1000 / 120;

/** One cast's drawing surface: the light under the cards, the red on each struck card, and what crosses over them. Pooled. */
class RakeStage {
  readonly under = new FireLayer(TRIBE_FUEL, MAX_UNDER);
  readonly over = new FireLayer(OVER_FUEL, MAX_OVER);
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  private readonly free: CardLightMesh[] = [];
  private offs: (() => void)[] = [];
  constructor() { this.underBox.addChild(this.under.mesh); this.overBox.addChild(this.over.mesh); this.give(this.make()); }
  private make(): CardLightMesh { const m = new CardLightMesh(); this.overBox.addChildAt(m.mesh, 0); return m; } // the blade stays on top of the red
  take(): CardLightMesh { return this.free.pop() ?? this.make(); }
  give(m: CardLightMesh): void { m.clear(); m.mesh.rotation = 0; this.free.push(m); }
  get spare(): CardLightMesh { return this.free[0]!; }
  mount(scale: number): void {
    this.underBox.scale.set(scale); this.overBox.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.underBox, 'under')];
  }
  unmount(): void { for (const off of this.offs) off(); this.offs = []; this.under.clear(); this.over.clear(); if (this.over.holes) this.over.holes[2] = 0; }
  destroy(): void { for (const m of this.free) m.destroy(); this.under.destroy(); this.over.destroy(); this.underBox.destroy(); this.overBox.destroy(); }
}
const pool: RakeStage[] = [];
const live = new Set<{ end: () => void; sound: SfxHandle | null }>();
export const redRakesLive = (): number => live.size;

/** Where the damage comes from. `unit`: a minion. `point`: a place on screen (px); `badge`: the rune badge there, which swells as it flares. */
export type RakeSource = { unit: BeatEnd } | { point: { x: number; y: number }; badge?: Element | null };
export interface RakeCall { source: RakeSource; targets: readonly BeatEnd[]; speed?: number }
/** `hits`: when each target's Health goes down, ms at 1x from now, in the call's order. `end`: when the cast is gone. */
export interface RakeAnswer { hits: number[]; end: number }

interface Member { node: Node; el: Element | null; follow: CardFollow | null; mesh: CardLightMesh | null; painted: boolean; flinched: boolean; cut: RakeCut }
const nodeOf = (x: number, y: number, k: number, i: number): Node => ({ x, y, k, i, hit: 0, d: 1, gap: 0, set: BLOOD_SET, off: atHome() });
const rest = (e: BeatEnd): { x: number; y: number } | null => (e.slot ? { x: e.slot.cx, y: e.slot.cy } : null);

const moves = new Map<string, Keyframe[]>();
/** A struck card's flinch, sampled once: `translate` and `rotate` alone, so the compositor runs it. `sliding`: its row is moving the
 *  card and owns its `translate`. `right`: which way its cut runs. */
function flinchKeys(right: boolean, ang: number, scale: number, sliding: boolean): Keyframe[] {
  const key = `${right ? 'r' : 'l'}|${sliding ? 's' : ''}|${scale.toFixed(3)}`, had = moves.get(key);
  if (had) return had;
  const n = Math.round(RAKE.flinch / STEP);
  const made = Array.from({ length: n + 1 }, (_, i): Keyframe => {
    const p = i === n ? { x: 0, y: 0, rot: 0 } : flinchAt((RAKE.flinch * i) / n, ang), rotate = `${p.rot.toFixed(4)}rad`;
    return sliding ? { rotate } : { translate: `${toStage(p.x * scale).toFixed(2)}px ${toStage(p.y * scale).toFixed(2)}px`, rotate };
  });
  moves.set(key, made);
  return made;
}
const SWELL_MS = RAKE.go + 130;
let swell: Keyframe[] | null = null;
const swellKeys = (): Keyframe[] => (swell ??= Array.from({ length: 33 }, (_, i) => ({ scale: i === 32 ? '1' : swellAt((SWELL_MS * i) / 32).toFixed(4) })));

/** The plan alone, from where everything stands on screen. Null: none of it is on screen. */
function measure(c: RakeCall): { plan: RakePlan; scale: number; S: CardFollow | null; from: { x: number; y: number }; T: (CardFollow | null)[] } | null {
  const T = c.targets.map((e) => CardFollow.of(e.unit, rest(e))), S = 'unit' in c.source ? CardFollow.of(c.source.unit.unit, rest(c.source.unit)) : null;
  const w = T.find((f) => f)?.w ?? S?.w ?? 0;
  if (!(w > 0)) return null;
  const scale = w / TRIBE_CARD_W;
  const at = 'point' in c.source ? c.source.point : S ? { x: S.x0, y: S.y0 } : rest(c.source.unit);
  if (!at) return null;
  const from = { x: at.x / scale, y: at.y / scale };
  const spots = c.targets.map((e, i) => { const f = T[i], r = rest(e); return f ? { x: f.x0 / scale, y: f.y0 / scale } : r ? { x: r.x / scale, y: r.y / scale } : from; });
  return { plan: planRake({ ...from, point: 'point' in c.source, k: 1 }, spots), scale, S, from, T };
}
/** When each target of this cast would be hit (ms at 1x), without playing anything. */
export function redRakeHits(c: RakeCall): number[] | null { const m = measure(c); return m ? rakeHits(m.plan) : null; }

/**
 * Play one cast, starting now. Null when none of it is on screen, or it damages nothing: the caller lands the damage at once.
 */
export function playRedRake(c: RakeCall): RakeAnswer | null {
  if (typeof document === 'undefined' || c.targets.length === 0) return null;
  const speed = c.speed !== undefined && c.speed > 0 && Number.isFinite(c.speed) ? c.speed : 1;
  const m = measure(c);
  if (!m) return null;
  const { plan, scale, S, from, T } = m, answer: RakeAnswer = { hits: rakeHits(plan), end: plan.end };
  if (speed > MAX_SPEED) return answer;
  const sound = sfx.redRake(rakeCues(plan.first), speed);
  if (pixiFx.renderer === null || live.size >= MOST) return answer;

  const stage = pool.pop() ?? new RakeStage(), pen = new Pen(), rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const point = 'point' in c.source, srcEl = 'unit' in c.source ? c.source.unit.unit : null;
  const source = nodeOf(from.x, from.y, 1, 9);
  const members = plan.cuts.map((cut): Member => {
    const f = T[cut.i] ?? null;
    return { node: nodeOf(cut.x, cut.y, f ? f.w / TRIBE_CARD_W / scale : 1, cut.order), el: c.targets[cut.i]!.unit, follow: f, mesh: f ? stage.take() : null, painted: false, flinched: false, cut };
  });
  const scene: RakeScene = { from: source, point, badge: 'point' in c.source && !!c.source.badge, struck: members.map((v): Struck => ({ node: v.node, cut: v.cut })), lite: LITE_ART || live.size >= FULL };
  const seen = { rows: new Set<Element>(), numbers: [] as Num[] };
  for (const v of members) readNumbers(seen, v.el);
  if (srcEl) readNumbers(seen, srcEl);
  pen.set = BLOOD_SET;
  stage.mount(scale);
  let t = 0, done = false;
  const play = {
    sound,
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      for (const v of members) if (v.mesh) { stage.give(v.mesh); v.mesh = null; }
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(play.end, (plan.end + 2000) / Math.min(1, speed)); // a hidden tab stops the frame clock
  // the source flares: a minion swells a little, a rune's badge too
  if (S && srcEl) S.own(moveCard(srcEl, swellKeys(), SWELL_MS, speed));
  else if ('point' in c.source && c.source.badge) moveCard(c.source.badge, swellKeys(), SWELL_MS, speed);
  const stop = pixiFx.addUpdater((dt) => {
    t += dt * rate;
    if (t >= plan.end) { play.end(); return; }
    if (S) offFrom(source.off!, S.update().now, source, scale);
    let painting = true;
    for (const v of members) {
      const { follow: at, node, cut, mesh } = v;
      if (!at) continue;
      offFrom(node.off!, at.update().now, node, scale);
      const b = t - cut.hit;
      if (!v.flinched && b >= 0) {
        v.flinched = true;
        if (v.el && !at.gone) at.own(moveCard(v.el, flinchKeys(Math.cos(cut.ang) > 0, cut.ang, scale, isSliding(v.el)), RAKE.flinch, speed));
      }
      if (!mesh) continue;
      if (!v.painted && painting && !at.gone && cardReady(at.card)) { // one card is copied per frame, the soonest hit first
        const shape = frameShape(at.card);
        if (shape !== 'loading' || b > -80) {
          painting = false; v.painted = true;
          mesh.setCard(paintCard(at.card, true, levelBox(at.card, at.now.tilt), shape === 'loading' ? null : shape), pixiFx.renderer);
        }
      }
      const l = noLight(), p = flinchAt(b, cut.ang), off = node.off!;
      l.flash = flushAt(b); l.tint = 1.5;
      mesh.mesh.rotation = at.now.tilt + p.rot;
      mesh.draw(node.x + off.dx + p.x, node.y + off.dy + p.y, node.k * off.s, BLOOD_SET, l, node.i);
    }
    const { under, over } = stage;
    under.buf.reset(); over.buf.reset();
    pen.buf = under.buf; drawUnder(pen, t, scene);
    pen.buf = over.buf; drawOver(pen, t, scene);
    under.commit();
    if (over.buf.n > 0) keepNumbersOff(over.holes, seen.numbers, scale);
    over.commit();
  });
  live.add(play);
  return answer;
}

/** End every cast now, with its sound: a seek, a reset, a Skip, the hard stop. */
export function clearRedRakes(): void { for (const p of [...live]) { p.sound?.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot: one surface built and its shaders linked before the first cast, and the three sounds decoded. */
export function warmRedRake(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): RakeStage => { if (pool.length === 0) pool.push(new RakeStage()); return pool[0]!; };
  setTimeout(stage, 0);
  sfx.warmRedRake();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { if (slot === 'under') stage().under.link(renderer); else { stage().spare.link(renderer); stage().over.link(renderer); } }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearRedRakes); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __redRakesLive: redRakesLive, __redRake: playRedRake });
}
