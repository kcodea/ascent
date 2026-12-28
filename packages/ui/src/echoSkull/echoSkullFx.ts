/**
 * THE ECHO SKULL, playing it (R-FX-ECHO-SKULL-01, owner 2026-12-27: "lock in A for echo"). `pixiFx.deathrattle` is the one way in, for
 * a fight, the Shop, End of Turn and Sylus's repeats alike. The picture is `echoDraw.ts`.
 *
 * TWO CLOCKS. The skull keeps the pace it was asked for (`rate`), which is what its sound and everything after it are timed to. The dying
 * card goes in at the fight's own pace when that is faster (`cardRate`), so it is gone exactly when a dying card always was and never
 * stands under what comes to its place.
 *
 * THE CARD LEAVES ONCE. Its picture is copied while it still stands. From its first hole on the real one is hidden (`data-echopull`,
 * styles.css: only its numbers still show, fading) and the copy, which moves with it, is what comes apart and goes in, under the board so it never covers a neighbour. A card already
 * leaving another way (cut in two, blown up, executed, about to Rise) is left to that. One that cannot be copied fades as before.
 */
import { CanvasSource } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { PIC_H, PIC_W, PIC_X, PIC_Y } from '../shardStream/shardDraw';
import { artPicture, frameShape } from '../tribeBuff/frameShape';
import { CardFollow } from '../cardFollow';
import { place, type Placed } from '../thaneClang/clangFx';
import { sfx } from '../sfx';
import { cardPose, drawEchoSkull, ECHO_CARD_W, numbersAt, skullPose, type EchoCard } from './echoDraw';
import { EchoPicture, upload } from './echoMesh';
import { ECHO_PURPLE } from './echoFuel';
import { ECHO } from './echoTiming';
import { paintSkull, SKULL_TEX_H, SKULL_TEX_W } from './skullArt';

export interface EchoOptions {
  /** The card whose Echo it is, asked again whenever it is needed (in the Shop a copy takes its place as it dies). */
  card?: () => Element | null;
  /** It stays on the board: nothing is drawn into the skull, and the ring goes under it. */
  lives?: boolean;
  /** It leaves the board this very moment (End of Turn): copy it now. */
  atOnce?: boolean;
  /** How fast the card goes in, when that is not the skull's own pace. */
  cardRate?: number;
}
type Slide = () => number | { x: number; y: number };

/** How long the first hole waits for the card's picture to be decoded. */
const WAIT_MS = 110;
const POOL_MAX = 3;
/** How long after the burst there is still light in front of the cards. */
const LIGHT_MS = 200;
/** Room behind the cards for the ring, every curl and every ember at once (`echoSkull.test.ts` counts them). */
export const UNDER_MAX = 480;
const SKULL_W = 0.54 * ECHO_CARD_W / 2, SKULL_H = (SKULL_W * SKULL_TEX_H) / SKULL_TEX_W;

let skullSource: CanvasSource | null = null;
function skullPicture(): CanvasSource | null {
  if (skullSource) return skullSource;
  const c = paintSkull();
  return (skullSource = c && new CanvasSource({ resource: c, scaleMode: 'linear' }));
}

/** One play's drawing surface. In front: the skull and its glow. Behind the minions: the card going in and the mist
 *  that goes with it, then the ring, the curls and the embers. Pooled. */
class EchoStage {
  readonly fire = new FireStage(ECHO_PURPLE, UNDER_MAX);
  readonly skull = new EchoPicture(this.fire.over.holes!);
  readonly card = new EchoPicture(this.fire.under.holes!);
  constructor() {
    this.fire.overBox.addChild(this.skull.mesh);
    this.fire.underBox.addChildAt(this.card.mesh, 0); // the threads of mist run in over it
    const art = skullPicture();
    if (art) this.skull.share(art);
  }
  /** The skull in front of the mist (before it bursts) or behind it (after). */
  skullOnTop(yes: boolean): void { const { overBox } = this.fire; overBox.setChildIndex(this.skull.mesh, yes ? overBox.children.length - 1 : 0); }
  release(): void { this.fire.unmount(); this.skull.clear(); this.card.clear(); this.card.set(null, null); this.fire.over.holes!.fill(0); }
  destroy(): void { this.skull.destroy(); this.card.destroy(); this.fire.destroy(); }
}

interface Play { end: () => void }
const pool: EchoStage[] = [];
const live = new Set<Play>();
export const echoSkullsLive = (): number => live.size;

/** A card that is already leaving the board some other way. */
const LEAVING = ['data-cut', 'data-blown', 'data-executed', 'data-riseout'];
export function goesIn(card: Element): boolean {
  const unit = card.closest('.unit') ?? card;
  return !LEAVING.some((a) => unit.hasAttribute(a)) && unit.getAttribute('data-leaves') !== 'fade' && !unit.classList.contains('rising') && !unit.classList.contains('rbburn');
}
/** Hold the real card's look on the FX clock, over whatever its class is doing to it. */
const wear = (el: Element, opacity: number): Animation | null =>
  typeof (el as HTMLElement).animate === 'function' ? (el as HTMLElement).animate([{ opacity }, { opacity }], { duration: 1, fill: 'both' }) : null;

/** A minion that lives gives a little as the skull lands on it and as it bursts. */
const LIVES_MS = 610;
let givesKeys: Keyframe[] | null = null;
const gives = (): Keyframe[] => (givesKeys ??= Array.from({ length: 74 }, (_, i) => {
  const t = (LIVES_MS * i) / 73, hump = (a: number, b: number): number => Math.sin(Math.PI * Math.min(1, Math.max(0, (t - a) / (b - a))));
  return { scale: (1 + 0.04 * hump(0, 260) - 0.05 * hump(430, LIVES_MS)).toFixed(4) };
}));

/** The frame a card was last copied on: one per frame, however many die together. */
let copiedAt = -1;

/** Play one, now: `(x, y)` the middle of the card on screen, `w` its width, `slide` how far it has moved since. */
export function playEchoSkull(x: number, y: number, w: number, slide: Slide | null, rate: number, o: EchoOptions = {}): void {
  if (w <= 0) return;
  const scale = w / ECHO_CARD_W, stage = pool.pop() ?? new EchoStage(), { fire } = stage;
  const find = o.card ?? ((): null => null), cardRate = Math.max(rate, o.cardRate ?? 0);
  let b = 0, p = 0, burst = false, done = false, hold: Animation | null = null, held: Element | null = null, hid: Element | null = null, faded = 1;
  const first = find();
  const at: Placed | null = first && place(first);
  // A minion that lives carries its skull with it when its row makes room (the caller may know better: `slide`).
  const follow = o.lives && !slide ? CardFollow.of(first) : null, fx = follow?.now.x ?? 0, fy = follow?.now.y ?? 0;
  let copied = false, since = 0;
  /** The dying card, followed through its recoil and its row closing up, and how wide it is at its own size. */
  let rides: CardFollow | null = null, wide = 0;
  const S = { x: 0, y: 0 }, T = { x: 0, y: 0 };
  const off = at ? { x: at.x - x, y: at.y - y } : { x: 0, y: 0 };
  // The Attack and Health of the card, from its middle: nothing is drawn over them while they show.
  const badges = at ? [...at.el.querySelectorAll('.badge.atk, .badge.hp')].slice(0, 2).map((el) => {
    const r = el.getBoundingClientRect();
    return { x: (r.left + r.width / 2 - x) / scale, y: (r.top + r.height / 2 - y) / scale, r: r.width / 2 / scale };
  }) : [];
  fire.mount(scale);
  stage.skullOnTop(true);
  const let_go = (): void => {
    hid?.removeAttribute('data-echopull');
    hold?.cancel();
    hid = held = hold = null;
  };
  const play: Play = {
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      let_go();
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(play.end, 6000 / Math.min(1, rate)); // a hidden tab stops the frame clock
  const ride = (seat: Placed): void => {
    rides = CardFollow.of(seat.el);
    wide = seat.w / (rides?.now.s || 1);
    hold?.cancel();
    held = seat.el; hold = wear(held, faded);
  };
  const hide = (): void => { hid = held!.closest('.unit') ?? held; hid!.setAttribute('data-echopull', ''); };
  const copy = (): boolean => {
    const el = find(), seat = el && goesIn(el) ? place(el) : null;
    if (!seat || !cardReady(seat.el)) return false;
    // Its frame and its art decode on another thread while the skull stands there: copying them straight off the card stalls a frame.
    const shape = frameShape(seat.el), art = artPicture(seat.el);
    if ((shape === 'loading' || art === 'loading') && !o.atOnce && p < WAIT_MS) return false;
    const picture = paintCard(seat.el, false, levelBox(seat.el, seat.tilt), shape === 'loading' ? null : shape, art === 'loading' ? null : art);
    if (!picture) return false;
    copied = true;
    stage.card.set(picture, pixiFx.renderer);
    ride(seat);
    since = p;
    return true;
  };
  const row = first?.closest('.unit')?.parentElement ?? null, seen = new Set<Element>();
  let comes: CardFollow | null = null, came = 0;
  /** The minion that has just come to this place, if there is one. Each is measured once. */
  const newcomer = (): CardFollow | null => {
    for (const el of row!.querySelectorAll('.unit:is(.summoned, .reborn):not(.dying)')) {
      if (seen.has(el)) continue;
      seen.add(el);
      const to = place(el);
      if (to && Math.abs(to.x - T.x * scale) < w / 2) return CardFollow.of(to.el);
    }
    return null;
  };
  if (o.atOnce) copy();
  const stop = pixiFx.addUpdater((dt) => {
    b += dt * rate;
    p += dt * cardRate;
    if (!burst && b >= ECHO.burst) { burst = true; stage.skullOnTop(false); sfx.skullBurst(); }
    if (b >= ECHO.end) { play.end(); return; }
    follow?.update();
    const d = slide?.() ?? (follow ? { x: follow.now.x - fx, y: follow.now.y - fy } : 0), sx = typeof d === 'number' ? d : d.x, sy = typeof d === 'number' ? 0 : d.y;
    S.x = (x + sx) / scale; S.y = (y + sy) / scale; T.x = S.x + off.x / scale; T.y = S.y + off.y / scale;

    // ── the card ──
    if (!o.lives && !copied && p < ECHO.gone && copiedAt !== pixiFx.frameId() && copy()) copiedAt = pixiFx.frameId();
    const pose = copied ? cardPose(p, since) : null;
    if (copied && held && !held.isConnected && p < ECHO.gone) { // the Shop puts a copy in its place as it dies
      const el = find(), seat = el && goesIn(el) ? place(el) : null;
      if (seat) { ride(seat); if (hid) hide(); }
    }
    if (copied && held?.isConnected && p < ECHO.gone && !goesIn(held)) { copied = false; let_go(); stage.card.clear(); } // it has begun to leave another way since
    if (pose && copied && !hid && held) hide();
    if (copied && held) {
      const n = numbersAt(p);
      if (n !== faded) { faded = n; hold?.cancel(); hold = wear(held, n); }
    }
    // A body that was taken off the board at once (End of Turn) is still there to be drawn.
    const stands = copied && !pose && p < ECHO.melt && held !== null && !held.isConnected;
    if (copied && rides && (pose || stands)) {
      const { now } = (rides as CardFollow).update(), w1 = wide * now.s, k = w1 / w, dx = PIC_X * k, dy = PIC_Y * k, co = Math.cos(now.tilt), si = Math.sin(now.tilt);
      stage.card.draw(now.x / scale + dx * co - dy * si, now.y / scale + dx * si + dy * co, (PIC_W / 2) * k, (PIC_H / 2) * k, now.tilt, { alpha: 1, flash: pose?.flash ?? 0, er: pose?.er ?? 0, in: pose?.in ?? 0.0001 });
    } else stage.card.clear();

    // ── the skull and its light ──
    const holes = fire.over.holes!;
    // The light keeps clear of numbers only as far as there ARE numbers: its place closes as a dying card's fade, or two round bites
    // are left in the mist where they were. What the Echo summons can be standing there before the skull is gone: then it has its own.
    if (!o.lives && !comes && row && b >= ECHO.burst && b < ECHO.burst + LIGHT_MS) { comes = newcomer(); came = p; }
    const n = o.lives ? 1 : comes ? Math.min(1, (p - came) / 240) : numbersAt(p), c = comes?.update().now;
    badges.forEach((g, i) => {
      const k = c ? c.s : 1, h = i * 4;
      holes[h] = c ? c.x / scale + (g.x - off.x / scale) * k : S.x + g.x; holes[h + 1] = c ? c.y / scale + (g.y - off.y / scale) * k : S.y + g.y;
      holes[h + 2] = n > 0 ? g.r * k : 0; holes[h + 3] = 1 - n;
    });
    fire.over.buf.reset(); fire.under.buf.reset();
    const card: EchoCard = o.lives ? 'lives' : copied ? 'pull' : 'none';
    drawEchoSkull(fire.over.buf, fire.under.buf, b, p, S, T, card);
    fire.over.commit(); fire.under.commit();
    const s = skullPose(b, copied ? p : 0);
    stage.skull.draw(S.x, S.y - (s?.up ?? 0), SKULL_W * (s?.s ?? 0), SKULL_H * (s?.s ?? 0), 0, s && { alpha: s.alpha, flash: s.flash, er: s.er, in: 0 });
  });
  live.add(play);
  if (o.lives && at) moveCard(at.el, gives(), LIVES_MS, rate * Math.max(0.01, pixiFx.getTimeScale()));
}

/** End every one now: a seek, a Skip's fade, the hard stop. */
export function clearEchoSkulls(): void { for (const p of [...live]) p.end(); }
pixiFx.echoSkull = { play: playEchoSkull, clear: clearEchoSkulls };

let warmed = false;
/** WARM-UP, once at boot: the skull painted and on the GPU, the shaders compiled and one surface built before the first Echo. */
export function warmEchoSkull(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): EchoStage => { if (pool.length === 0) pool.push(new EchoStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); s.card.link(renderer); return; }
      s.fire.over.link(renderer); s.skull.link(renderer);
      upload(renderer, skullPicture());
    }, 0);
  });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __echoSkullsLive: echoSkullsLive, __echoSkull: playEchoSkull });
}
