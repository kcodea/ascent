/**
 * REINFORCING ALE, "FIST ON THE TABLE", playing it (R-FX-REINFORCING-ALE-01), whoever casts it and in every phase. The picture is
 * `fistDraw.ts`, the cards on their way to the hand `handFlight.ts`, the times and who got what `fistPlan.ts`. It adds no time to anything
 * and blocks nothing: the card is already yours. Its sound is untouched: the cast sound rings where it always did.
 *
 * A cast is told twice, in either order: what it gave (`expectCard`, from the hand) and where it was cast (`slam`). Whatever a card was
 * told, it shows itself if nobody comes for it.
 *
 * PERF: all casts share ONE scene, so any number at once is four draw calls. It is built, linked and its picture sent to the GPU at boot.
 */
import { SignMesh, signSheet } from '../aleSigns/signMesh';
import { FireStage } from '../felFire/fireStage';
import { shopInputRapid } from '../fx/actionPressure';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { frameBox } from '../shardStream/cardCut';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { toScreen, xToScreen, yToScreen } from '../stage';
import { drawFist, drawJump, FIST_FUEL, FIST_RAMP } from './fistDraw';
import { FIST, fistEnd } from './fistPlan';
import fistUrl from './fist.webp';
import { finish, finishAll, fly, holdCard, prepare } from './handFlight';

/** The gauntlet off the Ale's own mug, as a crystal sign. */
const GAUNTLET = signSheet(fistUrl, ['fist']);
/** Sketch units: a minion is this wide. */
const UNIT = 190;
/** A minion's width on the stage, for a cast with none on screen to measure. */
const CARD_PX = 185;
/** More casts than this at once and the oldest makes room: the newest is the one being watched. */
const LIVE_MAX = 6;
/** Two casts from one spot in one moment: the second follows by this much, so both can be seen. */
const AGAIN_MS = 170;
/** Two cards from one cast stand this far apart. */
const APART = 84;

export interface Spot { x: number; y: number }
export interface FistOpts {
  speed?: number;
  /** Start this long from now (real ms). */
  delayMs?: number;
  /** The cast was the opponent's: its cards go to their hand, face down. */
  foe?: boolean;
}
interface Cast { from: number; rate: number; x: number; y: number; seed: number; keys: readonly string[]; foe: boolean; ready: number; wall: ReturnType<typeof setTimeout> }
interface Scene { stage: FireStage; air: SignMesh; table: SignMesh }

let scene: Scene | null = null, stop: (() => void) | null = null, clock = 0, scale = 1;
const live: Cast[] = [];
export const fistsLive = (): number => live.length;

function build(): Scene {
  const stage = new FireStage(FIST_FUEL), air = new SignMesh(FIST_RAMP, GAUNTLET), table = new SignMesh(FIST_RAMP, GAUNTLET);
  stage.overBox.addChild(air.mesh); stage.underBox.addChild(table.mesh);
  return { stage, air, table };
}

/** Can it be drawn now? No (a Skip, reduced motion, no canvas, no picture yet): the Ale's plain look stands in, and its card forms in the
 *  hand as any other does. */
export const canFist = (speed = 1): boolean => GAUNTLET.source !== null && canSpellEdge(speed);

/** This card of the hand came from an Ale: keep it out of sight until it jumps up. False when it simply arrives. */
export function expectCard(key: string, el: HTMLElement, speed = 1): boolean {
  for (const c of live) if (c.keys.indexOf(key) >= 0 && c.keys.indexOf(key) < c.ready) return false; // it came too late to fly
  return canFist(speed) && holdCard(key, el, speed);
}
/** End of Turn, where a card in the hand has no name of its own: these are the next ones to come, in order… */
const owed: string[] = [];
export function oweCards(keys: readonly string[]): void { if (canFist()) owed.push(...keys); }
/** …and this is one of them (or not: any other card has its own arrival). `cardId`: what it is. */
export function claimCard(cardId: string, el: HTMLElement): boolean {
  const i = owed.findIndex((k) => k.endsWith(`:${cardId}`));
  return i >= 0 && expectCard(owed.splice(i, 1)[0]!, el);
}

/** How wide a minion is on screen now. */
function minionPx(): number {
  const el = document.querySelector('[data-zone="warband"] .row .card[data-uid], [data-zone="tavern"] .row .card[data-uid]:not(.spellcard):not(.rubycard)'), f = el && frameBox(el);
  return f && f.w > 0 ? f.w : toScreen(CARD_PX);
}
function drop(c: Cast): void {
  clearTimeout(c.wall);
  const i = live.indexOf(c);
  if (i >= 0) live.splice(i, 1);
  for (const k of c.keys) finish(k);
}
function close(): void {
  stop?.(); stop = null;
  scene?.air.clear(); scene?.table.clear(); scene?.stage.unmount();
}

function step(dt: number): void {
  if (!scene) return;
  clock += dt / Math.max(0.01, pixiFx.getTimeScale()); // real ms: each cast has its own pace
  const { stage, air, table } = scene, over = stage.over.buf, under = stage.under.buf;
  over.reset(); under.reset(); air.buf.reset(); table.buf.reset();
  for (const c of [...live]) {
    const t = (clock - c.from) * c.rate;
    if (t >= fistEnd(c.keys.length)) { drop(c); continue; }
    if (t < 0) continue;
    drawFist(air.buf, table.buf, under, t, c.x / scale, c.y / scale, c.seed, LITE_ART);
    // Its cards are copied while the fist swings, one a frame, so that nothing is made on the frame it lands.
    if (c.ready < c.keys.length && t > FIST.up) { const k = c.ready; if (prepare(c.keys[k]!, { x: c.x + offset(c, k), y: c.y, minion: UNIT * scale, foe: c.foe }) || t > FIST.pop) c.ready += 1; }
    for (let k = 0; k < c.keys.length; k++) {
      const b = t - FIST.pop - FIST.next * k;
      if (b < 0) continue;
      const p = fly(c.keys[k]!, b);
      if (p && b < FIST.full + FIST.hold) drawJump(over, b, xToScreen(p.x) / scale, yToScreen(p.y) / scale, 95 * p.scale);
    }
  }
  if (live.length === 0) { close(); return; }
  stage.over.commit(); stage.under.commit(); air.commit(); table.commit();
}
const offset = (c: Cast, k: number): number => (k - (c.keys.length - 1) / 2) * 2 * APART * scale;

/**
 * One cast of a Reinforcing Ale at `at` (screen px), which gave the cards `keys`. Returns how long until the last one is in the hand (real
 * ms), or null when it cannot be drawn: then every card it gave is simply there and the caller plays the plain cast.
 */
export function slam(at: Spot, keys: readonly string[], o: FistOpts = {}): number | null {
  const speed = o.speed !== undefined && o.speed > 0 ? o.speed : 1;
  if (!canFist(speed)) {
    void GAUNTLET.load();
    for (const k of keys) finish(k);
    return null;
  }
  scene ??= build();
  if (!stop) {
    scale = minionPx() / UNIT;
    scene.stage.mount(scale);
    clock = 0;
    stop = pixiFx.addUpdater(step);
  }
  while (live.length >= LIVE_MAX) drop(live[0]!);
  let from = clock + Math.max(0, o.delayMs ?? 0);
  for (const c of live) if (Math.abs(c.x - at.x) < 8 && Math.abs(c.y - at.y) < 8) from = Math.max(from, c.from + AGAIN_MS / c.rate);
  const wait = from - clock, all = fistEnd(keys.length) / speed;
  // Under rapid input the cards are already there: only the fist plays.
  const mine = shopInputRapid() && keys.some((k) => k.startsWith('shop:')) ? (keys.forEach(finish), []) : keys;
  const cast: Cast = { from, rate: speed, x: at.x, y: at.y, seed: live.length % 5, keys: mine, foe: o.foe === true, ready: 0, wall: setTimeout(() => { drop(cast); if (live.length === 0) close(); }, wait + all + 1500) }; // a hidden tab stops the frame clock
  live.push(cast);
  return mine.length > 0 ? wait + (FIST.pop + FIST.next * (mine.length - 1) + FIST.land) / speed : 0;
}

/** End every cast now, every card in sight: a seek, a reset, a new phase, the hard stop. */
export function clearFists(): void {
  for (const c of [...live]) drop(c);
  close();
  owed.length = 0;
  finishAll();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the scene built, its shaders linked and the gauntlet on the GPU before the first Reinforcing Ale. */
export function warmFist(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      scene ??= build();
      if (slot === 'under') { scene.stage.under.link(renderer); scene.table.link(renderer); } else { scene.stage.over.link(renderer); scene.air.link(renderer); }
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearFists); });
}

// DEV / perf bench: how many casts are on screen, and where each is. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __fistT: () => live.map((c) => Math.round((clock - c.from) * c.rate)), __fistAt: (x: number, y: number) => slam({ x, y }, []) });
}
