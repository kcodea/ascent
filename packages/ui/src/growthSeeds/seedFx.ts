/**
 * GROWTH'S SEEDS, playing it (R-GROWTH-SEEDS-01). Playing the `growth-effect` def is the one call every phase makes for a
 * Growth cast (the player's, a rune's, a minion's, End of Turn, either side in combat), and it hands the play here. The
 * picture is `seedDraw.ts`; the surface is the fel fire's, burning leaf green.
 *
 * Every cast asked for in the same task joins ONE play, so a whole board is two draw calls.
 */
import { pixiFx } from '../pixiFx';
import { LEAF } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { SEED, SEED_CARD_W, type SeedCast, drawSeeds, seedKick } from './seedDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land. */
const MAX_SPEED = 8;
const POOL_WARM = 2;
const POOL_MAX = 4;
/** A second cast from the same spot in the same moment follows the first by this much. */
const AGAIN_MS = SEED.again;
/** A cast that would wait longer than this is not drawn: the numbers have moved on by then. */
const MAX_WAIT_MS = 3 * SEED.again + 60;

interface Cast extends SeedCast { els: Array<Element | null>; hit: boolean }
interface Play { stage: FireStage; t: number; scale: number; speed: number; casts: Cast[]; end: () => void }

const pool: FireStage[] = [];
const live = new Set<Play>();
/** The play taking requests right now: closed as soon as the task that opened it is over. */
let opening: Play | null = null;
export const seedsLive = (): number => live.size;

const KICK_MS = 360;
let frames: Keyframe[] | null = null;
const kickFrames = (): Keyframe[] => (frames ??= Array.from({ length: 31 }, (_, i) => ({ scale: i === 30 ? '1' : seedKick((KICK_MS * i) / 30).toFixed(4) })));

function open(scale: number, speed: number): Play {
  if (opening && opening.speed === speed) return opening;
  const stage = pool.pop() ?? new FireStage(LEAF);
  stage.mount(scale);
  let done = false;
  const wall = setTimeout(() => play.end(), 4000 / Math.min(1, speed)); // a hidden tab stops the frame clock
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
      if (play.t >= c.from + SEED.end) continue;
      over = false;
      drawSeeds(o, u, play.t, c);
      if (!c.hit && play.t >= c.from + SEED.land) { c.hit = true; for (const el of c.els) moveCard(el, kickFrames(), KICK_MS, speed); }
    }
    if (over) { play.end(); return; }
    stage.over.commit(); stage.under.commit();
  });
  live.add(play);
  opening = play;
  queueMicrotask(() => { if (opening === play) opening = null; });
  return play;
}

/** The side of the table the seeds bow toward when their source sits on the row itself: -1 up the screen, +1 down, 0 = straight. */
export type SeedBow = -1 | 0 | 1;

/**
 * Throw one cast of seeds. `at` = where they leave from on screen, `minions` = every minion they land on (its unit element).
 * Returns a cancel, or null when nothing can be drawn.
 */
export function throwSeeds(at: { x: number; y: number }, minions: readonly Element[], bow: SeedBow, speed = 1): (() => void) | null {
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  if (pixiFx.renderer === null || rate > MAX_SPEED || minions.length === 0) return null;
  const cards = minions.map((el) => el.querySelector('.card') ?? el);
  const rects = cards.map((c) => c.getBoundingClientRect());
  const w = rects[0]!.width || 120;
  const play = open(w / SEED_CARD_W, rate), s = play.scale, x = at.x / s, y = at.y / s;
  let from = play.t;
  for (const c of play.casts) if (Math.abs(c.x - x) < 8 && Math.abs(c.y - y) < 8) from = Math.max(from, c.from + AGAIN_MS);
  if (from - play.t > MAX_WAIT_MS) return () => {};
  const cast: Cast = {
    x, y, from, seed: play.casts.length, bow: bow * 320, els: cards, hit: false,
    targets: rects.map((r) => ({ x: (r.left + r.width / 2) / s, y: (r.top + r.height / 2) / s })),
  };
  play.casts.push(cast);
  return () => { play.casts = play.casts.filter((o) => o !== cast); };
}

/** End every cast now: a seek, a reset, the hard stop. */
export function clearSeeds(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot: the pool is built and the leaf green shader compiled before the first Growth. */
export function warmSeeds(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const build = (): void => {
    if (pool.length < POOL_WARM) pool.push(new FireStage(LEAF));
    if (pool.length < POOL_WARM) setTimeout(build, 0);
  };
  setTimeout(build, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) pool.push(new FireStage(LEAF));
      pool[0]![slot === 'under' ? 'under' : 'over'].link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearSeeds); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __seedsLive?: () => number }).__seedsLive = seedsLive;
}
