/**
 * THE WICKED GRIN (R-IMP-GRIN-01, owner 2026-12-17): what an Imp buff looks like in the Shop, at End of Turn and in combat,
 * on both sides. It REPLACES the purple ribbon for these buffs. This file owns when it plays and what must be given back;
 * the picture is `grinDraw.ts`, the drawing surface is the fel fire's, burning purple.
 *
 * Callers ask for one Imp at a time (`grin`) and get back the ms, at 1x, until that Imp's number should go up. Everything
 * asked for in the same task joins ONE play, so a full board of Imps is two draw calls. An Imp buffed again while its face is
 * still up takes the new buff into that face (`grinStep`), so Impossible Todd never stacks faces on a card.
 */
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard, type RectLike } from '../felFire/fireStage';
import { IMP } from '../felFire/fireMesh';
import { drawFlare, drawGrin, GRIN, GRIN_CARD_W, grinEnd, grinPose, grinStep, type Grinner, type Pt } from './grinDraw';

/** Above this playback speed (a Skip) nothing is drawn; the number still lands on time. */
const MAX_SPEED = 8;
const POOL_WARM = 2;
const POOL_MAX = 4;

interface Play {
  stage: FireStage;
  t: number;
  scale: number;
  speed: number;
  imps: Grinner[];
  /** The card under each face, while the face is up. */
  cards: Array<{ el: Element; imp: Grinner }>;
  flares: Pt[];
  end: () => void;
}

const pool: FireStage[] = [];
const live = new Set<Play>();
/** The play taking requests right now: closed as soon as the task that opened it is over. */
let opening: Play | null = null;
/** Each Imp's latest grin, to join while its face is up. */
const faces = new Map<string, { play: Play; imp: Grinner }>();
export const grinsLive = (): number => live.size;
export const grinsPooled = (): number => pool.length;

const mid = (r: RectLike): Pt => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Reads every card's place each frame for this long, then only now and then unless the row is still moving. */
const WATCH_MS = 250;
const GLANCE_MS = 80;
/**
 * KEEP EACH FACE ON ITS CARD. A minion played or summoned in the same moment opens a slot and the whole row glides over,
 * under a face that is already up. All cards are read together, once, before anything is written, and only until the face
 * has sunk; a still row is glanced at every `GLANCE_MS`. The card's own rock turns and scales about its middle, so it never
 * moves the point read here.
 */
function follower(play: Play): () => void {
  let next = 0;
  return () => {
    if (play.cards.length === 0 || play.t >= GRIN.hit || play.t < next) return;
    const rects = play.cards.map((c) => c.el.getBoundingClientRect()), k = play.scale;
    let moved = false;
    rects.forEach((r, i) => {
      if (r.width <= 0) return;
      const imp = play.cards[i]!.imp, x = (r.left + r.width / 2) / k, y = (r.top + r.height / 2) / k;
      if (Math.abs(x - imp.x) > 0.3 || Math.abs(y - imp.y) > 0.3) { moved = true; imp.x = x; imp.y = y; }
    });
    next = moved || play.t < WATCH_MS ? 0 : play.t + GLANCE_MS;
  };
}

/** The card's rock and hit, sampled once. `rotate` and `scale` run on the compositor alone. */
let frames: Keyframe[] | null = null;
const CARD_MS = GRIN.hit + 330;
const cardFrames = (): Keyframe[] => (frames ??= Array.from({ length: 61 }, (_, i) => {
  if (i === 60) return { scale: '1', rotate: '0rad' };
  const p = grinPose((CARD_MS * i) / 60);
  return { scale: p.s.toFixed(4), rotate: `${p.rot.toFixed(4)}rad` };
}));

function open(scale: number, speed: number): Play {
  if (opening && opening.speed === speed) return opening;
  const stage = pool.pop() ?? new FireStage(IMP);
  stage.mount(scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false;
  const wall = setTimeout(() => play.end(), 4000 / speed); // a hidden tab stops the frame clock
  const play: Play = {
    stage, t: 0, scale, speed, imps: [], cards: [], flares: [],
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      if (opening === play) opening = null;
      for (const [uid, f] of faces) if (f.play === play) faces.delete(uid);
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const follow = follower(play);
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    follow();
    const o = stage.over.buf, u = stage.under.buf;
    o.reset(); u.reset();
    let over = true;
    for (const s of play.flares) drawFlare(o, u, play.t, s);
    for (let i = 0; i < play.imps.length; i++) {
      const imp = play.imps[i]!;
      if (play.t < grinEnd(imp)) { over = false; drawGrin(o, u, play.t, imp, i); }
    }
    if (over) { play.end(); return; }
    stage.over.commit(); stage.under.commit();
  });
  live.add(play);
  opening = play;
  queueMicrotask(() => { if (opening === play) opening = null; });
  return play;
}

/** All in screen px: the play turns them into its own units. */
function add(play: Play, at: Pt, width: number, from: Pt | null): Grinner {
  const k = play.scale, S = from && { x: from.x / k, y: from.y / k };
  const imp: Grinner = { x: at.x / k, y: at.y / k, k: width / GRIN_CARD_W / k, from: S, lands: [GRIN.hit] };
  play.imps.push(imp);
  if (S && !play.flares.some((f) => Math.abs(f.x - S.x) < 2 && Math.abs(f.y - S.y) < 2)) play.flares.push(S);
  return imp;
}

/**
 * Buff one Imp. `from` is the middle of the giver's card, or where it stood (null: a rune, a spell, anything with no body).
 * Returns the ms at 1x until its number should go up; that answer is the same whether or not anything can be drawn.
 */
export function grin(uid: string, el: Element, from: Pt | null, speed = 1): number {
  const f = faces.get(uid);
  if (f) {
    const step = grinStep(f.play.t, f.imp.lands[f.imp.lands.length - 1]);
    if (!step.fresh) { f.imp.lands.push(step.land); return step.land - f.play.t; }
  }
  if (pixiFx.renderer === null || speed > MAX_SPEED) return GRIN.hit;
  const card = el.querySelector('.card') ?? el, r = card.getBoundingClientRect();
  if (r.width <= 0) return GRIN.hit;
  const play = open(r.width / GRIN_CARD_W, speed), imp = add(play, mid(r), r.width, from);
  play.cards.push({ el: card, imp });
  faces.set(uid, { play, imp });
  moveCard(card, cardFrames(), CARD_MS, speed);
  return GRIN.hit;
}

/** An Imp buff with no Imp on the board: the grin alone, on the table beside the giver, toward the middle of the board. One
 *  at a time for each `key` (a side), since nothing on it needs a second one. */
export function grinAlone(key: string, giver: RectLike, speed = 1): void {
  if (faces.has(key) || pixiFx.renderer === null || speed > MAX_SPEED || giver.width <= 0) return;
  const dir = giver.top + giver.height / 2 > window.innerHeight / 2 ? -1 : 1;
  const S = mid(giver), play = open(giver.width / GRIN_CARD_W, speed);
  const imp = add(play, { x: S.x, y: S.y + dir * giver.height * 0.88 }, giver.width * 0.72, S);
  imp.alone = true;
  faces.set(key, { play, imp });
}

/** End every grin now: a seek, a reset, the hard stop. */
export function clearGrins(): void {
  for (const p of [...live]) p.end();
  faces.clear();
}

let warmed = false;
/** WARM-UP, once at boot: the pool is built and the purple shader compiled before the first Imp is buffed. */
export function warmGrin(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const build = (): void => {
    if (pool.length < POOL_WARM) pool.push(new FireStage(IMP));
    if (pool.length < POOL_WARM) setTimeout(build, 0);
  };
  setTimeout(build, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) pool.push(new FireStage(IMP));
      pool[0]![slot === 'under' ? 'under' : 'over'].link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearGrins); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __grinLive?: () => number }).__grinLive = grinsLive;
}
