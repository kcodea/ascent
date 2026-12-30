/**
 * THE GOLD COUNTER'S FOUNTAIN, playing it (R-FX-GOLD-FOUNTAIN-01): every burst of coins out of the Gold counter. The picture is
 * `fountainDraw.ts`. It adds no time to anything, holds no number back and blocks nothing.
 *
 * Coins on their way up are behind the counter. The counter is part of the page and the effects are one canvas over it, so they are cut
 * out along its edge (one stencil), not drawn on the canvas below: that one is under the End Turn gem and the players' rail too.
 *
 * PERF: one scene for every play. The coins are sprites off one sheet, so any number is one draw call a layer; nothing is made while it plays.
 */
import { Container, Graphics, ImageSource, Rectangle, Sprite, Texture } from 'pixi.js';
import { goldCounter, jumpCounter } from '../aleSigns/counterJump';
import { FireStage } from '../felFire/fireStage';
import { shopInputRapid } from '../fx/actionPressure';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { stageScale } from '../stage';
import coinUrl from './coin.webp';
import { type Coin, type CoinPose, coinAt, COUNTER_R, drawGlint, drawLight, FOUNTAIN_FUEL, FOUNTAIN_KICK_MS, FOUNTAIN_MAX, fountainEnd, fountainKick, FRAMES, numberKick, throwCoins } from './fountainDraw';

/** Sales closer together than this many at once: the oldest makes room. */
const LIVE_MAX = 5;
/** While the player is acting three times a second the coins keep up with them. */
const RAPID_RATE = 1.5;
/** One picture on the sheet, and how much wider it is than the coin in it. */
const CELL = 128, COLS = 8, ROOM = 1.14;

/** `spot`: no counter to leap out of, so it plays all in front, this far from the scene's middle. */
interface Play { from: number; rate: number; coins: Coin[]; end: number; spot: { x: number; y: number } | null }
interface Scene { stage: FireStage; back: Container; front: Container; cut: Graphics; sprites: Sprite[] }
let scene: Scene | null = null, sheet: Texture[] | null = null, loading: Promise<void> | null = null, stop: (() => void) | null = null, clock = 0, seed = 0;
const live: Play[] = [];
export const fountainsLive = (): number => live.length;

/** The coin's picture, once. The next sale tries again if it did not come. */
const loadSheet = (): Promise<void> => (loading ??= (async () => {
  try {
    const img = new Image(); img.decoding = 'async'; img.src = coinUrl; await img.decode();
    const source = new ImageSource({ resource: img, autoGenerateMipmaps: true, scaleMode: 'linear', mipmapFilter: 'linear', autoGarbageCollect: false });
    sheet = Array.from({ length: FRAMES }, (_, i) => new Texture({ source, frame: new Rectangle((i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL) }));
  } catch { loading = null; }
})());

function build(): Scene {
  const stage = new FireStage(FOUNTAIN_FUEL, 40), back = new Container(), front = new Container(), cut = new Graphics().circle(0, 0, COUNTER_R).fill(0xffffff);
  stage.overBox.addChildAt(back, 0); stage.overBox.addChildAt(front, 1); stage.overBox.addChild(cut);
  back.setMask({ mask: cut, inverse: true });
  const sprites = Array.from({ length: LIVE_MAX * FOUNTAIN_MAX }, () => { const s = new Sprite(Texture.EMPTY); s.anchor.set(0.5); s.visible = false; return s; });
  front.addChild(...sprites);
  return { stage, back, front, cut, sprites };
}

/** On the page while coins fly over a menu: it lifts the effects canvas over the title screen (styles.css). */
const OVER_MENU = 'coins-over-menu';
const POSE: CoinPose = { x: 0, y: 0, r: 0, rot: 0, frame: 0, front: false, glint: 0 };
let used = 0;
function close(): void {
  stop?.(); stop = null;
  document.body?.classList.remove(OVER_MENU);
  if (!scene) return;
  for (let i = 0; i < used; i++) scene.sprites[i]!.visible = false;
  used = 0;
  scene.stage.unmount();
}
function step(dt: number): void {
  if (!scene || !sheet) return;
  clock += dt;
  for (let i = live.length - 1; i >= 0; i--) if ((clock - live[i]!.from) * live[i]!.rate >= live[i]!.end) live.splice(i, 1);
  if (live.length === 0) { close(); return; }
  const { stage, back, front, cut, sprites } = scene, over = stage.over.buf, under = stage.under.buf;
  over.reset(); under.reset();
  let n = 0;
  for (const p of live) {
    const t = (clock - p.from) * p.rate;
    const { spot } = p;
    if (spot) drawLight(over, over, t, LITE_ART, spot.x, spot.y + COUNTER_R); else drawLight(over, under, t, LITE_ART);
    for (const c of p.coins) {
      if (!coinAt(c, t, POSE)) continue;
      const s = sprites[n++]!, home = spot || POSE.front ? front : back;
      if (spot) { POSE.x += spot.x; POSE.y += spot.y; }
      if (s.parent !== home) home.addChild(s);
      s.texture = sheet[POSE.frame]!; s.visible = true;
      s.position.set(POSE.x, POSE.y); s.rotation = POSE.rot; s.scale.set((POSE.r * 2 * ROOM) / CELL);
      drawGlint(over, POSE);
    }
  }
  for (let i = n; i < used; i++) sprites[i]!.visible = false;
  used = n;
  const last = live[live.length - 1]!;
  cut.scale.set(fountainKick((clock - last.from) * last.rate));
  stage.over.commit(); stage.under.commit();
}

/** The number on the counter pops with it. */
let pop: Animation | null = null;
function popNumber(el: HTMLElement, rate: number): void {
  const v = el.querySelector<HTMLElement>('.goldpill-v');
  if (!v || typeof v.animate !== 'function') return;
  pop?.cancel();
  pop = v.animate(Array.from({ length: 27 }, (_, i): Keyframe => ({ transform: `scale(${(i === 26 ? 1 : numberKick((FOUNTAIN_KICK_MS * i) / 26)).toFixed(4)})` })), { duration: FOUNTAIN_KICK_MS / rate, easing: 'linear' });
}

/** Room for one more, on a scene that is running. */
function open(k: number): Scene {
  scene ??= build();
  if (!stop) { scene.stage.mount(k); clock = 0; stop = pixiFx.addUpdater(step); }
  while (live.length >= LIVE_MAX) live.shift();
  return scene;
}
function place({ stage }: Scene, k: number, x: number, y: number): void {
  for (const box of [stage.overBox, stage.underBox]) { box.scale.set(k); box.position.set(x, y); }
}
const drawable = (): boolean => { if (!canSpellEdge()) return false; if (!sheet) void loadSheet(); return !!sheet; };

/**
 * `gold` just came into the counter whose box on screen is `at`. False when it cannot be drawn (reduced motion, no canvas, no picture yet):
 * the caller plays the plain burst.
 */
export function playGoldFountain(at: { left: number; top: number; width: number; height: number }, gold: number): boolean {
  if (at.width <= 0 || !drawable()) return false;
  const k = at.width / (COUNTER_R * 2), y = at.top + at.height / 2, rate = shopInputRapid() ? RAPID_RATE : 1;
  place(open(k), k, at.left + at.width / 2, y);
  const coins = throwCoins(gold, seed++ % 7);
  live.push({ from: clock, rate, coins, end: fountainEnd(coins, (window.innerHeight - y) / k), spot: null });
  const el = goldCounter();
  if (el) { jumpCounter(el, fountainKick, FOUNTAIN_KICK_MS, rate); popNumber(el, rate); }
  return true;
}

/** The same burst where there is no counter: a card sold from its seat in a Versus room (R-VERSUS-ROOM-SELL-01). `at`: a point on screen.
 *  False as above. */
export function playGoldFountainAt(at: { x: number; y: number }): boolean {
  if (!drawable()) return false;
  const k = stageScale(), fresh = live.length === 0, s = open(k);
  document.body.classList.add(OVER_MENU);
  if (fresh) place(s, k, at.x, at.y);
  const box = s.stage.overBox, coins = throwCoins(1, seed++ % 7);
  live.push({ from: clock, rate: 1, coins, end: fountainEnd(coins, (window.innerHeight - at.y) / k), spot: { x: (at.x - box.x) / k, y: (at.y - box.y) / k } });
  return true;
}

/** End every play now: a reset, the hard stop. */
export function clearFountains(): void { live.length = 0; close(); }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the scene built, its shaders linked and the coin on the GPU before the first sale. */
export function warmFountain(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const ready = loadSheet();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      scene ??= build();
      if (slot === 'under') { scene.stage.under.link(renderer); return; }
      scene.stage.over.link(renderer);
      void ready.then(() => { try { if (sheet) (renderer as unknown as { texture?: { initSource?: (x: unknown) => void } }).texture?.initSource?.(sheet[0]!.source); } catch { /* a lost context: the first draw uploads it */ } });
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearFountains); });
}

// DEV / perf bench: play one by hand, and how many are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window, { __fountain: (gold = 1) => { const r = goldCounter()?.getBoundingClientRect(); return !!r && playGoldFountain(r, gold); }, __fountainT: () => live.map((p) => Math.round((clock - p.from) * p.rate)) });
}
