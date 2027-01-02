/**
 * THE BOARD'S OWN EFFECTS, playing them (R-FX-BOARD-LOOKS-01). A look (`looks.ts`) is drawn on up to two layers, on the table under the
 * cards and buttons, and in front of them; the thing it plays on moves with `scale` and `translate` alone, and what lies behind a clear
 * ring or bubble is bent by the glass lens (`glassLens.ts`), where the browser can do that. A card's effect goes wherever its card goes.
 */
import { burnCopy, onTable } from '../cardForm/formFx';
import { cardCentre, frameBox } from '../shardStream/cardCut';
import { CardFollow } from '../cardFollow';
import { unitSelector } from '../fx/combatAnchors';
import { combatHeld } from '../combatHold';
import { moveCard } from '../felFire/fireStage';
import { lensFilter, openLens } from '../glassLens';
import { LITE_ART } from '../phoneArt';
import { PHONE_GPU } from '../phoneDiag';
import { pixiFx } from '../pixiFx';
import { stageHost, xToStage, yToStage } from '../stage';
import { K, Pen } from '../tribeBuff/tribeMesh';
import { type Faces, facesIn } from './faces';
import { emberCard, flatOf, type LightOn, lightCard, lightPicture, lightPictures } from './lights';
import { type Look, type LookId, LOOKS, type Step } from './looks';
import { LookStage } from './lookStage';
import { SPENT } from './spellLooks';
import { type Ctx, type Light, type Move, MOVES, type Place, type Pose, type Spot } from './moves';
import { LIVE_DRAG } from '../liveDrag';
import { type Colour, colourAt, cssAt, MIST } from './moveMesh';

/** Above this playback speed (a Skip) nothing is drawn. */
export const MAX_SPEED = 8;
/** How many drawing stages are kept for the next play. One rune that buffs a full board plays at least one look per minion at once, and a stage past this
 *  is thrown away and built again for the next one, in the middle of play (R-PERF-FX-STAGE-REUSE-01). Only stages a play has used are kept;
 *  none is built ahead. About 0.25 MB each, so a phone keeps 3. */
export const POOL_MAX = LITE_ART ? 3 : 16;
/** One thing shows at most this many plays of a look at once; the oldest leaves. */
const PER_THING = 2;
/** One keyframe of a thing's own move every this many ms. */
const KEY_MS = 16;
/** Nothing stands still longer than this, whatever its caller does. */
const HOLD_MS = 8000;
const SKETCH_CARD = 190;
const CARD_SIZE: [number, number] = [90, 108];
/** Half the size of a giver that is only a place: a release point, a badge, a slot. */
const PLACE_SIZE: [number, number] = [24, 24];
/** An effect on a card that leaves the board fades where the card was, over this long. */
const GONE_MS = 220;
/** An effect that lasts comes up over this long. */
const RISE_MS = 300;
/** …and remembers where its card has been, one place every `STEP` ms. */
const STEP = 16, PLACES = 96;

/** One end of a play. A card (`card`), or a place on the screen (px), or a button found under that place. */
export interface LookEnd { x: number; y: number; card?: Element | null; /** A copy of a card that nothing else moves: no following. */ /** The Ward a sold card had on, where it was let go. */ ward?: { x: number; y: number; w: number; tilt: number; resilient: boolean } | null; still?: { k: number; el: HTMLElement; /** Half its size in the sketch, when it is not a card on the board. */ half?: [number, number]; /** The pictures of it that light up (without: its frame's outline). */ light?: string; /** `tuck` draws it in this much further: it starts bigger than a held card. */ less?: number; /** It shrinks toward this place, and what is drawn on it goes with it. */ pivot?: { x: number; y: number } }; /** How big the thing at a place is next to the sketch's card. */ k?: number }
export interface LookCall {
  to: readonly LookEnd[];
  /** Who sends it, for a look that travels. */
  from?: LookEnd;
  speed?: number;
  scale?: number;
  /** How strong its light is (1 = as approved). */
  intensity?: number;
  colour?: Colour;
  /** All of it in front, whatever the look says. */
  front?: boolean;
  /** Each next target starts this many ms after the one before, for every step (without it: the look's own gaps). */
  gap?: number;
  /** It starts this many ms later (on the look's own clock). */
  wait?: number;
  /** It starts this far in (ms, on the look's own clock): asked for late, its hit is still on time. */
  into?: number;
  /** For a look that lasts: while this is true nothing of it is drawn (a full screen lies over the board). */
  hidden?: () => boolean;
  /** For a look that can stand still (`Look.rest`): it stands there until this says so. */
  until?: () => boolean;
  /** Called once, however it ends. */
  onEnd?: () => void;
}

/** One thing a look plays on. */
interface Thing { spot: Spot; /** Where it lies on its card and how big it is, as shares of the card's width. */ on: { x: number; y: number; w: number } | null; follow: CardFollow | null; top: Spot | null; pose: HTMLElement[]; topEl: HTMLElement | null; light: LightOn | null; topLight: LightOn | null; soft: boolean; faces: Faces | null; pivot?: { x: number; y: number }; /** When its card left the board. */ gone?: number }

/** Where a card has been lately, for what stays behind when it moves. A place once written never changes, so what was left there lies still. */
export class Trail {
  private readonly xyk = new Float64Array(PLACES * 3);
  private n = 0;
  /** The time of the newest place kept, and the card this frame. */
  private last = 0; private t = 0;
  private readonly now: Place = { x: 0, y: 0, k: 1 };
  private readonly out: Place = { x: 0, y: 0, k: 1 };
  add(t: number, x: number, y: number, k: number): void {
    const { now, xyk } = this, from = this.t, over = t - from;
    if (this.n === 0) this.last = t - STEP;
    while (this.last + STEP <= t) { // a slow frame is filled in along the way the card went
      this.last += STEP;
      const o = (this.n % PLACES) * 3, f = this.n === 0 || over <= 0 ? 1 : (this.last - from) / over;
      this.n += 1;
      xyk[o] = now.x + (x - now.x) * f; xyk[o + 1] = now.y + (y - now.y) * f; xyk[o + 2] = now.k + (k - now.k) * f;
    }
    this.t = t; now.x = x; now.y = y; now.k = k;
  }
  /** It was put somewhere else (its card was not to be seen meanwhile): nothing trails across. */
  forget(): void { this.n = 0; }
  was(ms: number): Place | null {
    if (this.n === 0) return null;
    const { out, xyk, now } = this, back = (this.last - this.t + ms) / STEP; // places before the newest one
    if (back <= 0) { // since the newest place
      const o = ((this.n - 1) % PLACES) * 3, gap = this.t - this.last, f = gap > 0 ? 1 - ms / gap : 1;
      out.x = xyk[o]! + (now.x - xyk[o]!) * f; out.y = xyk[o + 1]! + (now.y - xyk[o + 1]!) * f; out.k = xyk[o + 2]! + (now.k - xyk[o + 2]!) * f;
      return out;
    }
    const oldest = Math.min(this.n, PLACES) - 1, i = Math.min(Math.floor(back), oldest), f = i === oldest ? 0 : back - i;
    const a = ((this.n - 1 - i) % PLACES) * 3, b = f === 0 ? a : ((this.n - 2 - i) % PLACES) * 3;
    out.x = xyk[a]! + (xyk[b]! - xyk[a]!) * f; out.y = xyk[a + 1]! + (xyk[b + 1]! - xyk[a + 1]!) * f; out.k = xyk[a + 2]! + (xyk[b + 2]! - xyk[a + 2]!) * f;
    return out;
  }
}

/** How big the board is drawn next to the sketch's (1920 x 1080). */
const boardScale = (): number => Math.min(window.innerWidth / 1920, window.innerHeight / 1080);

/** The button a place on the screen is on, if this look belongs to one. */
function under(find: string, x: number, y: number): { el: HTMLElement; r: DOMRect } | null {
  for (const el of document.querySelectorAll<HTMLElement>(find)) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { el, r };
  }
  return null;
}

const onCard = (p: NonNullable<Thing['on']>, x: number, y: number, w: number): { x: number; y: number; k: number } => ({ x: x + p.x * w, y: y + p.y * w, k: p.w * w });

function thingOf(look: Look, end: LookEnd, scale: number, colour: Colour, steps: readonly Step[], addSprite: Parameters<typeof lightCard>[2]): Thing {
  const lit = (on: Step['on']): boolean => steps.some((s) => s.on === on && MOVES[s.move].kind === 'light');
  const glow = steps.find((s) => s.on !== 'top' && s.c && MOVES[s.move].kind === 'light')?.c ?? colour; // the light's own colour, where it has one
  const me = steps[0]?.on === 'S' ? 'S' : 'T';
  const thing: Thing = { spot: { x: end.x, y: end.y, rx: look.size[0], ry: look.size[1], k: (end.k ?? boardScale()) * scale * (look.bare ?? 1) }, on: null, follow: null, top: null, pose: [], topEl: null, light: null, topLight: null, soft: false, faces: null };
  const L = look.el, hit = L && !end.card && !end.still ? under(L.find, end.x, end.y) : null;
  if (L && hit) {
    const { el, r } = hit, k = r.width / L.w;
    thing.spot = { x: r.left + r.width / 2, y: r.top + r.height / 2, rx: L.rx * L.w, ry: (L.ry * r.height) / k, k: k * scale };
    thing.pose = L.pose ? [...el.querySelectorAll<HTMLElement>(L.pose)] : [el];
    if (typeof look.above === 'object' && look.above.face) thing.faces = facesIn(el, look.above.face, addSprite);
    if (lit(me) && L.light !== undefined) thing.light = lightPictures(L.light === '' ? [el as HTMLImageElement] : el.querySelectorAll<HTMLImageElement>(L.light), glow);
    if (L.top) {
      thing.topEl = el.querySelector<HTMLElement>(L.top.find);
      thing.top = { ...thing.spot, x: thing.spot.x + L.top.x * r.width, y: thing.spot.y + L.top.y * r.width };
      const pic = thing.topEl?.querySelector('img');
      if (lit('top') && pic) thing.topLight = lightPicture(pic, colour);
    }
  } else if (end.still) {
    thing.spot = { x: end.x, y: end.y, rx: (end.still.half ?? CARD_SIZE)[0], ry: (end.still.half ?? CARD_SIZE)[1], k: end.still.k * scale };
    thing.pose = [end.still.el];
    thing.pivot = end.still.pivot;
    const card = end.still.el.querySelector('.card');
    if (lit(me) && end.still.light) thing.light = lightPictures(end.still.el.querySelectorAll<HTMLImageElement>(end.still.light), glow);
    else if (lit(me) && card) thing.light = lightCard(card, colour, addSprite);
  } else if (end.card) {
    const f = CardFollow.of(end.card);
    if (f) {
      thing.follow = f;
      thing.spot = { x: f.x0, y: f.y0, rx: look.size[0], ry: look.size[1], k: (f.w / SKETCH_CARD) * scale };
      thing.pose = [f.card];
      const P = look.part;
      if (P) {
        const el = f.card.querySelector<HTMLElement>(P.find), r = el?.getBoundingClientRect(), there = el && r && r.width > 0;
        const n = f.update().now, w = f.w * n.s; // where its card is this frame: it may be in the middle of a swing
        thing.on = there ? { x: (r.left + r.width / 2 - n.x) / w, y: (r.top + r.height / 2 - n.y) / w, w: r.width / w / P.w } : { x: 0, y: 0.6, w: 1 / SKETCH_CARD };
        thing.spot = { ...onCard(thing.on, n.x, n.y, w), rx: P.half, ry: P.half };
        thing.spot.k *= scale;
        thing.pose = there ? [el] : [];
        if (there && lit(me)) thing.light = lightPictures(el.querySelectorAll<HTMLImageElement>(P.light), glow);
      } else if (lit(me)) thing.light = (look.ember ? emberCard : lightCard)(f.card, glow, addSprite);
    }
  }
  thing.soft = lit(me) && !thing.light && !thing.faces;
  return thing;
}

/** A card is pushed along the line from who hit it: the steps with that way filled in, for this one target. */
function aimed(steps: readonly Step[], S: Spot | undefined, T: Spot): readonly Step[] {
  const l = S ? Math.hypot(T.x - S.x, T.y - S.y) : 0;
  if (!S || l < 1 || !steps.some((s) => s.move === 'knock')) return steps;
  return steps.map((s) => (s.move === 'knock' ? { ...s, p: { ...s.p, ux: (T.x - S.x) / l, uy: (T.y - S.y) / l } } : s));
}

/** A copy that starts bigger than a held card is drawn in further, so it ends as small. */
function smaller(steps: readonly Step[], less = 1): readonly Step[] {
  return less === 1 ? steps : steps.map((s) => (s.move === 'tuck' ? { ...s, p: { ...s.p, to: s.p.to! * less } } : s));
}

/** The moves that turn a thing. */
const TURNS: readonly string[] = ['lean', 'crank', 'hop'];
const pose: Pose = { s: 1, x: 0, y: 0, r: 0, a: 1 };
const light: Light = { a: 0, heat: 1 };
/** A spot where its thing stands now. */
const posed = (c: Spot, p: Pose): Spot => ({ ...c, x: c.x + p.x * c.k, y: c.y + p.y * c.k, k: c.k * (0.5 + 0.5 * p.s) });
/** Every step of one kind that is on for this thing at `t`. */
function each(steps: readonly Step[], on: Step['on'], kind: Move['kind'], t: number, i: number, f: (m: Move, b: number, s: Step, n: number) => void): void {
  for (let n = 0; n < steps.length; n++) {
    const s = steps[n]!, m = MOVES[s.move] as Move;
    if (s.on !== on || m.kind !== kind) continue;
    const b = t - s.at - s.gap * i;
    if (m.loops && b >= 0) f(m, b % (s.p.ms! * 1000), s, n); // kept small enough for the picture's own arithmetic
    else if ((b >= 0 || m.early) && (b < s.p.ms! || m.hold)) f(m, b, s, n);
  }
}
/** How a thing stands at `t` (the shared `pose`). */
export function poseAt(steps: readonly Step[], on: Step['on'], t: number, i: number): Pose {
  pose.s = 1; pose.x = 0; pose.y = 0; pose.r = 0; pose.a = 1;
  each(steps, on, 'pose', t, i, (m, b, s) => { if (m.kind === 'pose') m.f(pose, b, s.p); });
  return pose;
}
export function lightAt(steps: readonly Step[], on: Step['on'], t: number, i: number): Light {
  light.a = 0; light.heat = 1;
  each(steps, on, 'light', t, i, (m, b, s) => { if (m.kind === 'light') m.f(light, b, s.p); });
  return light;
}

/** A thing's own move as keyframes. Its place on the page may come from a `transform`, which `scale` would pull toward the middle: the
 *  `translate` beside it gives that back. */
function poseKeys(el: HTMLElement, steps: readonly Step[], on: Step['on'], end: number, i: number, k: number, shown: boolean): Keyframe[] | null {
  if (!steps.some((s) => s.on === on && MOVES[s.move].kind === 'pose')) return null;
  const st = getComputedStyle(el), m = st.transform && st.transform !== 'none' ? new DOMMatrixReadOnly(st.transform) : null, e = m?.e ?? 0, f = m?.f ?? 0;
  const at = (st.translate && st.translate !== 'none' ? st.translate : '0px 0px').split(' '), tx = parseFloat(at[0]!) || 0, ty = parseFloat(at[1] ?? '0') || 0;
  const rest = parseFloat(st.scale) || 1, percent = at.some((v) => v.includes('%'));
  const fades = steps.some((s) => s.on === on && (s.move === 'leave' || s.move === 'come'));
  const turn = parseFloat(st.rotate) || 0, turns = steps.some((s) => s.on === on && TURNS.includes(s.move));
  const n = Math.max(2, Math.ceil(end / KEY_MS));
  return Array.from({ length: n + 1 }, (_, j) => {
    const p = poseAt(steps, on, (end * j) / n, i), key: Keyframe = { scale: (p.s * rest).toFixed(4) };
    if (!percent && (p.x !== 0 || p.y !== 0 || e !== 0 || f !== 0)) key.translate = `${(tx + p.x * k + (1 - p.s) * e).toFixed(2)}px ${(ty + p.y * k + (1 - p.s) * f).toFixed(2)}px`;
    if (turns) key.rotate = `${((p.r * 180) / Math.PI + turn).toFixed(2)}deg`;
    if (fades) key.opacity = p.a.toFixed(3);
    else if (shown) key.opacity = 1;
    return key;
  });
}

/** Whether any step is drawn behind the cards: the same choice of layer as `playLook` makes for each picture. */
export const drawsBehind = (steps: readonly Step[], front = false): boolean => !front && steps.some((s) => {
  const m = MOVES[s.move] as Move;
  return !s.p.over && (m.kind === 'run' || (m.kind === 'draw' && !m.over));
});

const pool: LookStage[] = [];
/** The same for the canvas above a window. Its own: a surface stays with the canvas it was first drawn on. */
const poolAbove: LookStage[] = [];
interface Play { id: LookId; key: unknown; end: () => void }
const live = new Set<Play>();
export const looksLive = (): number => live.size;
let plays = 0;
/** Whether a look goes from one place to another, and so needs to be told where it leaves. */
export const travels = (id: LookId): boolean => (LOOKS[id] as Look).steps.some((s) => s.on === 'S' || MOVES[s.move].kind === 'run');

/** Play one look, starting now. Null when it cannot be drawn. The returned function ends it early. */
export function playLook(id: LookId, c: LookCall): (() => void) | null {
  if (typeof document === 'undefined' || c.to.length === 0 || combatHeld()) return null;
  const speed = c.speed !== undefined && c.speed > 0 && Number.isFinite(c.speed) ? c.speed : 1;
  if (speed > MAX_SPEED || pixiFx.renderer === null) return null;
  const look: Look = LOOKS[id], idle = look.above ? poolAbove : pool;
  if (typeof look.above === 'object' && pixiFx.rendererFor('above') === null) return null; // over a dialog it waits for that canvas instead
  const colour = c.colour ?? look.c, scale = c.scale ?? 1, bright = c.intensity ?? 1;
  let steps = bright === 1 ? look.steps : look.steps.map((s) => (s.p.al === undefined ? s : { ...s, p: { ...s.p, al: s.p.al * bright } }));
  if (look.lasts) steps = steps.map((s) => ({ ...s, p: { ...s.p } })); // its own copy, whose strength rises
  if (c.gap !== undefined) { const gap = c.gap; steps = steps.map((s) => ({ ...s, gap })); }
  const strong = steps.map((s) => s.p.al ?? 1);
  const mine = steps.filter((s) => s.on === 'S'), theirs = steps.filter((s) => s.on !== 'S');
  const stage = idle.pop() ?? new LookStage();
  const front = look.front || look.above === true || c.front, wait = Math.max(0, c.wait ?? 0), lead = wait > 0 ? -wait : Math.max(0, c.into ?? 0);
  stage.mount(1, !!look.above, drawsBehind(steps, front));
  const addSprite: Parameters<typeof lightCard>[2] = (s) => { stage.overBox.addChildAt(s, stage.overBox.children.length - 1); };
  const T = c.to.map((e) => thingOf(look, e, scale, colour, theirs, addSprite));
  const S = c.from ? thingOf({ ...look, el: look.fromSize ? undefined : look.from ?? LOOKS.refresh.el, size: look.fromSize ?? (c.from.card ? look.size : PLACE_SIZE) }, c.from, 1, colour, mine, addSprite) : null;
  const mySteps = T.map((g, i) => smaller(aimed(theirs, S?.spot, g.spot), c.to[i]!.still?.less));
  const end = look.lasts ? Infinity : look.ms + (T.length - 1) * Math.max(0, ...steps.map((s) => s.gap));
  const rate = (speed * look.pace) / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed

  const key = c.to[0]!.still ? 'sale' : T[0]!.follow?.card ?? T[0]!.pose[0] ?? null;
  const same = [...live].filter((p) => p.id === id && p.key === key);
  if (same.length >= (look.lasts ? 1 : PER_THING)) same[0]!.end();

  const moves: Animation[] = [];
  const animate = (g: Thing, el: HTMLElement, set: readonly Step[], on: Step['on'], i: number, end1?: LookEnd): void => {
    const keys = poseKeys(el, set, on, end, i, g.spot.k, on === 'top');
    if (!keys) return;
    const a = moveCard(el, keys, end, speed * look.pace, end1?.still ? 'forwards' : 'none');
    if (a && lead !== 0) a.currentTime = lead / (speed * look.pace);
    if (a) { g.follow?.own(a); moves.push(a); }
  };
  if (!look.lasts) T.forEach((g, i) => { for (const el of g.pose) animate(g, el, mySteps[i]!, 'T', i, c.to[i]); if (g.topEl) animate(g, g.topEl, theirs, 'top', i); });
  if (S) for (const el of S.pose) animate(S, el, mine, 'S', 0, c.from);

  const lenses = new Map<string, { el: HTMLElement; close: () => void; seen: number } | null>();
  let frame = 0, ti = 0, away = false, held = false;
  const trails = look.lasts ? T.map(() => new Trail()) : null;
  const X: Ctx = {
    play: plays++ % 997, lite: LITE_ART, was: (ms) => trails?.[ti]?.was(ms) ?? null,
    bend: (name, at, rx, ry, _w, h, dome) => {
      if (LITE_ART) return;
      const k = `${ti}:${name}`;
      let l = lenses.get(k);
      if (l === undefined) {
        const o = openLens({ ...(dome ? DOME : RING), width: LENS_PX, height: LENS_PX, z: look.above ? LENS_ABOVE_Z : LENS_Z });
        l = o ? { ...o, seen: 0 } : null;
        lenses.set(k, l);
      }
      if (!l) return;
      l.seen = frame;
      const u = dome ? 1 : 1 / RING.radius, full = dome ? 0.3 : 15;
      l.el.style.transform = `translate(${xToStage(at.x)}px, ${yToStage(at.y)}px) translate(-50%, -50%) scale(${((rx * 2 * u) / LENS_PX).toFixed(4)}, ${((ry * 2 * u) / LENS_PX).toFixed(4)})`;
      l.el.style.opacity = Math.min(1, h / full).toFixed(3);
    },
  };

  const pen = new Pen();
  pen.set = colourAt(colour);
  const uids = c.to.map((e) => (e.card as HTMLElement | null | undefined)?.dataset?.uid ?? null);
  if (look.lasts) for (const g of T) if (g.follow) g.follow.worn = true;
  let t = lead, stood = 0, done = false, lost = false;
  const play: Play = {
    id, key,
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      for (const a of moves) { try { a.cancel(); } catch { /* gone */ } }
      for (const l of lenses.values()) l?.close();
      for (const g of S ? [...T, S] : T) { g.light?.end(); g.topLight?.end(); g.faces?.end(); }
      stage.unmount();
      if (idle.length < POOL_MAX) idle.push(stage); else stage.destroy();
      c.onEnd?.();
    },
  };
  const draw = (g: Thing, set: readonly Step[], on: Step['on'], i: number): void => {
    const p = poseAt(set, on, t, i), base = on === 'top' ? g.top ?? g.spot : g.spot;
    const s = p.s, a = p.a, v = g.pivot, here = v ? { ...base, x: v.x + (base.x - v.x) * s, y: v.y + (base.y - v.y) * s, k: base.k * s } : posed(base, p);
    each(set, on, 'draw', t, i, (m, b, st, n) => {
      if (m.kind !== 'draw') return;
      pen.buf = front || m.over || st.p.over ? stage.over.buf : stage.under.buf;
      pen.set = colourAt(st.c ?? colour);
      m.f(pen, b, here, st.p, n, X);
    });
    const l = lightAt(set, on, t, i);
    if (g.faces) { if (!g.faces.set(p, l, base.k, colour)) lost = true; return; }
    const on0 = on === 'top' ? g.topLight : g.light;
    if (on0) on0.set(l, here.x, here.y, base.k * s, a);
    else if (g.soft && on !== 'top' && l.a > 0.01) {
      pen.buf = stage.over.buf; pen.set = colourAt(colour);
      pen.q(K.GLOW, here.x, here.y, base.rx * base.k * 1.25, base.ry * base.k * 1.7, 0, l.heat, l.a * 0.55, 0.6);
    }
  };
  const wall = look.lasts ? undefined : setTimeout(play.end, ((end + wait) / look.pace + 2000 + (c.until ? HOLD_MS : 0)) / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    t += dt * rate;
    if (c.until && look.rest !== undefined && t > look.rest && stood < HOLD_MS && !c.until()) { t = look.rest; stood += dt; }
    if (t >= end) { play.end(); return; }
    frame += 1;
    // A slow page starts a card's own move a few frames late: a card must not still be hidden when its light is on it.
    if (frame === 4) for (const m of moves) { const now = t / (speed * look.pace); if (m.playState === 'running' && Math.abs(Number(m.currentTime ?? 0) - now) > 25) m.currentTime = now; }
    stage.begin();
    if (S?.follow) { const f = S.follow.update(); if (!f.gone) { S.spot.x = f.now.x; S.spot.y = f.now.y; S.spot.k = (f.w / SKETCH_CARD) * f.now.s; } } // a giver that lunges or slides
    if (look.lasts) {
      if (c.hidden?.()) { if (!away) { away = true; stage.commit(); trails!.forEach((r) => r.forget()); } return; }
      away = false;
      // A dragged card is held above the usual canvas: its effect goes up with it, so it stays in front.
      const up = !look.above && T.some((g) => g.follow?.card.classList.contains('dragsrc')) && pixiFx.rendererFor('above') !== null;
      if (up !== held) { held = up; stage.lift(up); }
      if (t < RISE_MS * 2) steps.forEach((s, n) => { if (s.p.al !== undefined) s.p.al = strong[n]! * Math.min(1, t / RISE_MS); });
    }
    for (let i = 0; i < T.length; i++) {
      const g = T[i]!;
      ti = i;
      if (g.follow?.card.classList.contains('dragsrc') && (look.put || g.follow.update().planted)) { // picked up: the effect plays on where the card was, and the light that was on the card is over
        if (g.follow.planted) {
          const f = g.follow, o = g.on ? onCard(g.on, f.now.x, f.now.y, f.w) : { x: f.now.x, y: f.now.y, k: f.w / SKETCH_CARD };
          g.spot.x = o.x; g.spot.y = o.y; g.spot.k = o.k * scale;
        }
        g.follow = null;
        g.light?.end(); g.light = null; g.soft = false;
      }
      if (g.follow) {
        let f = g.follow.update();
        if (f.gone && uids[i]) { // the row was drawn again under it (a swapped offer): go on with the card that took its place
          const el = document.querySelector(unitSelector(uids[i]!)), next = el && el !== f.card ? CardFollow.of(el) : null;
          if (!look.lasts) uids[i] = null; // once
          if (next) { next.worn = !!look.lasts; g.follow = next; f = next.update(); }
        }
        if (f.gone) {
          if (look.lasts) { g.light?.set({ a: 0, heat: 1 }, 0, 0, 1, 0); continue; } // it waits for its card to be drawn again
          g.light?.end(); g.light = null; g.soft = false; g.gone ??= t;
        } else {
          if (g.on) { const o = onCard(g.on, f.now.x, f.now.y, f.w * f.now.s); g.spot.x = o.x; g.spot.y = o.y; g.spot.k = o.k * scale; }
          else { g.spot.x = f.now.x; g.spot.y = f.now.y; g.spot.k = (f.w / SKETCH_CARD) * scale * f.now.s; }
          trails?.[i]!.add(t, g.spot.x, g.spot.y, g.spot.k);
        }
      }
      // Its card left: what is on it fades, and what is already on its way still arrives. The rope is on it.
      const left = g.gone === undefined || look.stays ? 1 : Math.max(0, 1 - (t - g.gone) / (GONE_MS * rate));
      const set = left === 1 ? mySteps[i]! : mySteps[i]!.map((s) => (MOVES[s.move].kind === 'run' && s.move !== 'rope' ? s : { ...s, p: { ...s.p, al: (s.p.al ?? 1) * left } }));
      if (S) {
        const to = posed(g.spot, poseAt(set, 'T', t, i));
        each(set, 'T', 'run', t, i, (m, b, st, n) => { if (m.kind === 'run') { pen.buf = front || st.p.over ? stage.over.buf : stage.under.buf; pen.set = colourAt(st.c ?? colour); m.f(pen, b, S.spot, to, st.p, i + n, X); } });
      }
      if (left === 0) continue;
      draw(g, set, 'T', i);
      if (g.top) draw(g, theirs, 'top', i);
    }
    if (S) { ti = -1; draw(S, mine, 'S', 0); }
    for (const l of lenses.values()) if (l && l.seen !== frame) l.el.style.opacity = '0';
    stage.commit();
    if (lost) play.end(); // the page has taken it away
  });
  live.add(play);
  return play.end;
}

/** The lens is one round piece of glass, stretched to the shape: two filters in all, made at boot. */
const LENS_PX = 320, LENS_Z = 190, LENS_ABOVE_Z = 465;
const RING = { profile: 'ring', refraction: 0.09, reach: 0.3, radius: 0.8 } as const;
const DOME = { profile: 'dome', refraction: 0.16, curve: 2 } as const;

/** A copy of the card in the player's hand, that nothing else moves. */
function copyHeld(drag: HTMLElement): HTMLElement {
  const el = drag.cloneNode(true) as HTMLElement;
  for (const n of [el, ...el.querySelectorAll('[data-uid]')]) n.removeAttribute('data-uid');
  el.setAttribute('data-copy', ''); // never the card in the hand of the player (LIVE_DRAG)
  el.setAttribute('aria-hidden', 'true');
  el.classList.remove('willsell'); // sold now: the signal has said its piece (R-SELL-SIGNAL-01)
  const lift = el.querySelector<HTMLElement>('.dragshrink');
  if (lift) lift.style.animation = 'none'; // a copy would start the card's lift out of the hand again
  el.style.zIndex = '109'; // right under the effects canvas, so its light lies on it
  return el;
}
/** The card sold, as it looked in the hand of the player, for the light and the coins to play on. Taken before the sale. */
export function holdSold(): LookEnd | null {
  const drag = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(LIVE_DRAG), card = drag?.querySelector('.card');
  const f = card ? frameBox(card) : null;
  if (!drag || !f) return null;
  const glass = card!.querySelector('.wardglass'), g = glass?.getBoundingClientRect();
  const ward = g && g.width > 0 ? { x: g.left + g.width / 2, y: g.top + g.height / 2, w: g.width, tilt: 0, resilient: glass!.classList.contains('resil') } : null;
  return { ...cardCentre(f), ward, still: { k: f.w / SKETCH_CARD, el: copyHeld(drag) } };
}
/** The spell card let go at `at` with no target, plate and all, to burn away (`playSpent`). Taken before the cast. */
export function holdSpent(at: { x: number; y: number }): LookEnd | null {
  const drag = typeof document === 'undefined' ? null : document.querySelector<HTMLElement>(LIVE_DRAG), plate = drag?.querySelector<HTMLImageElement>('.cardplate'), r = plate?.getBoundingClientRect();
  if (!drag || !plate || !r || !(r.height > 0)) return null;
  const el = copyHeld(drag);
  dress(el);
  return { x: r.left + r.width / 2, y: r.top + r.height / 2, still: { k: r.height / (2 * SPENT[1]), el, half: SPENT, light: '.cardplate', pivot: at } };
}
/** The option of a Choose One the player picked, to burn away in the same way. Its look comes from the dialog it stands in, so the copy keeps
 *  every box it was in, emptied (`display: contents`), and is then laid exactly over the original. Taken before the pick has closed the dialog. */
export function holdChosen(card: Element | null): LookEnd | null {
  const was = card?.querySelector<HTMLImageElement>('.cardplate'), r = was?.getBoundingClientRect(), host = typeof document === 'undefined' ? null : stageHost();
  if (!card || !was || !r || !(r.height > 0) || !host) return null;
  const el = document.createElement('div'), lay = document.createElement('div'), at = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText = `position:fixed;left:0;top:0;z-index:109;pointer-events:none;transform-origin:${xToStage(at.x)}px ${yToStage(at.y)}px`;
  lay.style.cssText = `position:absolute;left:0;top:0;transform-origin:0 0;width:${(card as HTMLElement).offsetWidth}px`;
  let copy = card.cloneNode(true) as HTMLElement;
  copy.style.animation = copy.style.transition = 'none';
  copy.style.margin = '0';
  for (let p = card.parentElement; p && p !== host && p !== document.body; p = p.parentElement) {
    const box = p.cloneNode(false) as HTMLElement;
    box.style.setProperty('display', 'contents', 'important');
    box.removeAttribute('id');
    box.append(copy);
    copy = box;
  }
  for (const n of [copy, ...copy.querySelectorAll('*')]) for (const a of ['data-uid', 'data-ping', 'data-pick-sfx', 'role', 'tabindex']) n.removeAttribute(a);
  lay.append(copy);
  el.append(lay);
  dress(el);
  host.append(el);
  const now = el.querySelector('.cardplate')?.getBoundingClientRect(), k = now && now.width > 0 ? r.width / now.width : 0;
  if (now && k > 0) lay.style.transform = `translate(${xToStage(r.left) - k * xToStage(now.left)}px, ${yToStage(r.top) - k * yToStage(now.top)}px) scale(${k})`;
  el.remove();
  return k > 0 ? { ...at, still: { k: r.height / (2 * SPENT[1]), el, half: SPENT, light: '.cardplate', less: Math.min(1, (2 * SPENT[1] * boardScale()) / r.height), pivot: at } } : null;
}
/** What a spell card's copy needs before it burns: nothing standing on its light. */
function dress(el: HTMLElement): void {
  el.querySelector('.plate-tribe')?.remove(); // its words would stand on the light
  const badge = el.querySelector<HTMLElement>('.tierbadge');
  if (badge) badge.style.zIndex = '3'; // under the light, like the rest of the card
}
/** Put the copy where the card was and burn it away (R-FX-COALESCE-01), from the next frame, once the page is laid out again: reading it now
 *  would do that work twice. */
export function playSpent(spent: LookEnd): () => void {
  const el = spent.still!.el, root = onTable(el, spent), card = el.querySelector('.cardplate')?.closest<HTMLElement>('.card') ?? el;
  let stop = (): void => root.remove();
  stageHost().appendChild(root);
  const frame = requestAnimationFrame(() => { stop = burnCopy(card, root, 'cast'); });
  return () => { cancelAnimationFrame(frame); stop(); };
}
/** Sell it: the copy turns to light and is gone. Without a copy (a watched sale) the coins fly from the place alone. */
export function playSold(sold: LookEnd | null | undefined, at: { x: number; y: number }): void {
  const el = sold?.still?.el;
  if (!el) { playLook('sell', { to: [at] }); return; }
  stageHost().appendChild(el);
  if (!playLook('sell', { to: [sold], onEnd: () => el.remove() })) el.remove();
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearLooks(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot: one surface built, its shaders linked, both lenses made and each button's flat light painted. */
export function warmLooks(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (of = pool): LookStage => { if (of.length === 0) of.push(new LookStage()); return of[0]!; };
  setTimeout(stage, 0);
  if (!LITE_ART) setTimeout(() => { lensFilter(RING); lensFilter(DOME); }, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    setTimeout(() => { if (slot === 'above') stage(poolAbove).link(renderer, 'over'); else stage().link(renderer, slot); }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearLooks); });
}
/** THE FIRST DRAW, once at boot, after the shaders are linked: a driver finishes a program only when something is drawn with it, which froze the
 *  first Refresh or Freeze of a session. One dot of each, too faint to see, on every canvas. Resolves when it has been drawn. */
export async function drawLooksOnce(): Promise<void> {
  if (!warmed || PHONE_GPU || pixiFx.renderer === null) return;
  await pixiFx.ensureUnderSlot();
  // The canvas above a window too: a Discover's lights are the first thing drawn there.
  const on = [pool, ...(pixiFx.rendererFor('above') ? [poolAbove] : [])].map((idle) => ({ idle, stage: idle.pop() ?? new LookStage() }));
  for (const { idle, stage } of on) {
    stage.mount(1, idle === poolAbove);
    stage.begin();
    for (const { buf } of [stage.over, stage.under]) { buf.q(K.GLOW, 0, 0, 1, 1, 0, 0, 0.0031, 1); buf.q(MIST, 0, 0, 1, 1, 0, 0, 0.0031, 1); }
    stage.commit();
  }
  await new Promise<void>((done) => {
    let frames = 0;
    const end = (): void => { clearTimeout(wall); stop(); done(); };
    const wall = setTimeout(end, 1000); // the frame clock may be stopped
    const stop = pixiFx.addUpdater(() => { if (++frames > 2) end(); });
  });
  for (const { idle, stage } of on) { stage.unmount(); if (idle.length < POOL_MAX) idle.push(stage); else stage.destroy(); }
}
/** A button's light, painted when its picture loads rather than in the frame it is pressed. */
export function warmLight(img: HTMLImageElement, colour: Colour): void { flatOf(img, '#ffffff'); flatOf(img, cssAt(colour, 0.62)); }

// DEV / perf bench: how many are on screen, a way to set one off, and the lists, so one can be tried before it is written. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __looksLive: looksLive, __playLook: playLook, __looks: LOOKS, __moves: MOVES, __mistScale: (v: number) => { while (pool.length < POOL_MAX) pool.push(new LookStage()); for (const s of pool) s.mistScale = v; } });
}
