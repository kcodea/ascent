/**
 * CHAMPION'S ALE, playing it (R-FX-CHAMPION-ALE-01, "Rising Arrow"), whoever casts it and in every phase. The picture is `riseDraw.ts` and
 * the Ales' own crystal signs (`aleSigns/signMesh.ts`), its times `riseTiming.ts`. It adds no time to anything: a number goes up as the card lands,
 * and the caller is told when that is.
 *
 * One play is one minion, however many casts are on it. Casts go over each other: the card's lift is worked out from all of them at once,
 * so a cast that comes while the card is up never makes it jump, and it always ends at its own size.
 *
 * PERF: three draw calls a play (one more on the landing). Plays are pooled and the shaders linked at boot. A card is measured once.
 */
import { Container } from 'pixi.js';
import { SignMesh, signSheet } from '../aleSigns/signMesh';
import { atHome, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { onShopAction, shopInputRapid } from '../fx/actionPressure';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { frameShape } from '../tribeBuff/frameShape';
import type { Node } from '../tribeBuff/tribeKit';
import { CardLightMesh, noLight, Pen, TRIBE_FUEL } from '../tribeBuff/tribeMesh';
import { setOf } from '../tribeBuff/tribeTiming';
import arrowUrl from './arrow.webp';
import { ALE_PURPLE, drawArrows, drawLanding, drawPour, drawShadow, FOAM } from './riseDraw';
import { cardLift, cardScale, heatAt, heatTint, RISE, stillAt } from './riseTiming';

const POOL_MAX = 3;
/** More than this many casts of one card on screen at once: the next only lands its number and lifts the card. */
const DRAWN_MAX = 4;
const UNIT = 190, STEP = 1000 / 90, LEAVE = 130;
const FUEL = { ...TRIBE_FUEL, ramps: [ALE_PURPLE, FOAM] };
const ARROW = signSheet(arrowUrl, ['arrow']);
const HEAT_SET = setOf('demon');

/** Can it be drawn now? No (a Skip, reduced motion, no canvas): the Ale's plain look stands in. */
export const canRise = (speed = 1): boolean => ARROW.source !== null && canSpellEdge(speed);

class Stage {
  readonly low = new FireLayer(FUEL);
  readonly high = new FireLayer(FUEL);
  readonly signs = new SignMesh(ALE_PURPLE, ARROW);
  readonly light = new CardLightMesh();
  private readonly under = new Container();
  private readonly over = new Container();
  private offs: (() => void)[] = [];
  constructor() { this.under.addChild(this.low.mesh, this.signs.mesh, this.high.mesh); this.over.addChild(this.light.mesh); }
  mount(scale: number): void {
    this.under.scale.set(scale); this.over.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.under, 'under'), pixiFx.mountLayer(this.over)];
  }
  unmount(): void { for (const off of this.offs) off(); this.offs = []; this.low.clear(); this.signs.clear(); this.high.clear(); this.light.clear(); this.light.mesh.rotation = 0; }
  destroy(): void { this.low.destroy(); this.signs.mesh.destroy(); this.high.destroy(); this.light.destroy(); this.under.destroy(); this.over.destroy(); }
}
/** One cast in a play: when it began (its clock), where its ale leaves from (on the board, in picture units; null: it wells up under the card). */
interface Cast { at: number; from: { x: number; y: number } | null; drawn: boolean; lite: boolean }
interface Play { card: HTMLElement; follow: CardFollow; t: number; speed: number; scale: number; casts: Cast[]; shop: boolean; lift: Animation | null; raise: Animation | null; leaving: number; end: () => void }

const pool: Stage[] = [];
const live = new Set<Play>();
export const risesLive = (): number => live.size;

/** Give the card its move from now on, worked out from every cast on it. The new one takes over before the old one is let go. */
function moveFor(p: Play): void {
  const { follow, t, speed } = p, was = [p.lift, p.raise], at = p.casts.map((c) => c.at), left = stillAt(at) - t;
  p.lift = p.raise = null;
  if (left > 0 && !follow.gone) {
    const n = Math.min(360, Math.max(2, Math.ceil(left / STEP)));
    p.lift = follow.own(moveCard(follow.card, Array.from({ length: n + 1 }, (_, i): Keyframe => ({ scale: i === n ? '1' : cardScale(t + (left * i) / n, at).toFixed(4) })), left, speed));
    // while it is up it lies over the cards beside it
    if (p.lift) p.raise = (follow.card.closest<HTMLElement>('.unit') ?? follow.card).animate([{ zIndex: 9 }, { zIndex: 9 }], { duration: left / speed });
  }
  for (const a of was) a?.cancel();
}
/** The minion was picked up, sold or killed: the card is let go from where it is, and what is round it fades. */
function leave(p: Play): void {
  if (p.leaving > 0) return;
  p.leaving = p.t + 0.001;
  const from = cardScale(p.t, p.casts.map((c) => c.at)), was = [p.lift, p.raise];
  p.lift = !p.follow.gone && Math.abs(from - 1) > 0.002 ? p.follow.own(moveCard(p.follow.card, [{ scale: from.toFixed(4) }, { scale: '1' }], LEAVE, p.speed)) : null;
  p.raise = null;
  for (const a of was) a?.cancel();
}
/** Everything in this layer `f` as strong. */
function dim(l: FireLayer, f: number): void { const { v, n } = l.buf; for (let i = 0; i < n; i++) { v[i * 20 + 6]! *= f; v[i * 20 + 19]! *= f; } }

function open(follow: CardFollow, speed: number): Play {
  const stage = pool.pop() ?? new Stage(), pen = new Pen(), scale = follow.w / UNIT;
  const node: Node = { x: follow.x0 / scale, y: follow.y0 / scale, k: 1, i: 0, hit: RISE.hit, d: 1, gap: 0, set: 0, off: atHome() };
  let over = false, painted = false;
  stage.mount(scale);
  const p: Play = {
    card: follow.card, follow, t: 0, speed, scale, casts: [], shop: !follow.card.closest('.unit'), lift: null, raise: null, leaving: 0,
    end: () => {
      if (over) return;
      over = true;
      clearTimeout(wall); stop(); live.delete(p);
      p.lift?.cancel(); p.raise?.cancel();
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(p.end, 12000); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    p.t += dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    const { t } = p, last = p.casts[p.casts.length - 1];
    if (!last || t > last.at + RISE.end || (p.leaving > 0 && t > p.leaving + LEAVE)) { p.end(); return; }
    offFrom(node.off!, follow.update().now, node, scale);
    if (follow.gone || p.card.classList.contains('dragsrc') || p.card.closest('.unit.dying')) leave(p);
    const fade = p.leaving > 0 ? 1 - (t - p.leaving) / LEAVE : 1, at = p.casts.map((c) => c.at);
    // The card's outline, for its white heat: copied once, before the first landing.
    if (!painted && !follow.gone && t > 30 && cardReady(p.card)) {
      const shape = frameShape(p.card);
      if (shape !== 'loading' || t > RISE.fall) { painted = true; stage.light.setCard(paintCard(p.card, true, levelBox(p.card, follow.now.tilt), shape === 'loading' ? null : shape), pixiFx.renderer); }
    }
    const { low, signs, high } = stage;
    low.buf.reset(); signs.buf.reset(); high.buf.reset();
    pen.buf = low.buf;
    for (const c of p.casts) if (c.drawn && t >= c.at) { if (c.from) drawPour(pen, t - c.at, c.from, node, c.lite); drawArrows(pen, signs.buf, t - c.at, node, t, fade); }
    pen.buf = high.buf;
    pen.on(node);
    drawShadow(pen, node, cardLift(t, at));
    for (const c of p.casts) if (c.drawn) drawLanding(pen, t - c.at, node, c.lite);
    if (fade < 1) { dim(low, fade); dim(high, fade); }
    low.commit(); signs.commit(); high.commit();
    const l = noLight();
    for (const a of at) { const h = heatAt(t - a - RISE.hit) * fade; if (h > l.flash) { l.flash = h; l.tint = heatTint(t - a - RISE.hit); } }
    stage.light.mesh.rotation = node.off!.tilt;
    stage.light.draw(node.x + node.off!.dx, node.y + node.off!.dy, node.off!.s * (p.leaving > 0 ? 1 : cardScale(t, at)), HEAT_SET, l, 0);
  });
  live.add(p);
  return p;
}

export interface RiseOpts {
  /** Where the ale leaves from (screen px): the pointer, whoever cast it, a rune's badge. Null: it wells up under the card. */
  from?: { x: number; y: number } | null;
  speed?: number;
  /** When each cast begins (ms at 1x from now). One cast, now, if left out. */
  at?: readonly number[];
}
/**
 * Raise `el`, once for each cast. Returns when each cast's number goes up (real ms from now), or null when it can not be drawn: the
 * caller plays the Ale's plain look. A minion already lifted takes the new casts on the same play.
 */
export function riseCard(el: Element | null | undefined, o: RiseOpts = {}): number[] | null {
  const speed = o.speed !== undefined && o.speed > 0 ? o.speed : 1, at = o.at ?? [0];
  if (!el || at.length === 0 || !canRise(speed)) return null;
  const follow = CardFollow.of(el);
  if (!follow) return null;
  let p: Play | undefined;
  for (const q of live) if (q.card === follow.card && q.leaving === 0) p = q;
  p ??= open(follow, speed);
  const { t, scale } = p, from = o.from ? { x: o.from.x / scale, y: o.from.y / scale } : null;
  const busy = p.casts.filter((c) => t - c.at < RISE.end).length, rapid = p.shop && shopInputRapid();
  at.forEach((a, i) => p.casts.push({ at: t + a, from, drawn: busy + i < DRAWN_MAX || a >= RISE.end, lite: LITE_ART || rapid || busy + i > 0 }));
  p.casts.sort((a, b) => a.at - b.at);
  p.casts = p.casts.filter((c) => t < c.at + RISE.end);
  moveFor(p);
  return at.map((a) => (a + RISE.hit) / speed);
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearRises(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): a play built and its shaders linked before the first cast. */
export function warmRise(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  void ARROW.load();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) pool.push(new Stage());
      const s = pool[0]!;
      if (slot === 'under') { s.low.link(renderer); s.signs.link(renderer); s.high.link(renderer); } else s.light.link(renderer);
    }, 0);
  });
  // Under rapid input a new action drops the casts of the ones before it that have not begun (R-PERF-APM-01).
  onShopAction((rapid) => {
    if (rapid) for (const p of [...live]) { if (!p.shop || !p.casts.some((c) => c.at > p.t)) continue; p.casts = p.casts.filter((c) => c.at <= p.t); if (p.casts.length) moveFor(p); else p.end(); }
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearRises); });
}

// DEV / perf bench: how many plays are on screen, and where each is. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __riseT: () => [...live].map((p) => p.t), __rise: riseCard });
}
