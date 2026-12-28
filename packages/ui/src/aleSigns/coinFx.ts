/**
 * GOLDEN ALE, "THE SIGN PAYS OUT", playing it (R-FX-GOLDEN-ALE-01), whoever casts it and in every phase. The picture is `coinDraw.ts`, the
 * signs `signMesh.ts`, the number on the counter `goldHold.ts`. It adds no time to anything and blocks nothing: the Gold is already yours.
 *
 * Every play of the spell's own row (`coin-ale`) comes here through `playDef`, the one call the player's cast, an Equipment's, a rune's, a
 * minion's, an End of Turn cast and a fight's all make. Its sound is untouched: the cast sound rings where it always did.
 *
 * PERF: all casts share ONE scene, so any number at once is two draw calls. It is built, linked and its picture sent to the GPU at boot.
 */
import { CARD_INDEX } from '@game/content';
import { isCardOrFork } from '@game/core';
import { FireStage } from '../felFire/fireStage';
import { shopInputRapid } from '../fx/actionPressure';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { toScreen } from '../stage';
import { COIN_FUEL, COIN_RAMP, type CoinCast, coinEnd, coinHits, coinsFor, coinWorth, counterKick, drawCoins } from './coinDraw';
import { dropGoldHold, landGold } from './goldHold';
import { loadSigns, SignMesh, signsReady } from './signMesh';

/** Sketch units: a minion is this wide. */
const UNIT = 190;
/** A minion's width on the stage, for a cast with none on screen to measure. */
const CARD_PX = 150;
/** More casts than this at once and the oldest makes room: the newest is the one being watched. */
const LIVE_MAX = 6;
/** Two casts from one spot in one moment: the second follows by this much, so both can be seen. */
const AGAIN_MS = 140;
/** While the player is acting three times a second an effect keeps up with them. */
const RAPID_RATE = 1.5;

/** Golden Ale, or its Season 1 fork. */
export const isGoldenAle = (spellId: string | null | undefined): boolean => isCardOrFork(spellId, 'wo_mine');
/** The Gold printed on it. */
export function printedGold(spellId: string | null | undefined): number {
  const n = Number(CARD_INDEX[spellId ?? '']?.effects.find((e) => e.do === 'gainEmbers')?.params?.amount);
  return Number.isFinite(n) ? n : 2;
}

/** What one play pays: its Gold (one coin each), whether an opponent cast it (their coins never fly to your counter), and whether the
 *  counter is holding this Gold back until the coins land (`goldHold.ts`). */
export interface CoinPay { gold: number; theirs?: boolean; held?: boolean }

interface Cast { from: number; rate: number; c: CoinCast; hits: number[]; worth: number[]; landed: number; held: boolean }
interface Scene { stage: FireStage; signs: SignMesh }
let scene: Scene | null = null, stop: (() => void) | null = null, clock = 0, scale = 1;
const live: Cast[] = [];
export const coinsLive = (): number => live.length;

function build(): Scene {
  const stage = new FireStage(COIN_FUEL, 2600), signs = new SignMesh(COIN_RAMP);
  stage.overBox.addChild(signs.mesh);
  return { stage, signs };
}

/** Can it be drawn now? No (a Skip, reduced motion, no canvas, no picture yet): the plain cast stands in. */
export const canCoins = (speed = 1): boolean => signsReady() && canSpellEdge(speed);

const KICK_MS = 520;
let kick: Animation | null = null, seat = { s: 1, w: 0, h: 0 };
/** The counter jumps as a coin lands. It hangs from its corner, so it is moved as well as scaled to grow from its middle. Its glass blur
 *  is off while it moves: animated for the first time it stalled one frame for 90 ms, and under 92% gold nobody can see it. */
function jump(el: HTMLElement, rate: number): void {
  try {
    if (!kick) { const m = new DOMMatrixReadOnly(getComputedStyle(el).transform); seat = { s: Math.hypot(m.a, m.b) || 1, w: el.offsetWidth / 2, h: el.offsetHeight / 2 }; }
    const { s, w, h } = seat;
    const frames = Array.from({ length: 27 }, (_, i): Keyframe => { const k = i === 26 ? 1 : counterKick((KICK_MS * i) / 26), d = s * (k - 1); return { transform: `translate(${(d * w).toFixed(2)}px, ${(d * h).toFixed(2)}px) scale(${(s * k).toFixed(4)})` }; });
    const glass = (v: string): void => { el.style.setProperty('backdrop-filter', v); el.style.setProperty('-webkit-backdrop-filter', v); };
    kick?.cancel();
    glass('none');
    const a = el.animate(frames, { duration: KICK_MS / rate, easing: 'linear' });
    kick = a;
    a.onfinish = () => { if (kick === a) { kick = null; glass(''); } };
  } catch { /* no Web Animations: the light still lands */ }
}

const counter = (): HTMLElement | null => document.querySelector<HTMLElement>('.goldpill');
/** The counter's middle and half width on screen, or null when it cannot be seen. */
function counterAt(): { x: number; y: number; r: number } | null {
  const r = counter()?.getBoundingClientRect();
  if (!r || r.width === 0) return null;
  const x = r.left + r.width / 2, y = r.top + r.height / 2;
  return x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight ? null : { x, y, r: r.width / 2 };
}

/** Whatever a cast still had in the air is on the counter now. */
function settle(k: Cast): void { while (k.landed < k.worth.length) { const n = k.worth[k.landed++]!; if (k.held) landGold(n); } }
function close(): void {
  stop?.(); stop = null;
  scene?.signs.clear(); scene?.stage.unmount();
}

function step(dt: number): void {
  if (!scene) return;
  clock += dt;
  const under = scene.stage.under.buf, signs = scene.signs.buf;
  under.reset(); signs.reset();
  for (let i = live.length - 1; i >= 0; i--) {
    const k = live[i]!, t = (clock - k.from) * k.rate;
    if (t >= coinEnd(k.c)) { settle(k); live.splice(i, 1); }
  }
  for (const k of live) {
    const t = (clock - k.from) * k.rate;
    let hit = false;
    while (k.landed < k.hits.length && t >= k.hits[k.landed]!) { if (k.held) landGold(k.worth[k.landed]!); k.landed += 1; hit = true; }
    if (hit) { const el = counter(); if (el) jump(el, k.rate); }
    drawCoins(signs, under, t, k.c, LITE_ART);
  }
  if (live.length === 0) { close(); return; }
  scene.stage.under.commit(); scene.signs.commit();
}

/**
 * One cast of a Golden Ale at `at` (screen px). Returns a cancel, or null when it cannot be drawn: the caller plays the plain cast, and any
 * Gold the counter held for it is shown at once.
 */
export function payCoins(at: { x: number; y: number }, pay: CoinPay, speed = 1): (() => void) | null {
  if (!canCoins(speed)) {
    if (!signsReady()) void loadSigns();
    if (pay.held) landGold(pay.gold);
    return null;
  }
  scene ??= build();
  if (!stop) {
    const w = document.querySelector('[data-zone="warband"] .row .card[data-uid], [data-zone="tavern"] .row .card[data-uid]')?.getBoundingClientRect().width;
    scale = (w || toScreen(CARD_PX)) / UNIT;
    scene.stage.mount(scale);
    clock = 0;
    stop = pixiFx.addUpdater(step);
  }
  while (live.length >= LIVE_MAX) settle(live.shift()!);
  const n = coinsFor(pay.gold), to = n > 0 && !pay.theirs ? counterAt() : null, x = at.x / scale, y = at.y / scale;
  let from = clock;
  for (const k of live) if (Math.abs(k.c.x - x) < 8 && Math.abs(k.c.y - y) < 8) from = Math.max(from, k.from + AGAIN_MS);
  const cast: Cast = {
    from, rate: speed * (shopInputRapid() ? RAPID_RATE : 1), landed: 0, held: pay.held === true, hits: to ? coinHits(n) : [], worth: to ? coinWorth(pay.gold, n) : [],
    c: { x, y, n, to: to && { x: to.x / scale, y: to.y / scale }, rx: to ? to.r / scale : 0, seed: live.length % 5 },
  };
  if (!to && pay.held) landGold(pay.gold);
  live.push(cast);
  return () => { const i = live.indexOf(cast); if (i >= 0) { settle(cast); live.splice(i, 1); if (live.length === 0) close(); } };
}

/** End every cast now: a seek, a reset, the hard stop. The counter shows the truth. */
export function clearCoins(): void {
  live.length = 0;
  close();
  dropGoldHold();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the scene built, its shaders linked and the signs on the GPU before the first Golden Ale. */
export function warmCoins(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      scene ??= build();
      if (slot === 'under') scene.stage.under.link(renderer); else scene.signs.link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearCoins); });
}

// DEV / perf bench: how many casts are on screen, and where each is. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __coinT?: () => number[] }).__coinT = () => live.map((k) => Math.round((clock - k.from) * k.rate));
}
