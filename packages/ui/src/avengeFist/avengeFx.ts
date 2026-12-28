/**
 * AN AVENGE GOES OFF, playing it (R-FX-AVENGE-FIST-01, owner 2026-12-27: "Option M for the Avenge medallion looks perfect."). One play for
 * each minion whose Avenge a death sets off, on both sides, starting on that death. The picture is `avengeDraw.ts`; who plays and when,
 * `avengePlan.ts`. What the Avenge then does keeps its own time: nothing waits for this, and several play over each other.
 *
 * Every play of a row shares one surface (three draws however many go off). It follows its card (R-FX-CARD-FOLLOW-01), and leaves with it.
 */
import { atHome, carry, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { triggerFxFor } from '../choreo/stockTriggerFx';
import { bindingAt } from '../choreo/bindings';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { sfx } from '../sfx';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { toStage } from '../stage';
import { Container } from 'pixi.js';
import { frameShape } from '../tribeBuff/frameShape';
import { keepNumbersOff, type Num, readNumbers } from '../tribeBuff/tribeFx';
import type { Node } from '../tribeBuff/tribeKit';
import { CardLightMesh, noLight, OVER_FUEL, Pen, TRIBE_FUEL } from '../tribeBuff/tribeMesh';
import { cardLight, cardPose, drawAvenge, type Fallen, fistPose, type Gem, POSE_FROM, POSE_MS } from './avengeDraw';
import { AVENGE, AVENGE_AGAIN, AVENGE_MAX_SPEED } from './avengeTiming';
import { FistMesh, fistReady, type Keep, loadFist, uploadFist } from './fistMesh';
import { clearTallyHolds, holdTally } from './tallyHold';

const CARD_W = 190, POOL_MAX = 2;
/** Seven avengers at once, with room to spare. */
const MAX_UNDER = 3000, MAX_OVER = 4000;
/** The card's own medallion is hidden from here (this one stands exactly over it), and shown again this long before this one goes. */
const HIDE_AT = 190, SHOW_BEFORE = 40, LEAVE_MS = 130;

interface Play {
  uid: string; follow: CardFollow; node: Node; fallen: Fallen[]; gem: Gem; el: HTMLElement | null; own: boolean; gilded: boolean; speed: number;
  t: number; left: number | null; hidden: Animation | null; moved: boolean; rang: boolean; light: CardLightMesh | null; painted: boolean;
}
class Stage {
  readonly under = new FireLayer(TRIBE_FUEL, MAX_UNDER);
  readonly over = new FireLayer(OVER_FUEL, MAX_OVER);
  readonly fists = new FistMesh();
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  private readonly spare: CardLightMesh[] = [];
  private offs: (() => void)[] = [];
  readonly pens = { under: new Pen(), over: new Pen() };
  scale = 1; plays: Play[] = []; numbers: Num[] = []; rows = new Set<Element>(); stop: (() => void) | null = null; wall: ReturnType<typeof setTimeout> | null = null;
  constructor() {
    this.pens.under.buf = this.under.buf; this.pens.over.buf = this.over.buf;
    this.underBox.addChild(this.under.mesh);
    this.overBox.addChild(this.over.mesh, this.fists.mesh);
    if (!LITE_ART) this.give(this.light());
  }
  private light(): CardLightMesh { const m = new CardLightMesh(); this.overBox.addChildAt(m.mesh, 0); return m; }
  take(): CardLightMesh { return this.spare.pop() ?? this.light(); }
  give(m: CardLightMesh): void { m.clear(); this.spare.push(m); }
  mount(scale: number): void {
    this.scale = scale;
    this.underBox.scale.set(scale); this.overBox.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.underBox, 'under')];
  }
  unmount(): void {
    for (const off of this.offs) off();
    this.offs = []; this.numbers = []; this.rows.clear();
    this.under.clear(); this.over.clear(); this.fists.clear();
  }
  link(renderer: Parameters<FireLayer['link']>[0], slot: 'under' | 'over'): void {
    if (slot === 'under') { this.under.link(renderer); return; }
    this.over.link(renderer); this.fists.link(renderer); this.spare[0]?.link(renderer);
  }
  destroy(): void { for (const m of this.spare) m.destroy(); this.under.destroy(); this.over.destroy(); this.fists.destroy(); this.underBox.destroy(); this.overBox.destroy(); }
}
const pool: Stage[] = [];
const live = new Set<Stage>();
const playing = (uid: string): Play | undefined => { for (const s of live) for (const p of s.plays) if (p.uid === uid && p.left === null) return p; return undefined; };
/** Whose fist rang lately, and until when that stands for the sound of what its Avenge does. */
const began = new Map<string, number>();
export const avengeRings = (uid: string): boolean => (began.get(uid) ?? 0) > performance.now();
/** How many are on screen: a test and bench hook. */
export const avengesLive = (): number => [...live].reduce((n, s) => n + s.plays.length, 0);

/** This card's Avenge plays the fist: unless it has an effect of its own, or is told to play nothing. */
export const avengeIsFist = (cardId: string | null | undefined): boolean => !!cardId && triggerFxFor(cardId, 'avenge') === null && bindingAt(cardId, 'avenge')?.binding !== null;
export const canAvengeFist = (): boolean => typeof document !== 'undefined' && pixiFx.renderer !== null;

const reduced = (): boolean => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The card's own medallion, measured once: where it is from the middle of the card's frame, at the card's own size (card units). */
function gemOf(follow: CardFollow): { gem: Gem; el: HTMLElement | null; own: boolean } {
  const el = follow.card.querySelector<HTMLElement>('.cgem'), own = el?.querySelector('.cgem-tint')?.getAttribute('data-art') === 'avenge', { now } = follow, per = (CARD_W / follow.w) / now.s;
  const box = levelBox(follow.card, now.tilt), r = el && box(el);
  if (!r || r.width <= 0) return { gem: { x: 0, y: 108.5, size: 75 }, el: null, own: false };
  // Level about the card's middle, then from the middle of its frame, as the numbers are (`readNumbers`).
  const mid = box(follow.card.querySelector('.cinner') ?? follow.card), C = Math.cos(-now.tilt), S = Math.sin(-now.tilt);
  const ox = mid.left + mid.width / 2 - now.x, oy = mid.top + mid.height / 2 - now.y;
  const x = r.left + r.width / 2 - mid.left - mid.width / 2 + C * ox - S * oy, y = r.top + r.height / 2 - mid.top - mid.height / 2 + S * ox + C * oy;
  return { gem: { x: x * per, y: y * per, size: r.width * per }, el, own };
}

let kick: { scale: number; frames: Keyframe[] } | null = null;
function kickFrames(scale: number): Keyframe[] {
  if (kick?.scale !== scale) {
    const n = Math.round(POSE_MS / 8);
    kick = { scale, frames: Array.from({ length: n + 1 }, (_, i) => { const p = i === n ? { s: 1, y: 0 } : cardPose(POSE_FROM + (POSE_MS * i) / n); return { scale: p.s.toFixed(4), translate: `0px ${toStage(p.y * scale).toFixed(2)}px` }; }) };
  }
  return kick.frames;
}

export interface AvengeCall {
  uid: string;
  /** The avenger's unit on screen. */
  el: Element | null;
  /** The middle of the slot of everyone it avenges here (screen px). None: it starts at the fist. */
  fallen: readonly { x: number; y: number }[];
  speed?: number;
}
/** Play one, starting now. Returns how long it needs to be seen (real ms), or 0 when nothing is drawn. */
export function playAvenge(c: AvengeCall): number {
  const speed = c.speed !== undefined && c.speed > 0 && Number.isFinite(c.speed) ? c.speed : 1;
  if (!canAvengeFist() || speed > AVENGE_MAX_SPEED) return 0;
  if (!fistReady()) { void loadFist(); return 0; }
  const had = playing(c.uid);
  if (had && had.t < AVENGE_AGAIN) return Math.max(1, AVENGE.read - had.t) / speed; // the one on screen stands for both
  const follow = CardFollow.of(c.el);
  if (!follow) return 0;
  if (had) finish(had);
  const at = follow.w / CARD_W;
  let stage: Stage | undefined;
  for (const s of live) if (Math.abs(s.scale - at) / s.scale < 0.04) stage = s;
  stage ??= open(at);
  const { gem, el, own } = gemOf(follow), k = stage.scale, t = c.fallen.length > 0 ? 0 : AVENGE.alone;
  const spot = (p: { x: number; y: number }): Fallen => ({ x: p.x / k, y: p.y / k });
  readNumbers(stage, follow.card);
  stage.plays.push({
    uid: c.uid, follow, node: { x: follow.x0 / k, y: follow.y0 / k, k: at / k, i: 0, hit: 0, d: 1, gap: 0, set: 0, off: atHome() }, fallen: c.fallen.slice(0, 3).map(spot),
    gem, el, own, gilded: follow.card.classList.contains('golden'), speed, t, left: null, hidden: null, moved: false, rang: false, light: LITE_ART || reduced() ? null : stage.take(), painted: false,
  });
  if (stage.wall) clearTimeout(stage.wall);
  const s = stage;
  stage.wall = setTimeout(() => close(s), 5000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  holdTally(c.uid, (AVENGE.empty - t) / speed);
  began.set(c.uid, performance.now() + 2500 / speed);
  return (AVENGE.read - t) / speed;
}

/** This play is over: the card has its own medallion back. */
function finish(p: Play): void {
  p.hidden?.cancel();
  p.hidden = null;
  for (const s of live) if (s.plays.includes(p)) { s.plays = s.plays.filter((x) => x !== p); if (p.light) s.give(p.light); p.light = null; }
}
function close(s: Stage): void {
  if (!live.has(s)) return;
  for (const p of [...s.plays]) finish(p);
  live.delete(s);
  if (s.wall) clearTimeout(s.wall);
  s.stop?.(); s.stop = s.wall = null;
  s.unmount();
  if (pool.length < POOL_MAX) pool.push(s); else s.destroy();
}
function open(scale: number): Stage {
  const s = pool.pop() ?? new Stage(), quiet = reduced();
  s.mount(scale);
  live.add(s);
  s.stop = pixiFx.addUpdater((dt) => {
    const clock = dt / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
    const { under, over, fists, pens } = s;
    under.buf.reset(); over.buf.reset(); fists.reset();
    let painting = true;
    for (const p of [...s.plays]) {
      p.t += clock * p.speed;
      const { t, follow, node, gem } = p, off = node.off!;
      offFrom(off, follow.update().now, node, s.scale);
      if (p.left === null && (follow.gone || follow.card.closest('.unit')?.classList.contains('dying'))) { p.left = t; p.hidden?.cancel(); p.hidden = null; } // it falls too: its light goes out with it
      if (t >= AVENGE.end || (p.left !== null && t - p.left > LEAVE_MS)) { finish(p); continue; }
      if (!p.rang && t >= AVENGE.slam) { p.rang = true; if (p.left === null) sfx.triggerPulse(); }
      if (!p.moved && t >= POSE_FROM && p.left === null) { p.moved = true; follow.own(moveCard(follow.card, kickFrames(s.scale), POSE_MS, p.speed)); }
      const al = p.left === null ? 1 : 1 - (t - p.left) / LEAVE_MS, show = p.gilded ? AVENGE.end - 260 : AVENGE.end - SHOW_BEFORE;
      if (p.own && p.el && p.left === null) {
        if (!p.hidden && t >= HIDE_AT && t < show) p.hidden = p.el.animate?.([{ opacity: 0 }, { opacity: 0 }], { duration: 4000 / Math.min(1, p.speed) }) ?? null;
        else if (p.hidden && t >= show) { p.hidden.cancel(); p.hidden = null; }
      }
      drawAvenge(pens.under, pens.over, t, node, p.fallen, gem, { quiet, lite: LITE_ART, al });
      // ── the fist itself, on its card: with whatever moves the card, and with the slam's own jolt
      if (t >= HIDE_AT - 20) {
        const f = fistPose(t, quiet), j = p.moved && !quiet ? cardPose(t) : { s: 1, y: 0 }, z = node.k * j.s;
        const at = carry(node, node.x + gem.x * z, node.y + gem.y * z + j.y + f.dy * node.k), x = at.x, y = at.y;
        // Another medallion sits there (the card leads with a different keyword): the fist comes over it and goes again.
        const seen = p.own ? 1 : Math.min(1, Math.max(0, (t - 200) / 70)) * Math.min(1, Math.max(0, (AVENGE.flare + 320 - t) / 160));
        const [a, b] = keeps(s, follow);
        fists.put(x, y, gem.size * z * f.s * off.s, off.tilt, p.gilded ? 1 : f.gold, f.flash, al * seen, a, b);
      }
      // ── the card's own light: its outline is copied well before the rim flares, one card a frame
      if (p.light) {
        if (!p.painted && painting && t > 60 && cardReady(follow.card)) {
          const shape = frameShape(follow.card);
          if (shape !== 'loading') { painting = false; p.painted = true; p.light.setCard(paintCard(follow.card, true, levelBox(follow.card, follow.now.tilt), shape), pixiFx.renderer); }
        }
        const l = noLight(), j = cardPose(t);
        cardLight(l, t, al);
        p.light.mesh.rotation = off.tilt;
        p.light.draw(node.x + off.dx, node.y + off.dy + j.y, node.k * off.s * j.s, 0, l, 0);
      }
    }
    if (s.plays.length === 0) { close(s); return; }
    under.commit();
    if (over.buf.n > 0) keepNumbersOff(over.holes, s.numbers, s.scale);
    over.commit();
    fists.commit();
  });
  return s;
}
/** This card's own Attack and Health, which stay in front of its fist. */
function keeps(s: Stage, follow: CardFollow): Keep[] {
  const out: Keep[] = [];
  for (const { follow: f, x, y, r } of s.numbers) {
    if (f.card !== follow.card || out.length === 2) continue;
    const { now } = f.update(), k = now.s / s.scale, C = Math.cos(now.tilt) * k, S = Math.sin(now.tilt) * k;
    out.push([now.x / s.scale + C * x - S * y, now.y / s.scale + S * x + C * y, r * k]);
  }
  return out;
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearAvenges(): void { for (const s of [...live]) close(s); began.clear(); clearTallyHolds(); }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): one surface built, its shaders linked and the fist on the GPU before the first Avenge. */
export function warmAvenge(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): Stage => { if (pool.length === 0) pool.push(new Stage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { stage().link(renderer, slot); if (slot === 'over') uploadFist(renderer); }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearAvenges); });
}

// DEV / perf bench: where each one on screen is, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __avenges: () => [...live].flatMap((s) => s.plays.map((p) => ({ uid: p.uid, t: Math.round(p.t) }))), __playAvenge: playAvenge });
}
