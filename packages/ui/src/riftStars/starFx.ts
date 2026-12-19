/**
 * WAKING RIFT'S STARFALL, playing it (R-WAKING-RIFT-STARFALL-01). Playing the `waking-rift-fx` def is the one call every
 * phase makes for a Waking Rift cast (the player's, a rune's, a minion's, End of Turn, either side in combat), and it hands
 * the play here. The picture is `starDraw.ts`; the surface is the fel fire's, burning rift blue to gold.
 *
 * Every cast asked for in the same task joins ONE play, so a whole board is two draw calls.
 */
import { pixiFx } from '../pixiFx';
import { RIFT } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { STAR, STAR_CARD_W, type StarCast, drawStars, starEnd, starKick, starLandsAt } from './starDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land. */
const MAX_SPEED = 8;
const POOL_WARM = 1;
const POOL_MAX = 3;
/** A second cast in the same moment follows the first by this much. */
const AGAIN_MS = 2 * STAR.again;
/** A cast that would wait longer than this is not drawn: the numbers have moved on by then. */
const MAX_WAIT_MS = 1300;

interface Cast extends StarCast { els: Array<Element | null>; hits: number }
interface Play { stage: FireStage; t: number; scale: number; speed: number; casts: Cast[]; end: () => void }

const pool: FireStage[] = [];
const live = new Set<Play>();
/** The play taking requests right now: closed as soon as the task that opened it is over. */
let opening: Play | null = null;
export const starsLive = (): number => live.size;

const KICK_MS = 300;
let frames: Keyframe[] | null = null;
const kickFrames = (): Keyframe[] => (frames ??= Array.from({ length: 31 }, (_, i) => ({ scale: i === 30 ? '1' : starKick((KICK_MS * i) / 30).toFixed(4) })));

function open(scale: number, speed: number): Play {
  if (opening && opening.speed === speed) return opening;
  const stage = pool.pop() ?? new FireStage(RIFT);
  stage.mount(scale);
  let done = false;
  const wall = setTimeout(() => play.end(), 5000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const play: Play = {
    stage, t: 0, scale, speed, casts: [],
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
    for (const c of play.casts) {
      const n = c.targets.length;
      if (play.t >= c.from + starEnd(n)) continue;
      over = false;
      drawStars(o, u, play.t, c);
      // Each landing presses its card: blue down the row, then gold down the row.
      while (c.hits < 2 * n && play.t >= c.from + starLandsAt(c.hits % n, c.hits < n ? 0 : 1)) { moveCard(c.els[c.hits % n] ?? null, kickFrames(), KICK_MS, speed); c.hits++; }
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
 * Drop one cast of stars on `minions` (each one's unit element, in row order). Returns a cancel, or null when nothing can
 * be drawn.
 */
export function dropStars(minions: readonly Element[], speed = 1): (() => void) | null {
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  if (pixiFx.renderer === null || rate > MAX_SPEED || minions.length === 0) return null;
  const cards = minions.map((el) => el.querySelector('.card') ?? el);
  const rects = cards.map((c) => c.getBoundingClientRect());
  const play = open((rects[0]!.width || 120) / STAR_CARD_W, rate), s = play.scale;
  let from = play.t;
  for (const c of play.casts) from = Math.max(from, c.from + AGAIN_MS);
  if (from - play.t > MAX_WAIT_MS) return () => {};
  const cast: Cast = { from, els: cards, hits: 0, targets: rects.map((r) => ({ x: (r.left + r.width / 2) / s, y: (r.top + r.height / 2) / s })) };
  play.casts.push(cast);
  return () => { play.casts = play.casts.filter((o) => o !== cast); };
}

/** End every cast now: a seek, a reset, the hard stop. */
export function clearStars(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot: the pool is built and the rift shader compiled before the first Waking Rift. */
export function warmStars(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const build = (): void => {
    if (pool.length < POOL_WARM) pool.push(new FireStage(RIFT));
    if (pool.length < POOL_WARM) setTimeout(build, 0);
  };
  setTimeout(build, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) pool.push(new FireStage(RIFT));
      pool[0]![slot === 'under' ? 'under' : 'over'].link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearStars); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __starsLive?: () => number }).__starsLive = starsLive;
}
