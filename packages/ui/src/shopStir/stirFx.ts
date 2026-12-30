/**
 * SHOP BUFFS in the Shop, playing them (R-SHOP-STIR-01, owner 2026-12-20). The picture is `stirDraw.ts`, who gave what is the
 * sim's (`shopStirFx`), and `stirShop.ts` turns one into the other.
 *
 * `playStir` is asked once per buff and answers when each Shop minion is struck (ms at 1x from now): that is when its number goes
 * up, the same answer whether or not anything can be drawn. Buffs play over each other and never wait.
 */
import { Container, type Renderer } from 'pixi.js';
import { atHome, type Home, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { pixiFx } from '../pixiFx';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { cardReady, CutCard, levelBox, paintCard } from '../shardStream/cardCut';
import { onShopAction, shopActionEpoch } from '../fx/actionPressure';
import { onShopHurry } from '../fx/shopHurry';
import { place } from '../thaneClang/clangFx';
import { sfx, type SfxHandle } from '../sfx';
import { toStage } from '../stage';
import { frameShape, warmFrameShapes } from './frameShape';
import { BREATH_MS, buildStir, drawStir, GIVER_MS, giverPose, RY, type Stir, STIR_CARD_W, STIR_PURPLE, struckPose, STRUCK_MS } from './stirDraw';
import { PAIRS, TWIN } from './stirTiming';
import { shopStirMix } from './stirMix';
import { warmDraw } from './warmDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** Buffs drawn at once. Past it a new one only lands its numbers. */
const LIVE_MAX = 5;

/** One buff's drawing surface: the mist, what leaves the struck cards, and those cards' own light over them. Pooled. */
class StirStage {
  readonly rings = new FireLayer(STIR_PURPLE);
  readonly aura = new FireLayer(STIR_PURPLE);
  readonly mist = new FireLayer(STIR_PURPLE);
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  private readonly cuts: CutCard[] = [];
  private used = 0;
  private offs: (() => void)[] = [];
  constructor() {
    for (const l of [this.aura, this.mist, this.rings]) this.underBox.addChild(l.mesh);
    this.addCut();
  }
  private addCut(): CutCard { const c = new CutCard(STIR_PURPLE); this.overBox.addChild(c.mesh); this.cuts.push(c); return c; }
  cut(): CutCard { const c = this.cuts[this.used] ?? this.addCut(); this.used++; return c; }
  mount(scale: number): void {
    this.underBox.scale.set(scale); this.overBox.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.underBox, 'under'), pixiFx.mountLayer(this.overBox)];
  }
  /** Compile and draw once on this canvas, off the play path. */
  link(renderer: Renderer, slot: string): void {
    if (slot === 'under') {
      this.mist.link(renderer);
      const layers = [this.mist, this.aura, this.rings], stir = buildStir({ x: 0, y: 200 }, [{ x: 0, y: 0 }], false);
      warmDraw(renderer, this.underBox, () => { drawStir(this.mist.buf, this.aura.buf, this.rings.buf, TWIN.hit + 60, stir); for (const l of layers) l.commit(); }, () => { for (const l of layers) l.clear(); });
      return;
    }
    const cut = this.cuts[0]!, c = document.createElement('canvas');
    c.width = c.height = 16;
    cut.link(renderer);
    warmDraw(renderer, this.overBox, () => { cut.setCard(c, renderer); cut.drawLit(0, 0, 1, 1, 2); }, () => cut.clear());
  }
  release(): void {
    for (const off of this.offs) off();
    this.offs = [];
    for (const l of [this.aura, this.mist, this.rings]) l.clear();
    for (const c of this.cuts) { c.clear(); c.mesh.position.set(0, 0); c.mesh.rotation = 0; }
    this.used = 0;
  }
  destroy(): void { this.release(); for (const c of this.cuts) c.destroy(); for (const l of [this.aura, this.mist, this.rings]) l.destroy(); this.underBox.destroy(); this.overBox.destroy(); }
}

/** `follow`: where the card is right now (`cardFollow.ts`), and `home` its slot in the picture. */
interface Card { el: Element; follow: CardFollow | null; home: Home; hit: number; cut: CutCard; painted: boolean; moved: boolean }
interface Play { stage: StirStage; stir: Stir; t: number; at: number; epoch: number; speed: number; begun: boolean; cards: Card[]; giver: Element | null; follow: CardFollow | null; sound: SfxHandle | null; end: () => void }

const pool: StirStage[] = [];
const live = new Set<Play>();
export const stirsLive = (): number => live.size;
onShopHurry((ms, mine) => { for (const p of live) if (p.t < 0 && mine(p.epoch, p.at)) p.t = Math.min(0, p.t + ms * p.speed); });

const STEP = 1000 / 120;
const frames = (ms: number, at: (t: number) => Keyframe): Keyframe[] => {
  const n = Math.round(ms / STEP);
  return Array.from({ length: n + 1 }, (_, i) => (i === n ? at(1e6) : at((ms * i) / n)));
};
const PUNCH = frames(STRUCK_MS, (t) => ({ scale: struckPose(t - BREATH_MS).s.toFixed(4) }));
const lift = (scale: number): Keyframe[] => frames(GIVER_MS, (t) => { const p = giverPose(t); return { scale: p.s.toFixed(4), translate: `0px ${toStage(p.y * scale).toFixed(2)}px` }; });

export interface StirAsk {
  /** Where the mist leaves from, on screen: the pointer, or null with `giver` for just above that minion. */
  from: { x: number; y: number } | null;
  /** The minion that gives it, and where it stands at rest (or stood, if it has left the board). */
  giver?: Element | null; giverAt?: { x: number; y: number } | null;
  /** The Shop minions it lands on. */
  to: readonly { uid: string; el: Element | null }[];
  /** Every minion in the Shop got it. */
  all: boolean;
  speed?: number; /** Start this long (ms at 1x) from now. */ delayMs?: number;
}

/** Play one Shop buff. Returns when each minion (by uid) is struck, in ms at 1x from now. */
export function playStir(o: StirAsk): Map<string, number> {
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1, delay = Math.max(0, o.delayMs ?? 0);
  const placed = typeof document === 'undefined' ? [] : o.to.flatMap((c) => { const p = c.el && place(c.el); return p && p.w > 0 ? [{ uid: c.uid, p }] : []; }).sort((a, b) => a.p.x - b.p.x);
  const out = new Map(o.to.map((c) => [c.uid, delay + (o.all ? PAIRS.near : TWIN.hit)]));
  if (placed.length === 0) return out;
  const scale = placed[0]!.p.w / STIR_CARD_W, giver = o.giver ? place(o.giver) : null;
  const own = o.giverAt ?? giver;
  const from = o.from ?? (own && { x: own.x, y: own.y - RY * 1.22 * scale }) ?? { x: window.innerWidth / 2, y: placed[0]!.p.y + 180 * scale };
  const told = buildStir({ x: from.x / scale, y: from.y / scale }, placed.map(({ p }) => ({ x: p.x / scale, y: p.y / scale })), o.all).to.map((c) => c.hit);
  placed.forEach((c, i) => out.set(c.uid, delay + told[i]!));
  if (pixiFx.renderer === null || speed > MAX_SPEED || live.size >= LIVE_MAX) return out;
  // The picture is laid out on the cards' slots; each frame it goes with the cards, wherever they are (R-FX-CARD-FOLLOW-01).
  const home = (f: CardFollow | null, p: { x: number; y: number }): Home => ({ x: (f?.x0 ?? p.x) / scale, y: (f?.y0 ?? p.y) / scale, off: atHome() });
  const lead = giver && !o.from ? CardFollow.of(giver.el, o.giverAt) : null, held = placed.map(({ p }) => CardFollow.of(p.el));
  const stir = buildStir({ x: from.x / scale, y: from.y / scale }, placed.map(({ p }, i) => home(held[i]!, p)), o.all, lead ? home(lead, from) : undefined, told);
  const stage = pool.pop() ?? new StirStage();
  stage.mount(scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false;
  const play: Play = {
    stage, stir, t: -delay, at: performance.now(), epoch: shopActionEpoch(), speed, begun: false, giver: giver?.el ?? null, follow: lead, sound: null,
    cards: placed.map(({ p }, i) => ({ el: p.el, follow: held[i]!, home: stir.to[i]!, hit: stir.to[i]!.hit, cut: stage.cut(), painted: false, moved: false })),
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(() => play.end(), 6000 / Math.min(1, speed) + delay / speed); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    const { t } = play;
    if (t < 0) return;
    if (t > stir.end) { play.end(); return; }
    if (!play.begun) {
      play.begun = true;
      play.sound = sfx.shopStir(shopStirMix(stir.to[0]!.hit), speed);
      const a = moveCard(play.giver, lift(scale), GIVER_MS, speed);
      play.follow?.own(a);
    }
    for (const c of [play, ...play.cards]) if (c.follow) { const h = 'home' in c ? c.home : stir.giver; offFrom(h.off!, c.follow.update().now, h, scale); }
    for (const l of [stage.mist, stage.aura, stage.rings]) l.buf.reset();
    drawStir(stage.mist.buf, stage.aura.buf, stage.rings.buf, t, stir);
    for (const l of [stage.mist, stage.aura, stage.rings]) l.commit();
    light(play);
  });
  live.add(play);
  return out;
}

/** The struck cards: each draws a breath, then flashes and cools. One card is copied a frame, well before its light is due. */
function light(play: Play): void {
  let painting = true;
  for (const c of play.cards) {
    const b = play.t - c.hit;
    if (!c.moved && b >= -BREATH_MS) { c.moved = true; const a = moveCard(c.el, PUNCH, STRUCK_MS, 1); c.follow?.own(a); }
    if (painting && !c.painted && cardReady(c.el)) {
      painting = false;
      c.painted = true;
      c.cut.setCard(paintCard(c.el, true, levelBox(c.el, c.follow?.now.tilt ?? 0), frameShape(c.el)), pixiFx.renderer);
    }
    const pose = struckPose(b), { x, y } = c.home, { dx, dy, s, tilt } = c.home.off!;
    c.cut.mesh.position.set(x + dx, y + dy);
    c.cut.mesh.rotation = tilt;
    c.cut.drawLit(0, 0, s * pose.s, pose.flash, pose.tint);
  }
}

// Rapid Shop input (R-PERF-APM-01): a buff of an earlier action that has not started does not.
onShopAction((rapid) => { if (rapid) for (const p of [...live]) if (!p.begun) p.end(); });

/** End every buff now, with its sound. */
export function clearStirs(): void {
  for (const p of [...live]) { p.sound?.stop(); p.end(); }
}

let warmed = false;
/** WARM-UP, once at boot: the shaders linked, one stage built and the sounds decoded before the first buff. */
export function warmShopStir(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): StirStage => { if (pool.length === 0) pool.push(new StirStage()); return pool[0]!; };
  setTimeout(() => { stage(); warmFrameShapes(); sfx.warmShopStir(); }, 0);
  pixiFx.onRendererReady((renderer, slot) => { if (slot !== 'above') setTimeout(() => stage().link(renderer, slot), 0); });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearStirs); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __stirsLive: stirsLive, __stir: playStir });
}
