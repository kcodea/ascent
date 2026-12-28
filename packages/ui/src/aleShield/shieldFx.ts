/**
 * "ONE SHIELD, THREE WAYS", playing it (R-FX-DEFENSIVE-ALE-01): Defensive Ale, whoever casts it and in every phase. The picture is
 * `shieldDraw.ts`, the crystal `aleSigns/signMesh.ts`, the times `shieldTiming.ts`. It adds no time to anything: a number goes up as its
 * shield locks in, and the caller is told when that is.
 *
 * PERF: four draw calls a cast, however many minions it reached. Scenes are pooled, built and their shaders linked at boot. A card is
 * measured once, as its shield is asked for.
 */
import { loadSigns, SignMesh, signsReady } from '../aleSigns/signMesh';
import { atHome, offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { FireStage, moveCard } from '../felFire/fireStage';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { UNIT_W } from '../spellEdge/spellEdgeDraw';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { toScreen } from '../stage';
import { keepNumbersOff, type Num, readNumbers } from '../tribeBuff/tribeFx';
import { type Crystal, drawShields, lockScale, SHIELD_FUEL, type Shielded, type ShieldPic, UNIT, wayTo } from './shieldDraw';
import { SHIELD, SHIELD_AGAIN, SHIELDS } from './shieldTiming';

const POOL_MAX = 3;
/** Casts drawn at once. Past it a new one only lands its numbers. */
const LIVE_MAX = 6;
const PUNCH_MS = 420;

/** Can it be drawn now? No (a Skip, reduced motion, no canvas, no picture yet): the spell's plain look stands in. */
export const canShield = (speed = 1): boolean => { if (!signsReady()) void loadSigns(); return signsReady() && canSpellEdge(speed); };

export interface ShieldAsk {
  /** Who casts: every minion one caster reaches in one moment is part of the same cast. */
  key: string;
  /** Where the Ale is poured (screen px). Null when its caster is nowhere to be seen: out of the minion's own card. */
  from: { x: number; y: number } | null;
  /** It is poured by a minion: the shield rises from behind that card, never over it. */
  body?: boolean;
  speed?: number;
  /** Start this long from now (ms at 1x). */
  delayMs?: number;
}
interface Scene { stage: FireStage; over: SignMesh; under: SignMesh }
interface Member { follow: CardFollow; pic: Shielded; hit: boolean }
interface Play { key: string; nth: number; t: number; speed: number; scale: number; pic: ShieldPic; members: Member[]; rows: Set<Element>; numbers: Num[]; end: () => void }

const pool: Scene[] = [];
const live = new Set<Play>();
export const shieldsLive = (): number => live.size;
function fresh(): Scene {
  const stage = new FireStage(SHIELD_FUEL), over = new SignMesh(SHIELD_FUEL.ramp), under = new SignMesh(SHIELD_FUEL.ramp);
  stage.overBox.addChild(over.mesh);
  stage.underBox.addChildAt(under.mesh, 0); // the gleam and the rim lie on the shield
  return { stage, over, under };
}
let punch: Keyframe[] | null = null;
const punchFrames = (): Keyframe[] => (punch ??= Array.from({ length: 43 }, (_, i) => ({ scale: i === 42 ? '1' : lockScale((PUNCH_MS * i) / 42).toFixed(4) })));

function open(o: ShieldAsk, nth: number, t: number, wide: number, at: { x: number; y: number }, speed: number): Play {
  const scene = pool.pop() ?? fresh(), { stage } = scene, scale = wide / UNIT;
  stage.mount(scale);
  let over = false;
  const play: Play = {
    key: o.key, nth, t, speed, scale, pic: { x: at.x / scale, y: at.y / scale, behind: o.body === true || o.from === null, cards: [] }, members: [], rows: new Set(), numbers: [],
    end: () => {
      if (over) return;
      over = true;
      clearTimeout(wall); stop(); live.delete(play);
      scene.over.clear(); scene.under.clear(); stage.unmount();
      if (pool.length < POOL_MAX) pool.push(scene);
      else { for (const m of [scene.over, scene.under]) { m.mesh.removeFromParent(); m.mesh.destroy(); } stage.destroy(); }
    },
  };
  const put = (top: boolean, c: Crystal): void => (top ? scene.over : scene.under).buf.sign('health', c.x, c.y, c.h, play.t, { alpha: c.alpha, sx: 1, flash: c.flash, mist: c.mist, rot: c.rot });
  const wall = setTimeout(() => play.end(), 9000); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    const step = dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    play.t += step;
    if (play.t >= SHIELD.end) { play.end(); return; }
    for (const m of play.members) {
      const { follow, pic } = m, { home } = pic;
      offFrom(home.off, follow.update().now, home, scale);
      // Sold, or fallen: what was coming to it, or stands behind it, fades where it is.
      if (follow.gone || follow.card.closest('.unit')?.classList.contains('dying')) pic.seen = Math.max(0, pic.seen - step / 160);
      if (!m.hit && play.t >= SHIELD.hit) { m.hit = true; if (pic.seen >= 1) follow.own(moveCard(follow.card, punchFrames(), PUNCH_MS, speed)); }
    }
    const a = stage.over.buf, b = stage.under.buf;
    a.reset(); b.reset(); scene.over.buf.reset(); scene.under.buf.reset();
    drawShields(a, b, put, play.t, play.pic, LITE_ART);
    keepNumbersOff(stage.over.holes, play.numbers, scale);
    stage.over.commit(); stage.under.commit(); scene.over.commit(); scene.under.commit();
  });
  live.add(play);
  return play;
}

/**
 * A shield for `el`, once for each of `casts`. Returns when each locks in and its number goes up (real ms from now), or null when it
 * cannot be drawn. Asked for one minion at a time: a caster's others join the cast that is still in its froth, up to the three an Ale
 * reaches, and a minion that already has a shield in it is in the next cast.
 */
export function flyShields(o: ShieldAsk, el: Element | null | undefined, casts = 1): number[] | null {
  const speed = o.speed !== undefined && o.speed > 0 ? o.speed : 1, n = Math.max(1, Math.floor(casts));
  if (!el || !canShield(speed)) return null;
  const follow = CardFollow.of(el);
  if (!follow) return null;
  const young = [...live].filter((p) => p.key === o.key && p.t < SHIELD.split).sort((a, b) => a.nth - b.nth), out: number[] = [];
  for (let k = 0; k < n; k++) {
    // The first cast still in its froth with a shield left for it. Its gains may be told minion by minion or cast by cast.
    let play = young.find((p) => p.members.length < SHIELDS && !p.members.some((m) => m.follow.card === follow.card));
    const last = young[young.length - 1], nth = play ? play.nth : last ? last.nth + 1 : 0, t = play ? play.t : last ? last.t - SHIELD_AGAIN : -(o.delayMs ?? 0);
    if (!play && live.size < LIVE_MAX) { play = open(o, nth, t, follow.w, o.from ?? follow.now, speed); young.push(play); }
    if (!play) { out.push(Math.max(out.length ? out[out.length - 1]! + SHIELD_AGAIN / speed : 0, Math.max(0, SHIELD.hit - t) / speed)); continue; } // too many at once: only its number
    out.push(Math.max(0, SHIELD.hit - t) / speed);
    const home = { x: follow.now.x / play.scale, y: follow.now.y / play.scale, off: atHome() };
    const pic = { home, way: wayTo(play.pic, home), seen: 1 };
    play.pic.cards.push(pic);
    play.members.push({ follow, pic, hit: false });
    readNumbers(play, el);
  }
  return out;
}

/** An Ale poured over an empty board (screen px): its shield rises out of the froth and is gone. */
export function pourAlone(at: { x: number; y: number }): void {
  if (canShield() && live.size < LIVE_MAX) open({ key: '', from: at }, 0, 0, toScreen(UNIT_W), at, 1);
}

/** End every one now: a seek, a reset, the hard stop. */
export function clearShields(): void { for (const p of [...live]) p.end(); }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the scenes built, their shaders linked and the picture on the GPU. */
export function warmShields(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  void loadSigns();
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) for (let i = 0; i < (LITE_ART ? 1 : POOL_MAX); i++) pool.push(fresh());
      for (const s of pool) { if (slot === 'under') { s.stage.under.link(renderer); s.under.link(renderer); } else { s.stage.over.link(renderer); s.over.link(renderer); } }
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearShields); });
}

// DEV / perf bench: how many plays are on screen, and where each is. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __shieldT?: () => number[] }).__shieldT = () => [...live].map((p) => Math.round(p.t));
}
