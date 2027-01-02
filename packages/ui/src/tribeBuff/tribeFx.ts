/**
 * THE TRIBE BUFF EFFECTS, playing them (R-TRIBE-BUFF-01, owner 2026-12-20 and 2026-12-21). A Dwarf, Demon, Spirit, Mech, Neutral, Dragon,
 * Beast or all-types minion that buffs its allies plays its tribe's own effect instead of the shared recoloured ribbon: in a fight, in the
 * Shop and at Start and End of Turn, on both sides. Most of it lies on the table under the cards; what crosses over them goes on a
 * second surface that leaves out every Attack and Health of the row. What each looks like is `tribeDraw.ts`; who plays which and when each ally is reached, `tribeTiming.ts`.
 *
 * Every caller asks once per ally (`askTribe`) and is told when that ally is reached: that is when its number goes up, and the answer
 * is the same whether or not anything can be drawn. The gains one giver hands out in one moment become ONE play for the whole row.
 * Plays go over each other; nothing waits for anything, and the fight's clock is never held for one. WHEN an ally is reached is told
 * from the slots; WHERE everything is drawn follows the cards, whatever moves them (`cardFollow.ts`, R-FX-CARD-FOLLOW-01).
 */
import type { Tribe } from '@game/core';
import type { CoreGift } from '@game/sim';
import { Container } from 'pixi.js';
import { atHome, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { bringToHorn, hornNumber } from '../captainHorn/hornNumber';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { onShopAction } from '../fx/actionPressure';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { isSliding, slideLeft } from '../rowSlide';
import { sfx, type SfxHandle } from '../sfx';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { toScreen, toStage } from '../stage';
import { place } from '../thaneClang/clangFx';
import { artPicture, frameShape } from './frameShape';
import type { TribeArt } from './tribeArt';
import { TRIBE_ART } from './tribeDraw';
import { buffLookOf } from './buffLook';
import { clearCoreGlass, playCoreGlass } from './coreGlass';
import { clearCoreShells, playCoreShell } from './coreShell';
import { halo, type Node, pulse, type Row, RY } from './tribeKit';
import { CardLightMesh, MOST_NUMBERS, noLight, OVER_FUEL, Pen, TRIBE_FUEL } from './tribeMesh';
import { JOIN_MS, ROSE_SET, setOf, TRIBE_CARD_W, tribeEndAt, tribeHitAt, type TribeLook } from './tribeTiming';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** One surface carries every play of a row at once. */
export const MAX_PICTURES = 12000, MAX_OVER = 8000;
/** Plays drawn in full at once. Past it a new one leaves out its loose sparks, and past `MOST` it is not drawn: it would lie exactly
 *  over the ones still up. The numbers are never affected. */
export const FULL = 2, MOST = 6;

/** One end of a buff. `x`, `y`: the centre of `el`'s box where it RESTS (screen px), so a card mid-lunge or mid-slide is still met at
 *  its slot. `el` null: a minion that has left the board (a fallen Echo); the effect leaves from its last place. */
export interface TribeEnd { uid: string | null; el: Element | null; x: number; y: number }
export interface TribeAsk { look: TribeLook; from: TribeEnd; to: TribeEnd; enemy?: boolean; speed?: number; shop?: boolean; /** Nobody gives it: nothing is drawn where it starts. */ quiet?: boolean; /** The giver is the Boundless Core: all of it is pink. */ rose?: boolean; /** The giver's own gain, beside its gifts (`lightGiver`): `to` is `from`. */ own?: boolean }

/** `follow`: where its card is right now (null: it has left the board, and its light stays where it stood). */
interface Member { node: Node; el: Element | null; follow: CardFollow | null; mesh: CardLightMesh | null; painted: boolean; pictured: boolean; moved: boolean; shelled?: boolean }
/** An Attack or a Health on a card: where it is from the card's middle, at the card's own size. Light that crosses over cards leaves it out. */
export interface Num { follow: CardFollow; x: number; y: number; r: number }
interface Run { look: TribeLook; tint: number | null; key: string; from: number; asked: number; end: number; first: number; row: Row; giver: Member; allies: Map<string, Member>; /** The giver raised itself too, and is lit like the rest at its `hit`. */ shares: boolean; gone: boolean; begun: boolean; sound: SfxHandle | null }
interface Play { shop: boolean; stage: TribeStage; t: number; scale: number; speed: number; runs: Run[]; rows: Set<Element>; numbers: Num[]; pictures: Map<Element, HTMLCanvasElement | null>; arm: () => void; end: () => void }

/** One row's drawing surface: the light under the cards, the light on them, and what crosses over them. Pooled. */
class TribeStage {
  readonly under = new FireLayer(TRIBE_FUEL, MAX_PICTURES);
  readonly over = new FireLayer(OVER_FUEL, MAX_OVER);
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  private readonly free: CardLightMesh[] = [];
  private offs: (() => void)[] = [];
  constructor() { this.underBox.addChild(this.under.mesh); this.overBox.addChild(this.over.mesh); this.give(this.make()); }
  private make(): CardLightMesh { const m = new CardLightMesh(); this.overBox.addChildAt(m.mesh, 0); return m; } // what crosses over the cards stays on top
  take(): CardLightMesh { return this.free.pop() ?? this.make(); }
  give(m: CardLightMesh): void { m.clear(); this.free.push(m); }
  get spare(): CardLightMesh { return this.free[0]!; }
  mount(scale: number): void {
    this.underBox.scale.set(scale); this.overBox.scale.set(scale);
    this.offs = [pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.underBox, 'under')];
  }
  unmount(): void { for (const off of this.offs) off(); this.offs = []; this.under.clear(); this.over.clear(); }
  destroy(): void { for (const m of this.free) m.destroy(); this.under.destroy(); this.over.destroy(); this.underBox.destroy(); this.overBox.destroy(); }
}

const pool: TribeStage[] = [];
const live = new Set<Play>();
/** Plays on screen now, one per giver per moment: a test and bench hook. */
export const tribeBuffsLive = (): number => [...live].reduce((n, p) => n + p.runs.length, 0);

const STEP = 1000 / 120;
type Pose = ReturnType<TribeArt['pose']['at']>;
const HOME: Pose = { s: 1, y: 0 };
const moves = new Map<string, { frames: Keyframe[]; ms: number }>();
/** How a card swells, sampled once per look: `scale` and `translate` alone, so the compositor runs it. `sliding`: the row is moving
 *  the card, and owns its `translate`. `d`: which side of the giver it stands on, so which way it leans. */
function moveOf(look: TribeLook, self: boolean, scale: number, sliding: boolean, d = 1): { frames: Keyframe[]; ms: number } {
  const key = `${look}|${sliding ? 's' : ''}${self ? 'giver' : scale.toFixed(3)}|${d}`, had = moves.get(key);
  if (had) return had;
  const art = TRIBE_ART[look], from = self ? 0 : art.pose.from, ms = self ? art.src.to : art.pose.to - from, n = Math.max(1, Math.round(ms / STEP));
  const frames = Array.from({ length: n + 1 }, (_, i): Keyframe => {
    const b = from + (ms * i) / n, p: Pose = i === n ? { s: 1, y: 0, lean: self ? undefined : art.pose.at(b).lean } : self ? { s: art.src.at(b), y: 0 } : art.pose.at(b);
    const lean = p.lean === undefined ? {} : { rotate: `${(p.lean * d).toFixed(4)}rad` };
    return sliding ? { scale: p.s.toFixed(4), ...lean } : { scale: p.s.toFixed(4), translate: `0px ${toStage(p.y * scale).toFixed(2)}px`, ...lean };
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
    shop, stage, t: 0, scale, speed, runs: [], rows: new Set(), numbers: [], pictures: new Map(),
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
    const { under, over } = stage;
    under.buf.reset(); over.buf.reset();
    let painting = true;
    for (const r of play.runs) {
      const t = play.t - r.from, art = TRIBE_ART[r.look];
      follow(play, r);
      beats(play, r, t);
      pen.set = art.set;
      pen.tint = r.tint;
      pen.buf = under.buf;
      pen.on(r.row.S);
      if (r.gone) { halo(pen, r.row.S, 1.6, 0.4, 0.6 * Math.exp(-t * 0.008)); pulse(pen, t, r.row.S, 1.5, 300, 0.6); }
      art.draw(pen, t, r.row);
      if (r.shares) art.land?.(pen, t - r.row.S.hit, r.row.S, r.row.lite);
      if (art.over) { pen.buf = over.buf; art.over(pen, t, r.row); }
      for (const m of [r.giver, ...r.allies.values()]) {
        const { mesh, follow: at, node } = m;
        if (!mesh || !at) continue;
        if (!m.painted) { // one card is copied per frame, the soonest reached first; its light starts well after
          const { card } = at;
          if (!painting || !cardReady(card)) continue;
          const shape = frameShape(card);
          if (shape === 'loading' && t < node.hit + 80) continue; // a frame not seen lately: decoding, a frame or two
          painting = false; m.painted = true;
          let pic = play.pictures.get(card);
          if (pic === undefined) { pic = paintCard(card, true, levelBox(card, at.now.tilt), shape === 'loading' ? null : shape); play.pictures.set(card, pic); }
          mesh.setCard(pic, pixiFx.renderer);
        } else if (painting && !m.pictured && (m !== r.giver || r.shares)) { // the card's own picture, to bend: if it is not decoded in time, only light passes
          const art = frameShape(at.card), own = artPicture(at.card);
          if (own !== 'loading' && art !== 'loading') { painting = false; m.pictured = true; mesh.setPicture(paintCard(at.card, false, levelBox(at.card, at.now.tilt), art, own), pixiFx.renderer); }
          else if (t > node.hit) m.pictured = true;
        }
        const l = noLight(), self = m === r.giver && !(r.shares && t >= node.hit); // a giver that shares is one of them from its hit on
        if (self) art.giver?.(l, t); else art.ally(l, t - node.hit);
        const b = t - node.hit, p: Pose = self ? { s: art.src.at(t), y: 0 } : b < art.pose.from || b > art.pose.to ? HOME : art.pose.at(b);
        const { off } = node;
        mesh.mesh.rotation = at.now.tilt + (p.lean ?? 0) * node.d;
        mesh.draw(node.x + off!.dx, node.y + off!.dy + p.y, node.k * off!.s * p.s, self ? r.tint ?? art.set : node.set, l, node.i);
      }
    }
    under.commit();
    if (over.buf.n > 0) keepNumbers(play);
    over.commit();
  });
  live.add(play);
  return play;
}
/** Where every Attack and Health of the row is right now: nothing that crosses over the cards is drawn there. */
function keepNumbers(play: Play): void { keepNumbersOff(play.stage.over.holes, play.numbers, play.scale); }
/** The same for any surface that crosses over cards (`OVER_FUEL`): `scale` is the surface's own. */
export function keepNumbersOff(holes: Float32Array | null, numbers: readonly Num[], scale: number): void {
  if (!holes) return;
  let n = 0;
  for (const { follow: f, x, y, r } of numbers) {
    if (n >= MOST_NUMBERS || f.gone) continue;
    const { now } = f.update(), k = now.s / scale, C = Math.cos(now.tilt) * k, S = Math.sin(now.tilt) * k;
    holes.set([now.x / scale + C * x - S * y, now.y / scale + S * x + C * y, r * k, 0], n * 4);
    n += 1;
  }
  if (n < MOST_NUMBERS) holes[n * 4 + 2] = 0;
}
/** The numbers of the row this card stands in, measured once. */
export function readNumbers(play: { rows: Set<Element>; numbers: Num[] }, el: Element | null): void {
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
const free = (play: Play, r: Run): void => { for (const m of [r.giver, ...r.allies.values()]) if (m.mesh) { play.stage.give(m.mesh); m.mesh = null; } };

/** Every card of the buff carries its light along: a row closing up, a lunge, a knock, the pointer. */
function follow(play: Play, r: Run): void {
  for (const m of [r.giver, ...r.allies.values()]) {
    if (m.follow) offFrom(m.node.off!, m.follow.update().now, m.node, play.scale);
  }
}
/** What happens once, on its moment: the sound and the giver's swell as it starts, and each ally's as it is reached. */
function beats(play: Play, r: Run, t: number): void {
  if (!r.begun) {
    r.begun = true;
    r.sound = sfx.tribeBuff(r.look, play.speed, Number.isFinite(r.first) ? r.first : r.giver.node.hit);
    const el = r.giver.el, art = TRIBE_ART[r.look];
    if (el && art.glass) playCoreGlass(el, art.glass, [...r.allies.values()].map((m) => ({ el: m.el, d: m.node.d })), play.speed);
    if (el && TRIBE_ART[r.look].src.to > 0) { const m = moveOf(r.look, true, play.scale, isSliding(el)); r.giver.follow?.own(moveCard(el, m.frames, m.ms, play.speed)); }
  }
  for (const m of r.shares ? [r.giver, ...r.allies.values()] : r.allies.values()) {
    if (TRIBE_ART[r.look].shell && !m.shelled) { m.shelled = true; if (m.el) playCoreShell(m.el, m.node.hit - t, play.speed); }
    if (m.moved || t < m.node.hit + TRIBE_ART[r.look].pose.from) continue;
    m.moved = true;
    if (!m.el) continue;
    const v = moveOf(r.look, false, play.scale, isSliding(m.el), m.node.d);
    m.follow?.own(moveCard(m.el, v.frames, v.ms, play.speed));
  }
}

const TRIBE_ATTR = (el: Element | null): Tribe => ((el?.matches('[data-tribe]') ? el : el?.querySelector('[data-tribe]'))?.getAttribute('data-tribe') ?? 'neutral') as Tribe;
interface Spot { x: number; y: number; w: number }
/** Where a card is in its slot, whatever it is doing right now. */
function spotOf(e: TribeEnd): Spot {
  const p = e.el ? place(e.el) : null;
  if (!e.el || !p || !(p.w > 0)) return { x: e.x, y: e.y, w: 0 };
  const r = e.el.getBoundingClientRect();
  return { x: p.x - (r.left + r.width / 2 - e.x), y: p.y - (r.top + r.height / 2 - e.y), w: p.w };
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
interface Asked { key: string; look: TribeLook; from: string | null; shop: boolean; at: number; given: Set<string>; join: ((o: TribeAsk, to: Spot, hit: number) => void) | null }
const asked: Asked[] = [];
/**
 * One gain from a giver to an ally. Returns when the ally is reached (ms at 1x from now): the number goes up then. Null when the two
 * are not in one row, and the caller keeps its own effect.
 */
export function askTribe(o: TribeAsk): number | null {
  if (typeof document === 'undefined') return null;
  if (o.own && (!TRIBE_ART[o.look].land || !o.to.el)) return null;
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1;
  const a = spotOf(o.from), b = spotOf(o.to), got = reach(o.look, a, b);
  if (!got) return null;
  const now = performance.now(), to = o.to.uid ?? `${Math.round(b.x)}`, key = `${o.look}|${o.from.uid ?? `${Math.round(a.x)},${Math.round(a.y)}`}|${speed}|${o.shop ? 's' : 'f'}`;
  while (asked.length && now - asked[0]!.at > 1000) asked.shift();
  let run = [...asked].reverse().find((r) => r.key === key && now - r.at < JOIN_MS && !r.given.has(to));
  if (!run) {
    run = { key, look: o.look, from: o.from.uid, shop: o.shop === true, at: now, given: new Set(), join: speed > MAX_SPEED || pixiFx.renderer === null ? null : start(o, a, b, got.scale, speed, now) };
    asked.push(run);
  }
  run.given.add(to);
  run.join?.(o, b, got.hit);
  return Math.max(0, got.hit - (now - run.at) * speed);
}

/** A giver that raised itself in the moment it is giving to its allies (R-FX-SALE-GIVER-01): it is lit like them. Answers when, or null
 *  when it is playing no tribe effect right now, or one that already shows on its giver. */
export function lightGiver(ask: Omit<TribeAsk, 'look'>): number | null {
  const { uid } = ask.from, now = performance.now();
  const run = uid === null ? undefined : [...asked].reverse().find((r) => r.from === uid && r.shop === (ask.shop === true) && now - r.at < JOIN_MS && !r.given.has(uid));
  return run ? askTribe({ ...ask, to: ask.from, look: run.look, own: true }) : null;
}

/** Open a run for this giver, and answer how an ally joins it. Null: there is nothing to draw it on, or it would lie over `MOST`. */
function start(o: TribeAsk, a: Spot, b: Spot, scale: number, speed: number, now: number): Asked['join'] {
  if (!(b.w > 0)) return null;
  const play = [...live].find((p) => p.speed === speed && p.shop === (o.shop === true) && Math.abs(p.scale - scale) / p.scale < 0.04) ?? open(scale, speed, o.shop === true);
  if (play.runs.length >= MOST) return null;
  const k = play.scale, art = TRIBE_ART[o.look], tint = o.rose ? ROSE_SET : null;
  const member = (e: TribeEnd, s: Spot, i: number, hit: number, d: number, set: number): Member => {
    const f = CardFollow.of(e.el), w = f?.w ?? s.w;
    return {
      node: { x: (f?.x0 ?? s.x) / k, y: (f?.y0 ?? s.y) / k, k: w > 0 ? w / TRIBE_CARD_W / k : 1, i, hit, d, gap: Math.abs(s.x - a.x) / k, set, off: atHome() },
      el: e.el, follow: f, mesh: null, painted: false, pictured: !art.bends || play.runs.length >= FULL || LITE_ART, moved: false,
    };
  };
  const giver = member(o.from, a, 9, 0, 1, art.set);
  if (giver.follow && art.giver) giver.mesh = play.stage.take();
  const run: Run = {
    look: o.look, tint, key: '', from: play.t, asked: now, end: 0, first: Infinity, giver, allies: new Map(), shares: false, gone: o.from.el === null && o.quiet !== true && !art.shell, begun: false, sound: null,
    row: { S: giver.node, T: [], ln: o.enemy ? 1 : -1, lite: play.runs.length >= FULL, key: 0 },
  };
  play.runs.push(run);
  play.arm();
  const cross = (el: Element | null): void => { if (art.over) readNumbers(play, el); };
  cross(o.from.el);
  return (t, spot, hit) => {
    if (t.own) {
      if (run.shares || !play.runs.includes(run)) return;
      run.shares = true;
      giver.node.hit = hit;
      if (giver.follow) giver.mesh ??= play.stage.take();
      run.end = Math.max(run.end, tribeEndAt(o.look, hit));
      return;
    }
    const uid = t.to.uid ?? `${Math.round(spot.x)}`;
    if (run.allies.has(uid) || !play.runs.includes(run)) return;
    const m = member(t.to, spot, 0, hit, spot.x >= a.x ? 1 : -1, tint !== null ? tint : o.look === 'paragon' ? setOf(TRIBE_ATTR(t.to.el)) : art.side?.(spot.x >= a.x ? 1 : -1) ?? art.set);
    if (m.follow) m.mesh = play.stage.take();
    cross(t.to.el);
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
  return { uid: uid ?? null, el, x: at.x - (drawn ? slid : 0), y: at.y };
}
/** The Boundless Core, as its card says it (`data-awake`, Card.tsx). */
const ROSE_CORE = '[data-awake~="boundless"]';
/** A Shop gain (any Shop phase): the ends are looked up on your board. Null when the ally is not on it. */
export function askTribeShop(look: TribeLook, source: { x: number; y: number }, target: { x: number; y: number }, uids: { source?: string | null; target?: string | null }): number | null {
  const to = typeof document === 'undefined' ? null : boardUnit(uids.target);
  if (!to) return null;
  const giver = boardUnit(uids.source), rose = giver !== null && (giver.matches(ROSE_CORE) || giver.querySelector(ROSE_CORE) !== null);
  return askTribe({ look, from: boardEnd(uids.source, giver, source), to: boardEnd(uids.target, to, target), shop: true, rose });
}
/** Start and End of Turn hand each number over themselves: play the giver's effect for this ally and withhold the gain until it is
 *  reached. False when the giver has no tribe effect, or the two are not on your board (the caller plays its own). */
export function tribeHold(from: { cardId: string; uid: string; core?: CoreGift }, source: { x: number; y: number } | null, target: { x: number; y: number }, uid: string, attack: number, health: number): boolean {
  const look = buffLookOf(from.cardId, true, from.core), a = Math.max(0, attack), h = Math.max(0, health);
  if (!look || !source || from.uid === uid || a + h <= 0) return false;
  const at = askTribeShop(look, source, target, { source: from.uid, target: uid });
  if (at === null) return false;
  bringToHorn(uid, { attack: a, health: h }, at);
  hornNumber(uid, [at], a + h);
  return true;
}
/** `lightGiver` for your board, `at` its resting centre. */
export function lightGiverShop(uid: string, at: { x: number; y: number }): number | null {
  const end = boardEnd(uid, boardUnit(uid), at);
  return lightGiver({ from: end, to: end, shop: true });
}
/** `tribeHold` for the giver's own gain, on a beat where it gives to an ally too. It may be told before the ally is. */
export function tribeHoldOwn(from: { cardId: string; uid: string }, at: { x: number; y: number } | null, attack: number, health: number): boolean {
  const look = buffLookOf(from.cardId, true), a = Math.max(0, attack), h = Math.max(0, health);
  if (!look || !at || a + h <= 0) return false;
  const end = boardEnd(from.uid, boardUnit(from.uid), at), ms = askTribe({ look, from: end, to: end, shop: true, own: true });
  if (ms === null) return false;
  bringToHorn(from.uid, { attack: a, health: h }, ms);
  hornNumber(from.uid, [ms], a + h);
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
  clearCoreGlass();
  clearCoreShells();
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
    setTimeout(() => { if (slot === 'under') stage().under.link(renderer); else { stage().spare.link(renderer); stage().over.link(renderer); } }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearTribeBuffs); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __tribeBuffsLive: tribeBuffsLive, __askTribe: askTribe });
}
