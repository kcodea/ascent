/**
 * SPINETAIL'S SPIN WHIP, playing it (R-SPINETAIL-WHIP-01, owner 2026-12-22). Each fire of his Shout is one play: he coils, spins twice,
 * and his tail throws three bone needles into every ally; each ally loses its Health as its first needle lands and gets its +1/+1 as
 * its spines burst. In the Shop, at End of Turn and in a fight, on both sides. What it looks like is `whipDraw.ts`; when each thing
 * happens, `whipTiming.ts`.
 *
 * `playWhip` answers at once with WHEN each minion is hit and bursts (ms at 1x from now): the caller lands its numbers then, and
 * the answer is the same whether or not anything can be drawn. Plays go over each other and over everything else; nothing waits.
 * WHEN is told from the slots; WHERE everything is drawn follows the cards, whatever moves them (`cardFollow.ts`, R-FX-CARD-FOLLOW-01).
 */
import { Container, Sprite, Texture } from 'pixi.js';
import { atHome, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { FEL, FireLayer, type Fuel } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { onShopAction } from '../fx/actionPressure';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { isSliding } from '../rowSlide';
import { sfx, type SfxHandle } from '../sfx';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { toStage } from '../stage';
import { frameShape } from '../tribeBuff/frameShape';
import type { Node } from '../tribeBuff/tribeKit';
import { CardLightMesh, MOST_NUMBERS, noLight, Pen, TRIBE_FUEL } from '../tribeBuff/tribeMesh';
import { setOf, TRIBE_CARD_W } from '../tribeBuff/tribeTiming';
import { bloom, buildScene, drawOver, drawUnder, flinch, JOLT_MS, joltPose, selfFlinch, SPIN_MS, spinNumbers, spinPose, type Spines, SWELL_MS, swellPose, type WhipScene } from './whipDraw';
import { whipMix } from './whipMix';
import { forgetOwed } from './whipOwed';
import { needleTexture, shadowTexture } from './whipNeedle';
import { WHIP, WHIP_PITCH, WHIP_SELF_BURST, WHIP_SELF_HIT, whipBurstAt, whipHitAt } from './whipTiming';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
const MAX_PICTURES = 5000;
/** Plays drawn in full at once. Past it a new one leaves out its loose motes, and past `MOST` it is not drawn. The numbers are never affected. */
export const FULL = 2, MOST = 5;

/** Fel green for the whip, Beast green for the healing. */
const WHIP_FUEL: Fuel = { ...TRIBE_FUEL, ramp: FEL.ramp, ramps: [FEL.ramp, ['#05240c', '#1d7a2a', '#4fd048', '#b9ff8a', '#fbffe8']] };
/** What crosses over the cards is never drawn on an Attack or a Health. */
const WHIP_OVER: Fuel = { ...WHIP_FUEL, holes: MOST_NUMBERS };
/** The card light's own colour sets (`TRIBE_SETS`): the flinch is red, the bloom Beast green. */
const RED = setOf('kobold'), GREEN = setOf('beast');

export interface WhipEnd { uid: string; el: Element | null; /** False: it falls to the hit, and gets no +1/+1. */ fed?: boolean }
export interface WhipAsk {
  giver: string;
  /** Everyone the whip reaches, the giver among them, left to right. */
  row: readonly WhipEnd[];
  speed?: number; shop?: boolean;
  /** Start this long from now (ms at 1x): a second fire of the same Shout. */
  delay?: number;
}
/** When each minion is hit and when its spines burst, ms at 1x from the call. `end`: the last burst. */
export interface WhipPlan { hit: Map<string, number>; burst: Map<string, number>; end: number }

interface Member { uid: string; node: Node; el: Element | null; follow: CardFollow | null; mesh: CardLightMesh | null; painted: boolean; jolted: boolean; swelled: boolean; hit: number; burst: number; fed: boolean }
interface Run { from: number; scene: WhipScene; giver: Member; allies: Member[]; begun: boolean; lite: boolean; sound: SfxHandle | null; moves: Animation[] }
interface Num { follow: CardFollow; x: number; y: number; r: number }
interface Play { shop: boolean; stage: WhipStage; t: number; scale: number; speed: number; runs: Run[]; rows: Set<Element>; numbers: Num[]; arm: () => void; end: () => void }

/** The bone spines of one layer: pooled sprites, handed out afresh every frame. */
class SpineSet {
  readonly box = new Container();
  private readonly list: Sprite[] = [];
  private n = 0;
  constructor(private readonly shadows: boolean) {}
  begin(): void { this.n = 0; }
  private next(tex: Texture, add: boolean): Sprite {
    let s = this.list[this.n];
    if (!s) { s = new Sprite(tex); this.list.push(s); this.box.addChild(s); }
    this.n += 1;
    s.texture = tex; s.blendMode = add ? 'add' : 'normal'; s.visible = true;
    return s;
  }
  /** `x`, `y`: its tip. */
  put(x: number, y: number, rot: number, len: number, alpha: number, flash = 0, lift = 0): void {
    if (alpha <= 0.01 || len <= 1) return;
    const tex = needleTexture(), w = len / tex.width, h = (len * 0.34) / tex.height;
    if (this.shadows && lift > 0) {
      const sh = shadowTexture(), q = this.next(sh, false);
      q.anchor.set(0.985, 0.5); q.position.set(x + 5 + 16 * lift, y + 8 + 24 * lift); q.rotation = rot; q.scale.set(len / sh.width, (len * 0.34) / sh.height); q.alpha = 0.24 * alpha;
    }
    const s = this.next(tex, false);
    s.anchor.set(0.985, 0.5); s.position.set(x, y); s.rotation = rot; s.scale.set(w, h); s.alpha = alpha;
    if (flash > 0.02) { const f = this.next(tex, true); f.anchor.set(0.985, 0.5); f.position.set(x, y); f.rotation = rot; f.scale.set(w, h); f.alpha = Math.min(1, flash) * alpha; }
  }
  end(): void { for (let i = this.n; i < this.list.length; i++) this.list[i]!.visible = false; }
  clear(): void { this.n = 0; this.end(); }
  destroy(): void { this.box.destroy({ children: true }); }
}

/** The outline last copied from a card, kept a moment: a whip that follows at once reuses it instead of copying a turning card. */
const OUTLINES = new WeakMap<Element, { pic: HTMLCanvasElement; at: number }>(), OUTLINE_MS = 3000;
function copyOf(pic: HTMLCanvasElement): HTMLCanvasElement | null {
  const c = document.createElement('canvas');
  c.width = pic.width; c.height = pic.height;
  const g = c.getContext('2d');
  if (!g) return null;
  g.drawImage(pic, 0, 0);
  return c;
}
/** One board's drawing surface: the light under the cards, the light on them, and what crosses over them. Pooled. */
class WhipStage {
  readonly under = new FireLayer(WHIP_FUEL, MAX_PICTURES);
  readonly over = new FireLayer(WHIP_OVER, MAX_PICTURES);
  readonly spinesUnder = new SpineSet(false);
  readonly spinesOver = new SpineSet(true);
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  private readonly free: CardLightMesh[] = [];
  private offs: (() => void)[] = [];
  constructor() {
    this.underBox.addChild(this.under.mesh, this.spinesUnder.box);
    this.overBox.addChild(this.over.mesh, this.spinesOver.box);
    this.give(this.make());
  }
  private make(): CardLightMesh { const m = new CardLightMesh(); this.overBox.addChildAt(m.mesh, 0); return m; } // the needles stay on top of the light
  take(): CardLightMesh { return this.free.pop() ?? this.make(); }
  give(m: CardLightMesh): void { m.clear(); this.free.push(m); }
  get spare(): CardLightMesh { return this.free[0]!; }
  mount(scale: number): void {
    this.underBox.scale.set(scale); this.overBox.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.underBox, 'under')];
  }
  unmount(): void { for (const off of this.offs) off(); this.offs = []; this.under.clear(); this.over.clear(); this.spinesUnder.clear(); this.spinesOver.clear(); }
  destroy(): void { for (const m of this.free) m.destroy(); this.under.destroy(); this.over.destroy(); this.spinesUnder.destroy(); this.spinesOver.destroy(); this.underBox.destroy(); this.overBox.destroy(); }
}

const pool: WhipStage[] = [];
const live = new Set<Play>();
/** Plays on screen now: a test and bench hook. */
export const whipsLive = (): number => [...live].reduce((n, p) => n + p.runs.length, 0);

const STEP = 1000 / 120;
const sampled = (ms: number, at: (t: number) => Keyframe): Keyframe[] => { const n = Math.max(1, Math.round(ms / STEP)); return Array.from({ length: n + 1 }, (_, i) => at((ms * i) / n)); };
let spinFrames: Keyframe[] | null = null, fadeFrames: Keyframe[] | null = null, swellFrames: Keyframe[] | null = null;
/** He coils, spins twice and settles: `rotate` and `scale` alone, so the compositor runs it. */
const spinMove = (): Keyframe[] => (spinFrames ??= sampled(SPIN_MS, (t) => { const p = t >= SPIN_MS ? { rot: 4 * Math.PI, s: 1 } : spinPose(t); return { rotate: `${p.rot.toFixed(4)}rad`, scale: p.s.toFixed(4) }; }));
const fadeMove = (): Keyframe[] => (fadeFrames ??= sampled(WHIP.go + WHIP.dur + 60, (t) => ({ opacity: spinNumbers(t).toFixed(3) })));
const swellMove = (): Keyframe[] => (swellFrames ??= sampled(SWELL_MS, (t) => ({ scale: swellPose(t).toFixed(4) })));

function finish(play: Play, r: Run, stopped: boolean): void {
  for (const m of [r.giver, ...r.allies]) if (m.mesh) { play.stage.give(m.mesh); m.mesh = null; }
  if (stopped) { r.sound?.stop(); for (const a of r.moves) a.cancel(); }
  r.moves = [];
}

function open(scale: number, speed: number, shop: boolean): Play {
  const stage = pool.pop() ?? new WhipStage();
  stage.mount(scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const pen = new Pen();
  const holes = stage.over.holes!;
  /** A spine that would lie on an Attack or a Health is left out. */
  const clear = (x: number, y: number): boolean => { for (let i = 0; i < MOST_NUMBERS && holes[i * 4 + 2]! > 0; i++) if (Math.hypot(x - holes[i * 4]!, y - holes[i * 4 + 1]!) < holes[i * 4 + 2]! * 1.5) return false; return true; };
  const spines: Spines = {
    over: (x, y, rot, len, alpha, flash, lift) => { if (clear(x - Math.cos(rot) * len * 0.3, y - Math.sin(rot) * len * 0.3)) stage.spinesOver.put(x, y, rot, len, alpha, flash, lift); },
    under: (x, y, rot, len, alpha) => stage.spinesUnder.put(x, y, rot, len, alpha),
  };
  let done = false, wall: ReturnType<typeof setTimeout> | null = null;
  const play: Play = {
    shop, stage, t: 0, scale, speed, runs: [], rows: new Set(), numbers: [],
    arm: () => { if (wall) clearTimeout(wall); wall = setTimeout(() => play.end(), 8000 / Math.min(1, speed)); }, // a hidden tab stops the frame clock
    end: () => {
      if (done) return;
      done = true;
      if (wall) clearTimeout(wall);
      stop();
      live.delete(play);
      for (const r of play.runs) finish(play, r, true);
      play.runs = [];
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  play.arm();
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    play.runs = play.runs.filter((r) => { if (play.t - r.from < r.scene.last + WHIP.tail) return true; finish(play, r, false); return false; });
    if (play.runs.length === 0) { play.end(); return; }
    const { under, over } = stage;
    under.buf.reset(); over.buf.reset();
    stage.spinesUnder.begin(); stage.spinesOver.begin();
    keepNumbers(play);
    let painting = true;
    const frameNow = performance.now();
    for (const r of play.runs) {
      const t = play.t - r.from;
      if (t < 0) continue;
      for (const m of [r.giver, ...r.allies]) if (m.follow) offFrom(m.node.off!, m.follow.update().now, m.node, play.scale);
      beats(play, r, t);
      pen.buf = under.buf;
      drawUnder(pen, spines, t, r.scene, r.lite);
      pen.buf = over.buf;
      drawOver(pen, spines, t, r.scene, r.lite);
      for (const m of [r.giver, ...r.allies]) {
        const { mesh, follow: at, node } = m;
        if (!mesh || !at) continue;
        if (!m.painted) { // one card is copied per frame, the soonest hit first; its light starts well after
          const { card } = at;
          // a second whip starts while he still turns from the first (Gilded): it takes the outline the first one copied
          const had = OUTLINES.get(card), lean = at.now.tilt + (m === r.giver && t < SPIN_MS ? spinPose(t).rot : 0);
          let outline: HTMLCanvasElement | null = had && frameNow - had.at < OUTLINE_MS ? copyOf(had.pic) : null;
          if (!outline) {
            if (!painting || !cardReady(card) || Math.abs(lean) > 0.3) continue; // a card turned far can not be copied level: wait for it
            const shape = frameShape(card);
            if (shape === 'loading' && t < m.hit - 40) continue; // a frame not seen lately: decoding, a frame or two
            painting = false;
            try { outline = paintCard(card, true, levelBox(card, lean), shape === 'loading' ? null : shape); } catch { outline = null; }
            if (outline) OUTLINES.set(card, { pic: outline, at: frameNow });
          }
          m.painted = true;
          if (!outline) { mesh.mesh.visible = false; m.mesh = null; continue; } // no outline: this card goes without its light
          mesh.setCard(outline, pixiFx.renderer);
        }
        const l = noLight(), self = m === r.giver, red = self ? selfFlinch(t - m.hit) : flinch(t - m.hit), glow = m.fed ? bloom(t - m.burst) : null;
        if (glow) Object.assign(l, glow);
        else if (red > 0.004) { l.flash = red; l.tint = 1.5; }
        const pose = self && t < SPIN_MS ? spinPose(t) : null, sw = m.fed ? swellPose(t - m.burst) : 1, { off } = node;
        mesh.mesh.rotation = at.now.tilt + (pose?.rot ?? 0);
        mesh.draw(node.x + off!.dx, node.y + off!.dy, node.k * off!.s * (pose?.s ?? 1) * sw, glow ? GREEN : RED, l, node.i);
      }
    }
    under.commit(); over.commit();
    stage.spinesUnder.end(); stage.spinesOver.end();
  });
  live.add(play);
  return play;
}

/** Where every Attack and Health of the row is right now: nothing that crosses over the cards is drawn there. */
function keepNumbers(play: Play): void {
  const holes = play.stage.over.holes!;
  let n = 0;
  for (const { follow: f, x, y, r } of play.numbers) {
    if (n >= MOST_NUMBERS || f.gone) continue;
    const { now } = f.update(), k = now.s / play.scale, C = Math.cos(now.tilt) * k, S = Math.sin(now.tilt) * k;
    holes.set([now.x / play.scale + C * x - S * y, now.y / play.scale + S * x + C * y, r * k, 0], n * 4);
    n += 1;
  }
  if (n < MOST_NUMBERS) holes[n * 4 + 2] = 0;
}
/** The numbers of the row this card stands in, measured once per play. */
function readNumbers(play: Play, el: Element | null): void {
  const row = el?.closest('.row');
  if (!row || play.rows.has(row)) return;
  play.rows.add(row);
  for (const card of row.querySelectorAll('.card')) {
    const f = CardFollow.of(card);
    if (!f) continue;
    const { now } = f, box = levelBox(card, now.tilt), C = Math.cos(-now.tilt) / now.s, S = Math.sin(-now.tilt) / now.s;
    const mid = box(card.querySelector('.cinner') ?? card), ox = mid.left + mid.width / 2 - now.x, oy = mid.top + mid.height / 2 - now.y;
    for (const b of card.querySelectorAll('.badge.atk, .badge.hp')) {
      const q = box(b), dx = q.left + q.width / 2 - mid.left - mid.width / 2, dy = q.top + q.height / 2 - mid.top - mid.height / 2;
      if (q.width > 0) play.numbers.push({ follow: f, x: dx / now.s + C * ox - S * oy, y: dy / now.s + S * ox + C * oy, r: (q.width / 2 / now.s) * 1.12 });
    }
  }
}

/** What happens once, on its moment: the sound and his spin as it starts, each ally's jolt as its first needle lands, and each swell as the spines burst. */
function beats(play: Play, r: Run, t: number): void {
  const own = (m: Member, a: Animation | null): void => { if (a) { m.follow?.own(a); r.moves.push(a); } };
  if (!r.begun) {
    r.begun = true;
    r.sound = sfx.spinWhip(whipMix(r.scene.sides, r.scene.hit, r.scene.burst.filter((_, j) => r.scene.fed[j])), play.speed);
    const el = (r.giver.el ?? r.giver.follow?.card ?? null) as HTMLElement | null;
    if (el) {
      own(r.giver, moveCard(el, spinMove(), SPIN_MS, play.speed));
      // he is over his neighbours while he turns, and his numbers are out of sight
      try { r.moves.push(el.animate([{ zIndex: 14 }, { zIndex: 14 }], { duration: SPIN_MS / play.speed })); } catch { /* an old browser: he turns in his place in the stack */ }
      for (const b of el.querySelectorAll('.badge.atk, .badge.hp')) { try { r.moves.push(b.animate(fadeMove(), { duration: (WHIP.go + WHIP.dur + 60) / play.speed, easing: 'linear' })); } catch { /* as above */ } }
    }
  }
  for (const m of [...r.allies, r.giver]) {
    const self = m === r.giver, el = m.el ?? m.follow?.card ?? null;
    if (!self && !m.jolted && t >= m.hit) {
      m.jolted = true;
      if (el) {
        const sliding = isSliding(el), mine = r.scene.needles.filter((n) => n.c === m.node).map((n) => ({ ms: n.t1 - m.hit, ca: Math.cos(n.a), sa: Math.sin(n.a) * 0.4, d: n.d })), ms = Math.max(...mine.map((n) => n.ms)) + JOLT_MS;
        own(m, moveCard(el, sampled(ms, (b) => { const p = b >= ms ? { x: 0, y: 0, rot: 0 } : joltPose(b, mine); return sliding ? { rotate: `${p.rot.toFixed(4)}rad` } : { translate: `${toStage(p.x * play.scale).toFixed(2)}px ${toStage(p.y * play.scale).toFixed(2)}px`, rotate: `${p.rot.toFixed(4)}rad` }; }), ms, play.speed));
      }
    }
    if (m.fed && !m.swelled && t >= m.burst) { m.swelled = true; if (el) own(m, moveCard(el, swellMove(), SWELL_MS, play.speed)); }
  }
}

/** When everyone in `row` is hit and bursts, from where they stand (`gap`: how far along the row from him, a card being 190 wide). */
function planOf(o: WhipAsk, gapOf: (i: number) => number): WhipPlan {
  const delay = o.delay ?? 0, plan: WhipPlan = { hit: new Map(), burst: new Map(), end: delay + WHIP_SELF_BURST };
  o.row.forEach((c, i) => {
    const self = c.uid === o.giver, gap = self ? 0 : gapOf(i);
    plan.hit.set(c.uid, delay + (self ? WHIP_SELF_HIT : whipHitAt(gap)));
    const burst = delay + (self ? WHIP_SELF_BURST : whipBurstAt(gap));
    plan.burst.set(c.uid, burst);
    plan.end = Math.max(plan.end, burst);
  });
  return plan;
}

/** One fire of his Shout, starting now (or `delay` from now). */
export function playWhip(o: WhipAsk): WhipPlan {
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1, gi = Math.max(0, o.row.findIndex((c) => c.uid === o.giver));
  const flat = (): WhipPlan => planOf(o, (i) => (i - gi) * WHIP_PITCH);
  if (typeof document === 'undefined') return flat();
  const follows = o.row.map((c) => CardFollow.of(c.el)), gf = follows[gi] ?? null;
  if (!gf || o.row[gi]?.uid !== o.giver) return flat();
  const k = gf.w / TRIBE_CARD_W;
  // a neighbour is never nearer than a card's width, however the row is squeezed: its needles need room to fly
  const gapOf = (i: number): number => { const f = follows[i]; if (!f) return (i - gi) * WHIP_PITCH; const g = (f.x0 - gf.x0) / k; return Math.sign(g || i - gi) * Math.max(120, Math.abs(g)); };
  const plan = planOf(o, gapOf);
  if (speed > MAX_SPEED || pixiFx.renderer === null) return plan;
  const play = [...live].find((p) => p.speed === speed && p.shop === (o.shop === true) && Math.abs(p.scale - k) / p.scale < 0.04) ?? open(k, speed, o.shop === true);
  if (play.runs.length >= MOST) return plan;
  const s = play.scale;
  const member = (c: WhipEnd, f: CardFollow | null, i: number): Member => ({
    uid: c.uid, el: c.el, follow: f, mesh: f ? play.stage.take() : null, painted: false, jolted: false, swelled: false, fed: c.fed !== false,
    node: { x: (f?.x0 ?? gf.x0 + (i - gi) * WHIP_PITCH * k) / s, y: (f?.y0 ?? gf.y0) / s, k: f ? f.w / TRIBE_CARD_W / s : 1, i, hit: 0, d: i < gi ? -1 : 1, gap: 0, set: 0, off: atHome() },
    hit: plan.hit.get(c.uid)! - (o.delay ?? 0), burst: plan.burst.get(c.uid)! - (o.delay ?? 0),
  });
  const giver = member(o.row[gi]!, gf, gi), allies = o.row.flatMap((c, i) => (i === gi || !follows[i] ? [] : [member(c, follows[i]!, i)]));
  // the scene is drawn where the cards stand, and timed as the plan says: an ally's node sits where its gap puts it
  for (const m of allies) m.node.x = giver.node.x + gapOf(m.node.i) * (k / s);
  const scene = buildScene(giver.node, allies.map((m) => m.node), allies.map((m) => m.fed));
  play.runs.push({ from: play.t + (o.delay ?? 0), scene, giver, allies, begun: false, lite: LITE_ART || play.runs.length >= FULL, sound: null, moves: [] });
  play.arm();
  readNumbers(play, gf.card);
  return plan;
}

// Rapid Shop input (R-PERF-APM-01): a play of an earlier action that has not started does not.
onShopAction((rapid) => {
  if (!rapid) return;
  for (const p of live) if (p.shop) p.runs = p.runs.filter((r) => { if (r.begun) return true; finish(p, r, true); return false; });
});

/** End every play now, with its sound: a seek, a reset, the hard stop. */
export function clearWhips(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot: the shaders compiled, one surface built and the needle drawn before the first whip, and the sounds decoded. */
export function warmWhips(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): WhipStage => { if (pool.length === 0) pool.push(new WhipStage()); return pool[0]!; };
  setTimeout(() => { stage(); needleTexture(); shadowTexture(); }, 0);
  sfx.warmSpinWhip();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (slot === 'under') { stage().under.link(renderer); return; }
      stage().spare.link(renderer); stage().over.link(renderer);
      const system = (renderer as unknown as { texture?: { initSource?: (s: unknown) => void } }).texture;
      try { system?.initSource?.(needleTexture().source); system?.initSource?.(shadowTexture().source); } catch { /* a lost context: the first draw uploads them */ }
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(() => { clearWhips(); forgetOwed(); }); }); // a fight skipped: no picture, and every number as it is
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __whipsLive: whipsLive, __playWhip: playWhip });
}
