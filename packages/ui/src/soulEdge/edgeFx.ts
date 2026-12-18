/**
 * THE UNDEAD AURA'S SOUL EDGE, playing it (R-UNDEAD-SOUL-EDGE-01). Called whenever the run-wide Undead Aura rises, in the
 * Shop and in combat, for either side, with the Undead it reaches. The picture is `edgeDraw.ts`; the surface is the fel
 * fire's, burning soul teal.
 *
 * Every card asked for in the same task joins ONE play, so a whole board is two draw calls.
 */
import { pixiFx } from '../pixiFx';
import { SOUL } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { toScreen } from '../stage';
import { EDGE, EDGE_CARD_W, type Edged, drawEdge, edgeKick } from './edgeDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land. */
const MAX_SPEED = 8;
const POOL_WARM = 1;
const POOL_MAX = 3;
/** A second rise on the same card this soon after the last starts behind it instead of on top of it. */
const AGAIN_MS = 300;
const MAX_WAIT_MS = 900;

interface Play { stage: FireStage; t: number; scale: number; speed: number; cards: Array<Edged & { el: Element | null; hit: boolean }>; end: () => void }

const pool: FireStage[] = [];
const live = new Set<Play>();
let opening: Play | null = null;
export const edgesLive = (): number => live.size;

const KICK_MS = 330;
let frames: Keyframe[] | null = null;
const kickFrames = (): Keyframe[] => (frames ??= Array.from({ length: 31 }, (_, i) => ({ scale: i === 30 ? '1' : edgeKick((KICK_MS * i) / 30).toFixed(4) })));

function open(scale: number, speed: number): Play {
  if (opening && opening.speed === speed) return opening;
  const stage = pool.pop() ?? new FireStage(SOUL);
  stage.mount(scale);
  let done = false;
  const wall = setTimeout(() => play.end(), 4000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const play: Play = {
    stage, t: 0, scale, speed, cards: [],
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      if (opening === play) opening = null;
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * speed;
    const o = stage.over.buf, u = stage.under.buf;
    o.reset(); u.reset();
    let over = true;
    for (const c of play.cards) {
      if (play.t >= c.from + EDGE.end) continue;
      over = false;
      drawEdge(o, u, play.t, c);
      if (!c.hit && play.t >= c.from + EDGE.hit) { c.hit = true; moveCard(c.el, kickFrames(), KICK_MS, speed); }
    }
    if (over) { play.end(); return; }
    stage.over.commit(); stage.under.commit();
  });
  live.add(play);
  opening = play;
  queueMicrotask(() => { if (opening === play) opening = null; });
  return play;
}

/**
 * Where the card RESTS, in screen px, read once as the blades start. A minion just played is still sliding in from where
 * it was let go (a translate) and may be hover-enlarged (a scale), so its drawn box is not its slot: the blades went up
 * where the card had been dropped and the minion itself got none (owner 2026-12-18). The slot comes from layout
 * (`offset*`, which a transform does not move), and the card's own box is carried over by its place INSIDE the unit, which
 * a translate and a scale leave unchanged. With no transform (combat, a card at rest) this is the plain rect.
 */
export function settledRect(unit: Element, card: Element): { left: number; top: number; width: number; height: number } {
  const c = card.getBoundingClientRect(), u = unit as HTMLElement, parent = u.offsetParent as HTMLElement | null;
  if (typeof getComputedStyle !== 'function' || !parent) return c;
  const t = getComputedStyle(u).transform;
  if (t === 'none' || t === '') return c;
  const live = u.getBoundingClientRect(), p = parent.getBoundingClientRect();
  if (live.width <= 0 || live.height <= 0) return c;
  const w = toScreen(u.offsetWidth), h = toScreen(u.offsetHeight), left = p.left + toScreen(u.offsetLeft), top = p.top + toScreen(u.offsetTop);
  const kx = w / live.width, ky = h / live.height;
  return { left: left + (c.left - live.left) * kx, top: top + (c.top - live.top) * ky, width: c.width * kx, height: c.height * ky };
}

/**
 * Draw the blades on one Undead. `el` = its card on screen. Returns how long from now its number goes up (ms, at this
 * speed), or -1 when nothing is drawn.
 */
export function soulEdge(el: Element, speed = 1): number {
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  if (pixiFx.renderer === null || rate > MAX_SPEED) return -1;
  const card = el.querySelector('.card') ?? el, r = settledRect(el, card);
  if (r.width <= 0) return -1;
  const play = open(r.width / EDGE_CARD_W, rate), x = (r.left + r.width / 2) / play.scale, y = (r.top + r.height / 2) / play.scale;
  let from = play.t;
  for (const c of play.cards) if (Math.abs(c.x - x) < 8 && Math.abs(c.y - y) < 8) from = Math.max(from, c.from + AGAIN_MS);
  if (from - play.t > MAX_WAIT_MS) return -1;
  play.cards.push({ x, y, from, seed: play.cards.length, el: card, hit: false });
  return (from - play.t + EDGE.hit) / rate;
}

/** The blades on every card in `els` at once (one play). Returns how many were drawn. */
export function soulEdges(els: Iterable<Element | null | undefined>, speed = 1): number {
  let n = 0;
  for (const el of els) if (el && soulEdge(el, speed) >= 0) n++;
  return n;
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearEdges(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot: the pool is built and the teal shader compiled before the first Undead Aura. */
export function warmEdge(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  setTimeout(() => { if (pool.length < POOL_WARM) pool.push(new FireStage(SOUL)); }, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) pool.push(new FireStage(SOUL));
      pool[0]![slot === 'under' ? 'under' : 'over'].link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearEdges); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __soulLive?: () => number }).__soulLive = edgesLive;
}
