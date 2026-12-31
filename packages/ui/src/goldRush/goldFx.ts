/**
 * TANKERCHIEF'S GOLD RUSH, playing it (R-TANKERCHIEF-GOLD-01, owner 2026-12-31: "I want a quick rush of gold from the bottom of his art to
 * the top of his art as the animation", then "I like gold light"). It replaces the stock self-buff rings for what he gives himself.
 *
 * The light lives INSIDE his card, in the art's own window: over the picture, under the frame, the badges and any Ward, cut to the oval
 * or the Taunt shield by the window itself, and it goes wherever the card goes. Nothing is drawn anywhere else.
 */
import { pixiFx } from '../pixiFx';
import { moveCard } from '../felFire/fireStage';
import { prefersReducedMotion } from '../heroAttack/easing';
import { sfx } from '../sfx';
import { heldFor, holdStat, replaceHold, scheduleFor, type StatDelta } from '../fx/statHold';
import { shopInputRapid } from '../fx/actionPressure';
import { addTop, GOLD, lightAt, rushAt, swellAt, topFor } from './goldTiming';
import { drawGold, goldTextures, H, W } from './goldDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land. */
const MAX_SPEED = 8;
const POOL_MAX = 4;

interface Play { card: Element; canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; t: number; tops: number[]; swelled: number; end: () => void }
const pool: HTMLCanvasElement[] = [];
const live = new Map<Element, Play>();
export const goldLive = (): number => live.size;

let swell: Keyframe[] | null = null;
const swellFrames = (): Keyframe[] => (swell ??= Array.from({ length: 31 }, (_, i) => ({ scale: i === 30 ? '1' : swellAt((GOLD.end * i) / 30).toFixed(4) })));

function makeCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  c.className = 'goldrush';
  // Its own box, whatever the card's frame does to a canvas in its art (`.art canvas`).
  c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;object-fit:fill;transform:none;pointer-events:none;will-change:opacity;opacity:0';
  c.setAttribute('aria-hidden', 'true');
  return c;
}

function open(card: Element, speed: number): Play | null {
  const art = card.querySelector('.archbox > .art'), canvas = pool.pop() ?? makeCanvas(), g = canvas.getContext('2d');
  if (!art || !g || !goldTextures()) return null;
  canvas.style.opacity = '0';
  art.appendChild(canvas);
  let done = false;
  const still = prefersReducedMotion(), rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const play: Play = {
    card, canvas, g, t: 0, tops: [], swelled: -1,
    end: () => {
      if (done) return;
      done = true;
      stop(); live.delete(card); canvas.remove();
      if (pool.length < POOL_MAX) pool.push(canvas);
    },
  };
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    const { u, over } = rushAt(play.tops, play.t);
    if (over || !canvas.isConnected) { play.end(); return; }
    // Asked for less movement: the light does not rush, it only glows once and goes.
    const a = still ? lightAt(u) * Math.min(1, Math.max(0, u) / GOLD.top) * 0.6 : lightAt(u);
    canvas.style.opacity = a.toFixed(3);
    if (a > 0) drawGold(g, still ? GOLD.top : u);
    const started = play.t - u;
    if (!still && u > 0 && Math.abs(started - play.swelled) > 1) { play.swelled = started; moveCard(card, swellFrames(), GOLD.end, speed); }
  });
  live.set(card, play);
  return play;
}

/**
 * Send the light up his art so that it is at the top `topIn` ms (wall) from now. `unit`: him on screen, his `.unit` or his card. A call
 * for less time than it needs starts it part way up, so it is never late. False when nothing is drawn (a Skip, no such card).
 */
export function goldRush(unit: Element | null | undefined, topIn: number, speed = 1): boolean {
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  const card = unit && (unit.matches('.card') ? unit : unit.querySelector('.card'));
  if (!card || pixiFx.renderer === null || rate > MAX_SPEED) return false;
  const play = live.get(card) ?? open(card, rate);
  if (!play) return false;
  const top = play.t + topIn * rate, tops = addTop(play.tops, top);
  if (tops.length > play.tops.length) { play.tops = tops; sfx.goldRush(topIn, rate); }
  return true;
}

// ───────────────────────────────────────────── the Shop and End of Turn ─────────────────────────────────────────────
const boardCard = (uid: string): Element | null => document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`);
/**
 * Outside a fight: he raised himself. `gain` is his whole gain when nothing else is bringing his number (null: something is). The light
 * reaches the top as the gains that set it off land on the others, or as his own does, and his number waits for it. Those holds are
 * placed in the same task as this call, in no fixed order, so they are read once it is over. False: nothing is drawn.
 */
export function shopGold(uid: string, gain: StatDelta | null, others: readonly string[], least = 0): boolean {
  if (typeof document === 'undefined' || pixiFx.renderer === null) return false;
  if (gain) holdStat(uid, gain, { origin: 'cue', startAt: topFor([least]) });
  queueMicrotask(() => {
    const land = (u: string): number => { const h = heldFor(u); return h && h.attack > 0 ? scheduleFor(u)?.startAt ?? 0 : 0; };
    const top = topFor([least, land(uid), ...others.map(land)]), held = heldFor(uid);
    if (held && !shopInputRapid() && scheduleFor(uid)?.startAt !== top) replaceHold(uid, held, { origin: 'cue', startAt: top });
    goldRush(boardCard(uid), top, 1);
  });
  return true;
}

/** End every rush now: a seek, a reset, the hard stop. */
export function clearGold(): void { for (const p of [...live.values()]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot: the light painted, one canvas made and the sounds decoded before the first one. */
export function warmGoldRush(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmGoldRush();
  setTimeout(() => { if (!goldTextures() || pool.length > 0) return; const c = makeCanvas(), g = c.getContext('2d'); if (g) drawGold(g, GOLD.top); pool.push(c); }, 0);
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearGold); });
}

// DEV / perf bench: how many are on screen, and a way to play one. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __goldLive: goldLive, __gold: goldRush });
}
