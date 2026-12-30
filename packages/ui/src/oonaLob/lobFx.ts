/**
 * KING OONA'S BANANA, playing it (R-OONA-BANANA-01). Every play of the `oona-banana` def comes here (`playDef.ts`): either side, one Oona or
 * several, however many Beasts. The picture is `lobDraw.ts`; the sounds stay the def's own Sound layers, which `playDef` plays.
 *
 * It adds no time to anything: the banana lands at 700 ms, as the def always has, and the number goes up then.
 *
 * PERF: one scene is shared by every banana in the air. Its sprites are pooled and each layer is one picture kind, so more bananas cost
 * sprites, not draw calls. A card is measured once for Oona and once for the Beast as the banana lands, never in a frame.
 */
import { Container, Sprite, Texture } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { moveCard } from '../felFire/fireStage';
import { outlineOf } from '../moveFx/lights';
import { pixiFx } from '../pixiFx';
import { CARD_W, PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';
import { toScreen } from '../stage';
import { loadLobArt, lobArt, uploadLobArt } from './lobArt';
import { ADDS, FRAME_W, HIT_MS, KICK_MS, LAYER, LOB, drawLob, frameDrop, hitFlash, hitKick, shotFlash, shotKick, type Kick, type Lob, type Pt, type Sink } from './lobDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land. */
export const MAX_SPEED = 8;
const FLASH = 0xffe79a;
/** The first layer that lies over the cards. */
const FIRST_OVER = LAYER.PULP;

// ───────────────────────────────────────────── the scene ────────────────────────────────
class Row {
  readonly box = new Container();
  private readonly list: Sprite[] = [];
  private n = 0;
  private shown = 0;
  constructor(private readonly add: boolean) {}
  next(t: Texture): Sprite {
    let s = this.list[this.n];
    if (!s) {
      s = new Sprite(t);
      s.anchor.set(0.5);
      if (this.add) s.blendMode = 'add';
      this.box.addChild(s);
      this.list.push(s);
    } else if (s.texture !== t) s.texture = t;
    s.visible = true;
    this.n++;
    return s;
  }
  end(): void { for (let i = this.n; i < this.shown; i++) this.list[i]!.visible = false; this.shown = this.n; this.n = 0; }
}
class Scene {
  private readonly under = new Container();
  private readonly over = new Container();
  private readonly rows: Row[];
  /** The light on a card, in its own shape: over the cards, under everything else. */
  readonly light = new Row(false);
  private offs: Array<() => void> = [];
  /** Screen px per board unit for the banana being drawn. */
  k = 1;
  constructor() {
    this.over.addChild(this.light.box);
    this.rows = Object.values(LAYER).map((l) => { const r = new Row(ADDS.has(l)); (l < FIRST_OVER ? this.under : this.over).addChild(r.box); return r; });
  }
  readonly q: Sink = (layer, pic, cell, x, y, w, h, rot, alpha, flip) => {
    const t = lobArt()?.[pic][cell];
    if (!t || !(alpha > 0.004) || !(w > 0)) return;
    const s = this.rows[layer]!.next(t), { k } = this;
    s.position.set(x * k, y * k); s.rotation = rot; s.alpha = Math.min(1, alpha);
    s.scale.set(((flip ? -w : w) * k) / t.frame.width, (h * k) / t.frame.height);
  };
  commit(): void { this.light.end(); for (const r of this.rows) r.end(); }
  mount(): void { if (this.offs.length === 0) this.offs = [pixiFx.mountLayer(this.under, 'under'), pixiFx.mountLayer(this.over)]; }
  unmount(): void { this.commit(); for (const off of this.offs) off(); this.offs = []; }
}

// ───────────────────────────────────────────── a card the banana touches ────────────────
const REST: Kick = { x: 0, y: 0, s: 1, rot: 0 };
interface Held { follow: CardFollow | null; shield: boolean; light: Texture | null; kicked: boolean }
function hold(unit: Element | null): Held {
  const follow = CardFollow.of(unit), card = follow?.card;
  return { follow, shield: card?.classList.contains('taunt') ?? false, light: card ? outlineOf(card) : null, kicked: false };
}
/** Move the card itself. The move is already in our picture, so following it leaves it out. */
function kick(h: Held, at: (t: number) => Kick, ms: number, k: number, rate: number): void {
  const px = k / (toScreen(1) || 1), n = Math.round((ms * 90) / 1000);
  const frames = Array.from({ length: n + 1 }, (_, i): Keyframe => {
    const c = i === n ? REST : at((ms * i) / n);
    return { translate: `${(c.x * px).toFixed(2)}px ${(c.y * px).toFixed(2)}px`, scale: c.s.toFixed(4), rotate: `${c.rot.toFixed(4)}rad` };
  });
  const a = h.follow && !h.follow.gone ? moveCard(h.follow.card, frames, ms, rate) : null;
  h.follow?.own(a);
  h.kicked = a !== null;
}
/** The middle of the minion now (screen px), from the middle of its card: its frame does not sit quite in the middle of it. */
function middle(h: Held, k: number, or: Pt): Pt {
  const f = h.follow?.now;
  if (!f) return or;
  const w = h.follow!.w, x = (1.3 * w) / CARD_W, y = (-2.2 * w) / CARD_W - frameDrop(h.shield) * k, c = Math.cos(f.tilt) * f.s, s = Math.sin(f.tilt) * f.s;
  return { x: f.x + x * c - y * s, y: f.y + x * s + y * c };
}
/** The card goes warm for a moment, in its own shape with its numbers left clear. */
function light(scene: Scene, h: Held, c: Kick, k: number, alpha: number): void {
  const f = h.follow?.now;
  if (!f || !h.light || !(alpha > 0.01) || h.follow!.gone) return;
  const u = (h.follow!.w / CARD_W) * f.s * c.s, r = f.tilt + c.rot, s = scene.light.next(h.light), C = Math.cos(r) * u, S = Math.sin(r) * u;
  s.position.set(f.x + c.x * k + PIC_X * C - PIC_Y * S, f.y + c.y * k + PIC_X * S + PIC_Y * C);
  s.rotation = r; s.width = PIC_W * u; s.height = PIC_H * u; s.alpha = alpha; s.tint = FLASH;
}

// ───────────────────────────────────────────── playing it ───────────────────────────────
interface Play { t: number; key: string | null; n: number; step: (dt: number) => boolean; end: () => void }
let scene: Scene | null = null;
let stop: (() => void) | null = null;
const live = new Set<Play>();
export const lobsLive = (): number => live.size;

function tick(dt: number): void {
  for (const p of [...live]) if (!p.step(dt)) p.end();
  scene?.commit();
}

export interface LobOpts {
  /** The two minions' elements, looked up when they are needed (the Beast's may be replaced while the banana is in the air). */
  oona: () => Element | null;
  beast: () => Element | null;
  /** Which Beast this is: a second banana on it lands as its own splat. */
  key?: string | null;
  /** Where the Beast will come to rest (screen px), asked each frame until the banana lands. */
  target?: () => Pt | null;
  speed?: number;
  /** Always called once: at the end, on a cancel, or at once when it is too fast to be drawn. */
  onDone?: () => void;
}
/** Can it be drawn at all? No (no canvas, no pictures yet): the def's own layers play instead. */
export const canLob = (): boolean => pixiFx.renderer !== null && lobArt() !== null;

/** Throw one banana from Oona (the middle of her card, screen px) at `to`. Returns a cancel, or null when it cannot be drawn. */
export function throwLob(from: Pt, to: Pt, o: LobOpts): (() => void) | null {
  if (!canLob()) return null;
  const speed = o.speed !== undefined && o.speed > 0 ? o.speed : 1;
  const rate = (): number => speed * pixiFx.getTimeScale(); // the frame clock already carries a Skip's extra speed; a card's own move does not
  if (rate() > MAX_SPEED) { o.onDone?.(); return () => {}; }
  const s = (scene ??= new Scene()), oona = hold(o.oona()), k = oona.follow ? oona.follow.w / FRAME_W : toScreen(1) || 1;
  const start: Pt = { x: from.x / k, y: from.y / k };
  let beast: Held | null = null, aim = to, dir = 0;
  const lob: Lob = { from: start, oona: start, to, s: 1, tilt: 0, n: 0, shield: false };
  if (o.key) for (const p of live) if (p.key === o.key) lob.n = Math.max(lob.n, p.n + 1);
  let over = false;
  const wall = setTimeout(() => play.end(), 6000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const play: Play = {
    t: 0, key: o.key ?? null, n: lob.n,
    step: (dt) => {
      play.t += dt * speed;
      const { t } = play, b = t - LOB.hit;
      if (t >= LOB.end) return false;
      s.k = k;
      const shot = oona.kicked ? shotKick(t) : REST;
      if (t < KICK_MS + 200) {
        oona.follow?.update();
        const at = middle(oona, k, from);
        lob.oona = { x: at.x / k + shot.x, y: at.y / k + shot.y };
        light(s, oona, shot, k, shotFlash(t));
      }
      if (b < 0) aim = o.target?.() ?? aim;
      else {
        if (!beast) {
          beast = hold(o.beast());
          dir = Math.sign(aim.x - from.x);
          lob.shield = beast.shield;
          kick(beast, (q) => hitKick(q, dir), HIT_MS, k, rate());
        }
        beast.follow?.update();
        aim = middle(beast, k, aim);
        const hit = beast.kicked ? hitKick(b, dir) : REST, now = beast.follow?.now;
        lob.s = (now?.s ?? 1) * hit.s; lob.tilt = (now?.tilt ?? 0) + hit.rot;
        light(s, beast, hit, k, hitFlash(b));
      }
      lob.to = { x: aim.x / k, y: aim.y / k };
      drawLob(s.q, t, lob);
      return true;
    },
    end: () => {
      if (over) return;
      over = true;
      clearTimeout(wall);
      live.delete(play);
      if (live.size === 0) { stop?.(); stop = null; s.unmount(); }
      o.onDone?.();
    },
  };
  kick(oona, shotKick, KICK_MS, k, rate());
  live.add(play);
  s.mount();
  stop ??= pixiFx.addUpdater(tick);
  return play.end;
}

/** End every banana now: a seek, a reset, the hard stop. */
export function clearLobs(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the pictures decoded and on the GPU before the first banana. */
export function warmLob(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  void loadLobArt();
  pixiFx.onRendererReady((renderer, slot) => { if (slot !== 'above') void uploadLobArt(renderer, slot); });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearLobs); });
}

// DEV / perf bench: how many bananas are in the air. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __lobsLive?: () => number }).__lobsLive = lobsLive;
}
