/**
 * BLOODY ALE, playing it (R-FX-BLOODY-ALE-01, "Raised High"), whoever casts it and in every phase. The picture is `swordDraw.ts` and the
 * Ales' own crystal signs (`aleSigns/signMesh.ts`), its times `swordTiming.ts`. It adds no time to anything: a number goes up as the sword
 * lands, and the caller is told when that is.
 *
 * One play is one minion, however many casts are on it. Casts go over each other: the card's lift is worked out from all of them at once,
 * so a cast that comes while the card is up never makes it jump, and it always ends at its own size. Champion's Ale lifts its card the
 * same way (`championAle/`).
 *
 * PERF: five draw calls a play at most, no layout read in a frame. Plays are pooled and the shaders linked at boot. A card and the numbers
 * beside it are measured once.
 */
import { Container } from 'pixi.js';
import { SignMesh, signSheet } from '../aleSigns/signMesh';
import { atHome, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { FireLayer, type Fuel } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { onShopAction, shopInputRapid } from '../fx/actionPressure';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { frameShape } from '../tribeBuff/frameShape';
import { keepNumbersOff, type Num, readNumbers } from '../tribeBuff/tribeFx';
import type { Node } from '../tribeBuff/tribeKit';
import { CardLightMesh, MOST_NUMBERS, noLight, Pen, TRIBE_FUEL } from '../tribeBuff/tribeMesh';
import { BLOOD_SET } from '../tribeBuff/tribeTiming';
import swordUrl from './sword.webp';
import { ALE_RED, drawFroth, drawLanding, drawPour, drawShadow, drawSword, FOAM } from './swordDraw';
import { cardLift, cardScale, heatAt, heatTint, LIFT, LIFT_BESIDE, stillAt, SWORD, SWORD_AGAIN } from './swordTiming';

/** An Ale reaches three minions. */
const POOL_MAX = 3;
/** More than this many casts of one card on screen at once: the next only lands its number and lifts the card. */
const DRAWN_MAX = 4;
const UNIT = 190, STEP = 1000 / 90, LEAVE = 130;
const FUEL: Fuel = { ...TRIBE_FUEL, ramps: [ALE_RED, FOAM] };
/** The glow behind the sword, over the card and never on a number. */
const GLOW_FUEL: Fuel = { ramp: ALE_RED, dark: 'vec3(0.)', ramps: [ALE_RED], holes: MOST_NUMBERS };
const SHEET = signSheet(swordUrl, ['sword']);

/** Can it be drawn now? No (a Skip, reduced motion, no canvas, no picture yet): the Ale's plain look stands in. */
export const canSword = (speed = 1): boolean => { if (SHEET.source === null) void SHEET.load(); return SHEET.source !== null && canSpellEdge(speed); };

class Stage {
  readonly table = new FireLayer(FUEL);
  readonly light = new CardLightMesh();
  readonly glow = new FireLayer(GLOW_FUEL);
  readonly signs = new SignMesh(ALE_RED, SHEET);
  private readonly under = new Container();
  private readonly over = new Container();
  private offs: (() => void)[] = [];
  constructor() { this.under.addChild(this.table.mesh); this.over.addChild(this.light.mesh, this.glow.mesh, this.signs.mesh); }
  mount(scale: number): void {
    this.under.scale.set(scale); this.over.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.under, 'under'), pixiFx.mountLayer(this.over)];
  }
  unmount(): void { for (const off of this.offs) off(); this.offs = []; this.table.clear(); this.glow.clear(); this.signs.clear(); this.light.clear(); this.light.mesh.rotation = 0; }
  destroy(): void { this.table.destroy(); this.glow.destroy(); this.signs.mesh.destroy(); this.light.destroy(); this.under.destroy(); this.over.destroy(); }
}
/** One cast in a play: when it began (its clock), where its ale leaves from (on the board, in picture units; null: there is no stream), and
 *  whether this play draws the froth there (one of the cast's minions does). */
interface Cast { at: number; from: { x: number; y: number } | null; froth: boolean; drawn: boolean; lite: boolean }
interface Play { card: HTMLElement; follow: CardFollow; t: number; speed: number; scale: number; casts: Cast[]; shop: boolean; /** How high it goes. */ high: number; /** Its clock when `lift` began. */ liftFrom: number; lift: Animation | null; raise: Animation | null; leaving: number; rows: Set<Element>; numbers: Num[]; end: () => void }

const pool: Stage[] = [];
const live = new Set<Play>();
export const swordsLive = (): number => live.size;

/** Give the card its move from now on, worked out from every cast on it. The new one takes over before the old one is let go. */
function moveFor(p: Play): void {
  const { follow, t, speed } = p, was = [p.lift, p.raise], at = p.casts.map((c) => c.at), left = stillAt(at) - t;
  p.lift = p.raise = null; p.liftFrom = t;
  if (left > 0 && !follow.gone) {
    const n = Math.min(360, Math.max(2, Math.ceil(left / STEP)));
    p.lift = follow.own(moveCard(follow.card, Array.from({ length: n + 1 }, (_, i): Keyframe => ({ scale: i === n ? '1' : cardScale(t + (left * i) / n, at, p.high).toFixed(4) })), left, speed));
    // while it is up it lies over the cards beside it
    if (p.lift) p.raise = (follow.card.closest<HTMLElement>('.unit') ?? follow.card).animate([{ zIndex: 9 }, { zIndex: 9 }], { duration: left / speed });
  }
  for (const a of was) a?.cancel();
}
/** The minion was picked up, sold or killed: the card is let go from where it is, and what is round it fades. */
function leave(p: Play): void {
  if (p.leaving > 0) return;
  p.leaving = p.t + 0.001; p.liftFrom = p.t;
  const from = cardScale(p.t, p.casts.map((c) => c.at), p.high), was = [p.lift, p.raise];
  p.lift = !p.follow.gone && Math.abs(from - 1) > 0.002 ? p.follow.own(moveCard(p.follow.card, [{ scale: from.toFixed(4) }, { scale: '1' }], LEAVE, p.speed)) : null;
  p.raise = null;
  for (const a of was) a?.cancel();
}
/** Everything on this layer `f` as strong. */
function dim(l: FireLayer, f: number): void { const { v, n } = l.buf; for (let i = 0; i < n; i++) { v[i * 20 + 6]! *= f; v[i * 20 + 19]! *= f; } }

function open(follow: CardFollow, speed: number): Play {
  const stage = pool.pop() ?? new Stage(), pen = new Pen(), scale = follow.w / UNIT;
  const node: Node = { x: follow.x0 / scale, y: follow.y0 / scale, k: 1, i: 0, hit: SWORD.hit, d: 1, gap: 0, set: 0, off: atHome() };
  let over = false, painted = false, born = performance.now();
  stage.mount(scale);
  const p: Play = {
    card: follow.card, follow, t: 0, speed, scale, casts: [], shop: !follow.card.closest('.unit'), high: LIFT, liftFrom: 0, lift: null, raise: null, leaving: 0, rows: new Set(), numbers: [],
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
  const stop = pixiFx.addUpdater((step) => {
    // The first frame's step began before the cast did: a drop is a busy frame, and the light must not run ahead of its card.
    const dt = born > 0 ? Math.min(step, performance.now() - born) : step;
    born = 0;
    p.t += dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    // The card's own move starts on the first painted frame: kept on this clock, so sword, card and number land as one.
    if (p.lift?.playState === 'running' && Math.abs(Number(p.lift.currentTime) * speed - (p.t - p.liftFrom)) > 6) p.lift.currentTime = (p.t - p.liftFrom) / speed;
    const { t } = p, last = p.casts[p.casts.length - 1];
    if (!last || t > last.at + SWORD.end || (p.leaving > 0 && t > p.leaving + LEAVE)) { p.end(); return; }
    offFrom(node.off!, follow.update().now, node, scale);
    if (follow.gone || p.card.classList.contains('dragsrc') || p.card.closest('.unit.dying')) leave(p);
    const fade = p.leaving > 0 ? 1 - (t - p.leaving) / LEAVE : 1, at = p.casts.map((c) => c.at);
    // The card's outline, for its white heat: copied once, before the first landing.
    if (!painted && !follow.gone && t > 30 && cardReady(p.card)) {
      const shape = frameShape(p.card);
      if (shape !== 'loading' || t > SWORD.fall) { painted = true; stage.light.setCard(paintCard(p.card, true, levelBox(p.card, follow.now.tilt), shape === 'loading' ? null : shape), pixiFx.renderer); }
    }
    const { table, glow, signs } = stage;
    table.buf.reset(); glow.buf.reset(); signs.buf.reset();
    pen.buf = table.buf;
    for (const c of p.casts) if (c.from && c.drawn && t >= c.at) { if (c.froth) drawFroth(pen, t - c.at, c.from, c.lite); drawPour(pen, t - c.at, c.from, node); }
    pen.on(node);
    drawShadow(pen, node, cardLift(t, at));
    for (const c of p.casts) if (c.drawn) drawLanding(pen, t - c.at, node, c.lite);
    pen.buf = glow.buf;
    for (const c of p.casts) if (c.drawn) drawSword(pen, signs.buf, t - c.at, node, t, fade);
    if (fade < 1) dim(table, fade);
    keepNumbersOff(glow.holes, p.numbers, scale);
    table.commit(); glow.commit(); signs.commit();
    const l = noLight();
    if (!follow.gone) for (const a of at) { const h = heatAt(t - a - SWORD.hit) * fade; if (h > l.flash) { l.flash = h; l.tint = heatTint(t - a - SWORD.hit); } }
    stage.light.mesh.rotation = node.off!.tilt;
    stage.light.draw(node.x + node.off!.dx, node.y + node.off!.dy, node.off!.s * (p.leaving > 0 ? 1 : cardScale(t, at, p.high)), BLOOD_SET, l, 0);
  });
  live.add(p);
  return p;
}

/** The last froth asked for: a cast tells its minions one by one, and foams once. */
const foamed = { x: 0, y: 0, at: -1e9 };
function firstFoam(from: { x: number; y: number }, at: number): boolean {
  if (Math.abs(foamed.x - from.x) < 3 && Math.abs(foamed.y - from.y) < 3 && Math.abs(foamed.at - at) < 40) return false;
  foamed.x = from.x; foamed.y = from.y; foamed.at = at;
  return true;
}

export interface SwordOpts {
  /** Where the ale leaves from (screen px): the pointer, whoever cast it, a rune's badge. Null: no stream, only the sword. */
  from?: { x: number; y: number } | null;
  speed?: number;
  /** When each cast begins (ms at 1x from now). One cast, now, if left out. */
  at?: readonly number[];
}
/**
 * Raise a sword over `el`, once for each cast. Returns when each lands and its number goes up (real ms from now), or null when it can not
 * be drawn: the caller plays the Ale's plain look. A minion already under one takes the new casts on the same play.
 */
export function raiseSword(el: Element | null | undefined, o: SwordOpts = {}): number[] | null {
  const speed = o.speed !== undefined && o.speed > 0 ? o.speed : 1, asked = o.at ?? [0];
  if (!el || asked.length === 0 || !canSword(speed)) return null;
  const follow = CardFollow.of(el);
  if (!follow) return null;
  let p: Play | undefined;
  for (const q of live) if (q.card === follow.card && q.leaving === 0) p = q;
  p ??= open(follow, speed);
  if (p.numbers.length === 0) readNumbers(p, el);
  const { t, scale } = p, from = o.from ? { x: o.from.x / scale, y: o.from.y / scale } : null, now = performance.now();
  const busy = p.casts.filter((c) => t - c.at < SWORD.end).length, rapid = p.shop && shopInputRapid();
  // Two casts told in the same moment never land as one.
  const at = asked.map((a) => a);
  for (let i = 0; i < at.length; i++) for (const c of [...p.casts].sort((a, b) => a.at - b.at)) if (Math.abs(c.at - t - at[i]!) < 20) at[i] = c.at - t + SWORD_AGAIN;
  at.forEach((a, i) => {
    const drawn = busy + i < DRAWN_MAX || a >= SWORD.end;
    p.casts.push({ at: t + a, from, froth: drawn && o.from ? firstFoam(o.from, now + a / speed) : false, drawn, lite: LITE_ART || rapid || busy + i > 0 });
  });
  p.casts.sort((a, b) => a.at - b.at);
  p.casts = p.casts.filter((c) => t < c.at + SWORD.end);
  // Cards side by side that are up together go a little less high, unless one is already in the air.
  const flat = (q: Play): boolean => cardLift(q.t, q.casts.map((c) => c.at)) === 0;
  const beside = [...live].filter((q) => q !== p && q.leaving === 0 && Math.abs(q.follow.y0 - follow.y0) < follow.w * 0.5 && Math.abs(q.follow.x0 - follow.x0) < follow.w * 1.3);
  if (flat(p)) p.high = beside.length > 0 ? LIFT_BESIDE : LIFT;
  for (const q of beside) if (q.high !== LIFT_BESIDE && flat(q)) { q.high = LIFT_BESIDE; moveFor(q); }
  moveFor(p);
  return at.map((a) => (a + SWORD.hit) / speed);
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearSwords(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): a cast's three plays built, their shaders linked and the sword on the GPU before the first one. */
export function warmSwords(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  void SHEET.load();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) for (let i = 0; i < (LITE_ART ? 1 : POOL_MAX); i++) pool.push(new Stage());
      for (const s of pool) { if (slot === 'under') s.table.link(renderer); else { s.light.link(renderer); s.glow.link(renderer); s.signs.link(renderer); } }
    }, 0);
  });
  // Under rapid input a new action drops the casts of the ones before it that have not begun (R-PERF-APM-01).
  onShopAction((rapid) => {
    if (rapid) for (const p of [...live]) { if (!p.shop || !p.casts.some((c) => c.at > p.t)) continue; p.casts = p.casts.filter((c) => c.at <= p.t); if (p.casts.length) moveFor(p); else p.end(); }
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearSwords); });
}

// DEV / perf bench: how many plays are on screen, and where each is. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __swordT: () => [...live].map((p) => Math.round(p.t)), __sword: raiseSword });
}
