/**
 * THE TRIBE BUFF EFFECTS, playing them (R-TRIBE-BUFF-01, owner 2026-12-20). A Dwarf, Demon, Spirit, Mech, Neutral or all-types minion
 * that buffs its allies plays its tribe's own effect instead of the shared recoloured ribbon: in a fight, in the Shop and at Start and
 * End of Turn, on both sides. What each looks like is `tribeDraw.ts`; who plays which and when each ally is reached, `tribeTiming.ts`.
 *
 * Every caller asks once per ally (`askTribe`) and is told when that ally is reached: that is when its number goes up, and the answer
 * is the same whether or not anything can be drawn. The gains one giver hands out in one moment become ONE play for the whole row.
 * Plays go over each other; nothing waits for anything, and the fight's clock is never held for one.
 */
import type { Tribe } from '@game/core';
import { Container } from 'pixi.js';
import { bringToHorn, hornNumber } from '../captainHorn/hornNumber';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { onShopAction } from '../fx/actionPressure';
import { pixiFx } from '../pixiFx';
import { isSliding, slideLeft } from '../rowSlide';
import { sfx, type SfxHandle } from '../sfx';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { followSlot } from '../slotFollow';
import { toScreen, toStage } from '../stage';
import { place, type Placed } from '../thaneClang/clangFx';
import { frameShape } from './frameShape';
import { TRIBE_ART } from './tribeDraw';
import { halo, type Node, pulse, type Row, RY } from './tribeKit';
import { CardLightMesh, noLight, Pen, TRIBE_FUEL } from './tribeMesh';
import { JOIN_MS, lookOf, setOf, TRIBE_CARD_W, tribeEndAt, tribeHitAt, type TribeLook } from './tribeTiming';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** One surface carries every play of a row at once. */
export const MAX_PICTURES = 12000;
/** Plays drawn in full at once. Past it a new one leaves out its loose sparks, and past `MOST` it is not drawn: it would lie exactly
 *  over the ones still up. The numbers are never affected. */
export const FULL = 2, MOST = 6;

/** One end of a buff. `x`, `y`: the centre of `el`'s box where it RESTS (screen px), so a card mid-lunge or mid-slide is still met at
 *  its slot. `el` null: a minion that has left the board (a fallen Echo); the effect leaves from its last place.
 *  `slid`: how far a Shop card still is from its new slot (screen px). */
export interface TribeEnd { uid: string | null; el: Element | null; x: number; y: number; slid?: number }
export interface TribeAsk { look: TribeLook; from: TribeEnd; to: TribeEnd; enemy?: boolean; speed?: number; shop?: boolean }

/** `home`: its card is at its slot (the light on the card is left out when it is not). */
interface Member { node: Node; el: Element | null; card: Placed | null; mesh: CardLightMesh | null; painted: boolean; moved: boolean; slide: (() => number) | null; x0: number }
interface Run { look: TribeLook; key: string; from: number; asked: number; end: number; first: number; row: Row; giver: Member; allies: Map<string, Member>; gone: boolean; begun: boolean; sound: SfxHandle | null }
interface Play { shop: boolean; stage: TribeStage; t: number; scale: number; speed: number; runs: Run[]; pictures: Map<Element, HTMLCanvasElement | null>; arm: () => void; end: () => void }

/** One row's drawing surface: the light under the cards, and the light on them. Pooled. */
class TribeStage {
  readonly under = new FireLayer(TRIBE_FUEL, MAX_PICTURES);
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  private readonly free: CardLightMesh[] = [];
  private offs: (() => void)[] = [];
  constructor() { this.underBox.addChild(this.under.mesh); this.give(this.make()); }
  private make(): CardLightMesh { const m = new CardLightMesh(); this.overBox.addChild(m.mesh); return m; }
  take(): CardLightMesh { return this.free.pop() ?? this.make(); }
  give(m: CardLightMesh): void { m.clear(); this.free.push(m); }
  get spare(): CardLightMesh { return this.free[0]!; }
  mount(scale: number): void {
    this.underBox.scale.set(scale); this.overBox.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.underBox, 'under')];
  }
  unmount(): void { for (const off of this.offs) off(); this.offs = []; this.under.clear(); }
  destroy(): void { for (const m of this.free) m.destroy(); this.under.destroy(); this.underBox.destroy(); this.overBox.destroy(); }
}

const pool: TribeStage[] = [];
const live = new Set<Play>();
/** Plays on screen now, one per giver per moment: a test and bench hook. */
export const tribeBuffsLive = (): number => [...live].reduce((n, p) => n + p.runs.length, 0);

const STEP = 1000 / 120;
const moves = new Map<string, { frames: Keyframe[]; ms: number }>();
/** How a card swells, sampled once per look: `scale` and `translate` alone, so the compositor runs it. `sliding`: the row is moving
 *  the card, and owns its `translate`. */
function moveOf(look: TribeLook, self: boolean, scale: number, sliding: boolean): { frames: Keyframe[]; ms: number } {
  const key = `${look}|${sliding ? 's' : ''}${self ? 'giver' : scale.toFixed(3)}`, had = moves.get(key);
  if (had) return had;
  const art = TRIBE_ART[look], from = self ? 0 : art.pose.from, ms = self ? art.src.to : art.pose.to - from, n = Math.max(1, Math.round(ms / STEP));
  const frames = Array.from({ length: n + 1 }, (_, i): Keyframe => {
    const b = from + (ms * i) / n, p = i === n ? { s: 1, y: 0 } : self ? { s: art.src.at(b), y: 0 } : art.pose.at(b);
    return sliding ? { scale: p.s.toFixed(4) } : { scale: p.s.toFixed(4), translate: `0px ${toStage(p.y * scale).toFixed(2)}px` };
  });
  const made = { frames, ms };
  moves.set(key, made);
  return made;
}

function open(scale: number, speed: number, shop: boolean): Play {
  const stage = pool.pop() ?? new TribeStage();
  stage.mount(scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const pen = new Pen();
  let done = false, wall: ReturnType<typeof setTimeout> | null = null;
  const play: Play = {
    shop, stage, t: 0, scale, speed, runs: [], pictures: new Map(),
    arm: () => { if (wall) clearTimeout(wall); wall = setTimeout(() => play.end(), 6000 / Math.min(1, speed)); }, // a hidden tab stops the frame clock
    end: () => {
      if (done) return;
      done = true;
      if (wall) clearTimeout(wall);
      stop();
      live.delete(play);
      for (const r of play.runs) free(play, r);
      play.runs = [];
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  play.arm();
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    play.runs = play.runs.filter((r) => { if (play.t - r.from < r.end) return true; free(play, r); return false; });
    if (play.runs.length === 0) { play.end(); return; }
    const { under } = stage;
    under.buf.reset();
    pen.buf = under.buf;
    let painting = true;
    for (const r of play.runs) {
      const t = play.t - r.from, art = TRIBE_ART[r.look];
      follow(play, r);
      beats(play, r, t);
      pen.set = art.set;
      if (r.gone) { halo(pen, r.row.S, 1.6, 0.4, 0.6 * Math.exp(-t * 0.008)); pulse(pen, t, r.row.S, 1.5, 300, 0.6); }
      art.draw(pen, t, r.row);
      for (const m of [r.giver, ...r.allies.values()]) {
        const { mesh, card, node } = m;
        if (!mesh || !card) continue;
        if (!m.painted) { // one card is copied per frame, the soonest reached first; its light starts well after
          if (!painting || !cardReady(card.el)) continue;
          const shape = frameShape(card.el);
          if (shape === 'loading' && t < node.hit + 80) continue; // a frame not seen lately: decoding, a frame or two
          painting = false; m.painted = true;
          let pic = play.pictures.get(card.el);
          if (pic === undefined) { pic = paintCard(card.el, true, levelBox(card.el, card.tilt), shape === 'loading' ? null : shape); play.pictures.set(card.el, pic); }
          mesh.setCard(pic, pixiFx.renderer);
        }
        const l = noLight(), self = m === r.giver;
        if (self) art.giver?.(l, t); else art.ally(l, t - node.hit);
        const b = t - node.hit, p = self ? { s: art.src.at(t), y: 0 } : b < art.pose.from || b > art.pose.to ? { s: 1, y: 0 } : art.pose.at(b);
        mesh.mesh.rotation = card.tilt;
        mesh.draw(node.x, node.y + p.y, node.k * p.s, self ? art.set : node.set, l, node.i);
      }
    }
    under.commit();
  });
  live.add(play);
  return play;
}
const free = (play: Play, r: Run): void => { for (const m of [r.giver, ...r.allies.values()]) if (m.mesh) { play.stage.give(m.mesh); m.mesh = null; } };

/** A row closing up over a fallen or a sold minion, or opening for a new one, carries its light along. */
function follow(play: Play, r: Run): void {
  for (const m of [r.giver, ...r.allies.values()]) {
    if (!m.slide) continue;
    const x = m.x0 + m.slide() / play.scale;
    if (Math.abs(x - m.node.x) < 0.5) continue;
    m.node.x = x; r.row.key += 1;
    if (m !== r.giver) m.node.gap = Math.abs(x - r.row.S.x);
  }
}
/** What happens once, on its moment: the sound and the giver's swell as it starts, and each ally's as it is reached. */
function beats(play: Play, r: Run, t: number): void {
  if (!r.begun) {
    r.begun = true;
    r.sound = sfx.tribeBuff(r.look, play.speed, r.first);
    const el = r.giver.el;
    if (el && TRIBE_ART[r.look].src.to > 0) { const m = moveOf(r.look, true, play.scale, isSliding(el)); moveCard(el, m.frames, m.ms, play.speed); }
  }
  for (const m of r.allies.values()) {
    if (m.moved || t < m.node.hit + TRIBE_ART[r.look].pose.from) continue;
    m.moved = true;
    if (!m.el) continue;
    const v = moveOf(r.look, false, play.scale, isSliding(m.el));
    moveCard(m.el, v.frames, v.ms, play.speed);
  }
}

const TRIBE_ATTR = (el: Element | null): Tribe => ((el?.matches('[data-tribe]') ? el : el?.querySelector('[data-tribe]'))?.getAttribute('data-tribe') ?? 'neutral') as Tribe;
interface Spot { p: Placed | null; x: number; y: number; w: number; home: boolean }
/** Where a card is in its slot, whatever it is doing right now. */
function spotOf(e: TribeEnd): Spot {
  const p = e.el ? place(e.el) : null;
  if (!e.el || !p || !(p.w > 0)) return { p: null, x: e.x, y: e.y, w: 0, home: false };
  const r = e.el.getBoundingClientRect(), dx = r.left + r.width / 2 - e.x, dy = r.top + r.height / 2 - e.y;
  return { p, x: p.x - dx, y: p.y - dy, w: p.w, home: Math.hypot(dx - (e.slid ?? 0), dy) < 0.12 * p.w };
}
/** The answer alone, from where the two stand: ms at 1x until the ally is reached. Null: they do not share a row (the ribbon plays). */
function reach(look: TribeLook, a: Spot, b: Spot): { hit: number; scale: number } | null {
  const w = b.w || a.w, scale = w > 0 ? w / TRIBE_CARD_W : 1;
  if (w > 0 && Math.abs(a.y - b.y) > 0.6 * RY * 2 * scale) return null;
  return { hit: tribeHitAt(look, (b.x - a.x) / scale), scale };
}
/** When `o.to` will be reached (ms at 1x), without playing anything. */
export function tribeReach(o: TribeAsk): number | null { return reach(o.look, spotOf(o.from), spotOf(o.to))?.hit ?? null; }

/** The runs asked for lately, newest last: the gains of one moment join the one their giver already has. */
interface Asked { key: string; at: number; given: Set<string>; join: ((o: TribeAsk, to: Spot, hit: number) => void) | null }
const asked: Asked[] = [];
/**
 * One gain from a giver to an ally. Returns when the ally is reached (ms at 1x from now): the number goes up then. Null when the two
 * are not in one row, and the caller keeps its own effect.
 */
export function askTribe(o: TribeAsk): number | null {
  if (typeof document === 'undefined') return null;
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1;
  const a = spotOf(o.from), b = spotOf(o.to), got = reach(o.look, a, b);
  if (!got) return null;
  const now = performance.now(), to = o.to.uid ?? `${Math.round(b.x)}`, key = `${o.look}|${o.from.uid ?? `${Math.round(a.x)},${Math.round(a.y)}`}|${speed}|${o.shop ? 's' : 'f'}`;
  while (asked.length && now - asked[0]!.at > 1000) asked.shift();
  let run = [...asked].reverse().find((r) => r.key === key && now - r.at < JOIN_MS && !r.given.has(to));
  if (!run) {
    run = { key, at: now, given: new Set(), join: speed > MAX_SPEED || pixiFx.renderer === null ? null : start(o, a, b, got.scale, speed, now) };
    asked.push(run);
  }
  run.given.add(to);
  run.join?.(o, b, got.hit);
  return Math.max(0, got.hit - (now - run.at) * speed);
}

/** Open a run for this giver, and answer how an ally joins it. Null: there is nothing to draw it on, or it would lie over `MOST`. */
function start(o: TribeAsk, a: Spot, b: Spot, scale: number, speed: number, now: number): Asked['join'] {
  if (!(b.w > 0)) return null;
  const play = [...live].find((p) => p.speed === speed && p.shop === (o.shop === true) && Math.abs(p.scale - scale) / p.scale < 0.04) ?? open(scale, speed, o.shop === true);
  if (play.runs.length >= MOST) return null;
  const k = play.scale, art = TRIBE_ART[o.look];
  const member = (e: TribeEnd, s: Spot, i: number, hit: number, d: number, set: number): Member => ({
    node: { x: s.x / k, y: s.y / k, k: s.w > 0 ? s.w / TRIBE_CARD_W / k : 1, i, hit, d, gap: Math.abs(s.x - a.x) / k, set },
    el: e.el, card: s.home ? s.p : null, mesh: null, painted: false, moved: false, slide: o.shop ? (e.el ? () => toScreen(slideLeft(e.el!)) : null) : followSlot(e.el), x0: s.x / k,
  });
  const giver = member(o.from, a, 9, 0, 1, art.set);
  if (giver.card && art.giver) giver.mesh = play.stage.take();
  const run: Run = {
    look: o.look, key: '', from: play.t, asked: now, end: 0, first: Infinity, giver, allies: new Map(), gone: o.from.el === null, begun: false, sound: null,
    row: { S: giver.node, T: [], ln: o.enemy ? 1 : -1, lite: play.runs.length >= FULL, key: 0 },
  };
  play.runs.push(run);
  play.arm();
  return (t, spot, hit) => {
    const uid = t.to.uid ?? `${Math.round(spot.x)}`;
    if (run.allies.has(uid) || !play.runs.includes(run)) return;
    const m = member(t.to, spot, 0, hit, spot.x >= a.x ? 1 : -1, o.look === 'paragon' ? setOf(TRIBE_ATTR(t.to.el)) : art.set);
    if (m.card) m.mesh = play.stage.take();
    // the soonest reached are painted first, and every ally keeps its number from left to right
    run.allies = new Map([...run.allies, [uid, m] as const].sort((p, q) => p[1].node.hit - q[1].node.hit));
    run.row.T = [...run.allies.values()].map((v) => v.node).sort((p, q) => p.x - q.x);
    run.row.T.forEach((n, i) => { n.i = i; });
    run.row.key += 1;
    run.first = Math.min(run.first, hit);
    run.end = Math.max(run.end, tribeEndAt(o.look, hit));
  };
}

// ───────────────────────────────────────────── the Shop ─────────────────────────────────────────────
const boardUnit = (uid: string | null | undefined): Element | null => (uid ? document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`) : null);
/** A board card at its NEW slot, when the row is still sliding it there (a sale just closed the gap, a played minion opened one). */
function boardEnd(uid: string | null | undefined, el: Element | null, at: { x: number; y: number }): TribeEnd {
  const slid = el ? toScreen(slideLeft(el)) : 0;
  // `at` was read off the card where the slide has it, unless the card carries a transform (then it is already its slot).
  const drawn = slid !== 0 && getComputedStyle(el!).transform === 'none';
  return { uid: uid ?? null, el, x: at.x - (drawn ? slid : 0), y: at.y, slid };
}
/** A Shop gain (any Shop phase): the ends are looked up on your board. Null when the ally is not on it. */
export function askTribeShop(look: TribeLook, source: { x: number; y: number }, target: { x: number; y: number }, uids: { source?: string | null; target?: string | null }): number | null {
  const to = typeof document === 'undefined' ? null : boardUnit(uids.target);
  if (!to) return null;
  return askTribe({ look, from: boardEnd(uids.source, boardUnit(uids.source), source), to: boardEnd(uids.target, to, target), shop: true });
}
/** Start and End of Turn hand each number over themselves: play the giver's effect for this ally and withhold the gain until it is
 *  reached. False when the giver has no tribe effect, or the two are not on your board (the caller plays its own). */
export function tribeHold(from: { cardId: string; uid: string }, source: { x: number; y: number } | null, target: { x: number; y: number }, uid: string, attack: number, health: number): boolean {
  const look = lookOf(from.cardId), a = Math.max(0, attack), h = Math.max(0, health);
  if (!look || !source || from.uid === uid || a + h <= 0) return false;
  const at = askTribeShop(look, source, target, { source: from.uid, target: uid });
  if (at === null) return false;
  bringToHorn(uid, { attack: a, health: h }, at);
  hornNumber(uid, [at], a + h);
  return true;
}
// Rapid Shop input (R-PERF-APM-01): a play of an earlier action that has not started does not.
onShopAction((rapid) => {
  if (!rapid) return;
  for (const p of live) if (p.shop) p.runs = p.runs.filter((r) => { if (r.begun) return true; free(p, r); return false; });
});

/** End every play now, with its sound: a seek, a reset, the hard stop. */
export function clearTribeBuffs(): void {
  for (const p of [...live]) { for (const r of p.runs) r.sound?.stop(); p.end(); }
  asked.length = 0;
}

let warmed = false;
/** WARM-UP, once at boot: both shaders compiled and one surface built before the first buff, and the sounds decoded. */
export function warmTribeBuffs(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): TribeStage => { if (pool.length === 0) pool.push(new TribeStage()); return pool[0]!; };
  setTimeout(stage, 0);
  sfx.warmTribeBuffs();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { if (slot === 'under') stage().under.link(renderer); else stage().spare.link(renderer); }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearTribeBuffs); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __tribeBuffsLive: tribeBuffsLive, __askTribe: askTribe });
}
