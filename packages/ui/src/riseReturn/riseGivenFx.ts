/**
 * GETTING RISE, playing it (R-FX-RISE-GIVEN-01). The picture is `riseGiven.ts`. It adds no time to anything: `fx/riseGivenLaunch.ts` and
 * `fx/keywordBeam.ts` say when the souls leave, and show the standing look when they land, whether or not anything can be drawn.
 *
 * PERF: scenes are pooled, built and their shaders linked at boot (`warmRiseGiven`). One Rise is two draws, whatever is in it. The giver is
 * measured as the souls leave, the receiver when it is taken hold of: no layout is read in a frame.
 */
import { Container, type Renderer } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import type { Fuel } from '../felFire/fireMesh';
import { riseLoopAngle, RISE_TURN } from '../kwfx/riseClock';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { sfx } from '../sfx';
import { levelBox } from '../shardStream/cardCut';
import { CARD_W } from '../shardStream/shardDraw';
import { RISE_FUEL, RISE_HUES } from './riseDraw';
import { canDrawRise, onRiseClear, riseTintOf } from './riseFx';
import { drawGiven, RISE_GIVEN, riseRoad, type Souls } from './riseGiven';

/** Over the receiver, but never over its Attack or Health. */
export const RISE_RIM_FUEL: Fuel = { ...RISE_FUEL, holes: 2 };
/** As many as one board can be given at once. */
const POOL_MAX = 7;

class Stage {
  private readonly under = new Container();
  private readonly over = new Container();
  readonly low = new FireLayer(RISE_FUEL, 640);
  readonly high = new FireLayer(RISE_RIM_FUEL, 480);
  private off: (() => void)[] = [];
  constructor() { this.under.addChild(this.low.mesh); this.over.addChild(this.high.mesh); }
  mount(scale: number): void {
    this.under.scale.set(scale); this.over.scale.set(scale);
    this.off = [pixiFx.mountLayer(this.under, 'under'), pixiFx.mountLayer(this.over, 'over')];
  }
  release(): void { for (const f of this.off) f(); this.off = []; this.low.clear(); this.high.clear(); this.high.holes!.fill(0); }
  destroy(): void { this.release(); this.low.destroy(); this.high.destroy(); this.under.destroy(); this.over.destroy(); }
}
const pool: Stage[] = [];
const live = new Set<() => void>();
export const risesGivenLive = (): number => live.size;

/** A giver's box on screen. A point (the pointer, the hero, a rune) has no size. */
export interface From { left: number; top: number; width: number; height: number }
export interface GivenOpts {
  /** The receiver, looked up again as they land: its element may have been replaced. */
  to: () => Element | null;
  /** The giver, read as it starts to let go and again as the souls leave. */
  from: () => From | null;
  /** Ms at 1x until they leave. */
  lead: number; speed: number;
  /** The giver has died, and this is its empty place. */
  dead?: boolean;
  /** Which of several at once this is. */
  index?: number;
}
/** Where the numbers are on a card, about its middle: x, y and radius, each (px on screen, at the card's own size). */
function numbersOf(f: CardFollow): number[] {
  const { now, card } = f, box = levelBox(card, now.tilt), out: number[] = [];
  for (const b of card.querySelectorAll('.badge.atk, .badge.hp')) {
    const q = box(b);
    if (q.width > 0 && out.length < 6) out.push((q.left + q.width / 2 - now.x) / now.s, (q.top + q.height / 2 - now.y) / now.s, (q.width / 2 / now.s) * 1.12);
  }
  return out;
}
/** Two souls set out for `to`. False when nothing can be drawn (reduced motion, a Skip, no card there): the look just appears. */
export function sendSouls(o: GivenOpts): boolean {
  const el = o.to(), a = o.from(), f0 = el && a && canDrawRise(o.speed) ? CardFollow.of(el) : null;
  if (!el || !a || !f0) return false;
  const scale = f0.w / CARD_W, stage = pool.pop() ?? new Stage(), dir = el.closest('[data-zone="tavern"]') ? 1 : -1;
  const giverAt = (r: From): Souls['giver'] => ({ x: (r.left + r.width / 2) / scale, y: (r.top + r.height / 2) / scale, card: r.width > 8 });
  const place = { x: f0.update().now.x / scale, y: f0.now.y / scale };
  const s: Souls = {
    giver: giverAt(a), road: { th: 0, len: 1, pts: new Float32Array(0) }, to: { ...place }, now: place, dead: o.dead === true, first: !o.index, phase: 0, turn: RISE_TURN / o.speed,
    hue: RISE_HUES.indexOf(riseTintOf(el) ?? 'green'), seed: o.index ?? 0,
  };
  let follow = f0, t = -o.lead, set = false, landed = false, numbers: number[] = [], seen = 1, done = false;
  stage.mount(scale);
  const end = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall); stop(); live.delete(end); stage.release();
    if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
  };
  const wall = setTimeout(end, 8000); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    const step = dt * (o.speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    t += step;
    const b = t - RISE_GIVEN.fly;
    if (t >= 0 && !set) {
      set = true;
      const r = o.from();
      if (r) s.giver = giverAt(r);
    }
    if (b >= 0 && !landed) {
      landed = true;
      const now = o.to();
      if (now && now !== el) follow = CardFollow.of(now) ?? follow;
      s.phase = riseLoopAngle(RISE_HUES[s.hue]!) - b * s.turn;
      numbers = numbersOf(follow);
    }
    const { now } = follow.update(), k = now.s / scale, C = Math.cos(now.tilt) * k, S = Math.sin(now.tilt) * k;
    place.x = now.x / scale; place.y = now.y / scale;
    if (s.road.pts.length === 0) { s.to = { ...place }; s.road = riseRoad(s.giver, s.to, dir); }
    else if (set && t - step < 0) { s.to = { ...place }; s.road = riseRoad(s.giver, s.to, dir); }
    // It has gone, or died: what was coming to it fades where it is.
    if (follow.gone || follow.card.closest('.unit')?.classList.contains('dying')) seen -= step / 200;
    if (seen <= 0 || b > RISE_GIVEN.end) { end(); return; }
    const { low, high } = stage;
    low.buf.reset(); high.buf.reset();
    drawGiven(low.buf, high.buf, s, t, seen, LITE_ART);
    for (let i = 0; i < 2; i++) {
      const n = i * 3, on = n < numbers.length, x = numbers[n]!, y = numbers[n + 1]!;
      high.holes!.set(on ? [place.x + C * x - S * y, place.y + S * x + C * y, numbers[n + 2]! * k, 0] : [0, 0, 0, 0], i * 4);
    }
    low.commit(); high.commit();
  });
  live.add(end);
  return true;
}
/** End every one now: a seek, a reset, the hard stop, leaving the Shop. */
export function clearRisesGiven(): void { for (const end of [...live]) end(); }
onRiseClear(clearRisesGiven);

let warmed = false;
/** How many are built at boot: most of what is given at once, so none is built in the middle of a fight. */
const READY = 4;
/** WARM-UP, once at boot (`Game.tsx`): the scenes built, one a tick, and their two shaders linked on the canvases they draw on. */
export function warmRiseGiven(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmRiseGiven();
  pixiFx.onRendererReady((renderer: Renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { if (pool.length === 0) pool.push(new Stage()); pool[0]![slot === 'under' ? 'low' : 'high'].link(renderer); }, 0);
  });
  void pixiFx.ensureUnderSlot();
  const more = (): void => { if (pool.length < READY) { pool.push(new Stage()); setTimeout(more, 60); } };
  setTimeout(more, 0);
}

// DEV / perf bench: how many are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __risesGivenLive?: () => number }).__risesGivenLive = risesGivenLive;
}
