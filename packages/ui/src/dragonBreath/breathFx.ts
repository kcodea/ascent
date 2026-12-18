/**
 * DRAGONFLAME'S BREATH, playing it (R-DRAGONFLAME-BREATH-01). Playing the `dragonflame` def is the one call every phase makes
 * for a Dragonflame buff (the player's cast, a rune's, a minion's, End of Turn, either side in combat), and it hands the
 * play here. The picture is `breathDraw.ts`; the surface is the fel fire's, burning white gold.
 *
 * Every breath asked for in the same task joins ONE play, so a whole board is two draw calls.
 */
import { pixiFx } from '../pixiFx';
import { WHITE_GOLD } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { BREATH, BREATH_CARD_W, type Breath, breathKick, drawBreath } from './breathDraw';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land. */
const MAX_SPEED = 8;
const POOL_WARM = 2;
const POOL_MAX = 4;
/** A minion with this much breath still waiting on it takes no more: the numbers have moved on by then. */
const MAX_WAIT_MS = 560;

interface Play { stage: FireStage; t: number; scale: number; speed: number; breaths: Array<Breath & { el: Element | null; hit: boolean }>; end: () => void }

const pool: FireStage[] = [];
const live = new Set<Play>();
/** The play taking requests right now: closed as soon as the task that opened it is over. */
let opening: Play | null = null;
export const breathsLive = (): number => live.size;

const KICK_MS = 330;
let frames: Keyframe[] | null = null;
const kickFrames = (): Keyframe[] => (frames ??= Array.from({ length: 31 }, (_, i) => ({ scale: i === 30 ? '1' : breathKick((KICK_MS * i) / 30).toFixed(4) })));

function open(scale: number, speed: number): Play {
  if (opening && opening.speed === speed) return opening;
  const stage = pool.pop() ?? new FireStage(WHITE_GOLD);
  stage.mount(scale);
  let done = false;
  const wall = setTimeout(() => play.end(), 4000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const play: Play = {
    stage, t: 0, scale, speed, breaths: [],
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
    for (const b of play.breaths) {
      if (play.t >= b.from + BREATH.end) continue;
      over = false;
      drawBreath(o, u, play.t, b);
      if (!b.hit && play.t >= b.from + BREATH.land) { b.hit = true; moveCard(b.el, kickFrames(), KICK_MS, speed); }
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
 * Breathe on one minion. `at` = its resting middle on screen, `el` = its card (null: draw at the usual size). Two breaths
 * on one minion in the same moment follow each other. Returns a cancel, or null when nothing can be drawn.
 */
export function breathe(at: { x: number; y: number }, el: Element | null, dir: 1 | -1, speed = 1): (() => void) | null {
  const rate = Number.isFinite(speed) && speed > 0 ? speed : 1;
  if (pixiFx.renderer === null || rate > MAX_SPEED) return null;
  const card = el ? el.querySelector('.card') ?? el : null, w = card?.getBoundingClientRect().width || 120;
  const play = open(w / BREATH_CARD_W, rate), x = at.x / play.scale, y = at.y / play.scale;
  let from = play.t;
  for (const b of play.breaths) if (Math.abs(b.x - x) < 8 && Math.abs(b.y - y) < 8) from = Math.max(from, b.from + BREATH.again);
  if (from - play.t > MAX_WAIT_MS) return () => {};
  const b = { x, y, dir, from, seed: play.breaths.length, el: card, hit: false };
  play.breaths.push(b);
  return () => { play.breaths = play.breaths.filter((o) => o !== b); };
}

/** End every breath now: a seek, a reset, the hard stop. */
export function clearBreaths(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot: the pool is built and the white gold shader compiled before the first Dragonflame. */
export function warmBreath(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const build = (): void => {
    if (pool.length < POOL_WARM) pool.push(new FireStage(WHITE_GOLD));
    if (pool.length < POOL_WARM) setTimeout(build, 0);
  };
  setTimeout(build, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) pool.push(new FireStage(WHITE_GOLD));
      pool[0]![slot === 'under' ? 'under' : 'over'].link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearBreaths); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __breathLive?: () => number }).__breathLive = breathsLive;
}
