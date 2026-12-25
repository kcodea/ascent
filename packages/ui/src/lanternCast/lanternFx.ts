/**
 * SET THEM FREE, playing it (R-FX-LANTERN-SOULS-01): Lantern of Souls, whoever casts it and in every phase. The picture is
 * `lanternDraw.ts`, the sound `lanternMix.ts`, who cast it `lanternSource.ts`. It adds no time to anything: a number goes up as its soul
 * goes in, and the caller is told when that is.
 *
 * PERF: two draw calls however many Undead there are. Scenes are pooled and the shader linked at boot. A card is measured once.
 */
import { CardFollow } from '../cardFollow';
import { FireStage, moveCard } from '../felFire/fireStage';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { sfx, type SfxHandle } from '../sfx';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { toScreen, toStage } from '../stage';
import { StudyCard } from '../studyCast/studyCard';
import { CARD_W } from '../studyCast/studyDraw';
import { drawLantern, foldPose, LANTERN, LANTERN_FUEL, landAt, lanternEnd, leaveAt, litLift, litScale, type Pt, type Soul, UNIT } from './lanternDraw';
import { lanternMix } from './lanternMix';

export const LANTERN_HOST = 'lanterncast-stock';
const POOL_MAX = 2;
/** More than this at once and a new one only lands its numbers. */
const LIVE_MAX = 4;
/** The same giver again this soon is the same cast, and its new Undead join it. */
const JOIN_MS = 120;
/** The spell's card in the picture, and how far above a caster's middle the flame stands. */
const SPELL_W = 176, ABOVE = 92;
const KICK_MS = 520;

/** Can it be drawn now? No (a Skip, reduced motion, no canvas): the Undead Aura's usual look stands in. */
export const canLantern = (speed = 1): boolean => canSpellEdge(speed);

export interface LanternFrom {
  /** Who cast it: joins the Undead of one cast that are asked for one at a time. */
  key: string;
  /** You did, and let go of it here (screen px). */
  at?: Pt;
  /** The minion or rune that did. */
  el?: Element | null;
  /** …and its middle (screen px), for one that has fallen. */
  spot?: Pt | null;
  speed?: number;
  /** Start this long from now (ms at 1x). */
  delayMs?: number;
}
interface Held extends Soul { el: Element; follow: CardFollow; hit: boolean }
interface Play { key: string; t: number; t0: number; delay: number; scale: number; speed: number; souls: Held[]; sound: SfxHandle | null; end: () => void }

const pool: FireStage[] = [];
const live = new Set<Play>();
export const lanternsLive = (): number => live.size;
const fresh = (): FireStage => new FireStage(LANTERN_FUEL);

let kick: Keyframe[] | null = null;
let kickAt = 0;
function kickFrames(scale: number): Keyframe[] {
  if (!kick || kickAt !== scale) {
    kickAt = scale;
    kick = Array.from({ length: 53 }, (_, i) => { const b = (KICK_MS * i) / 52, last = i === 52; return { scale: last ? '1' : litScale(b).toFixed(4), translate: `0px ${last ? 0 : toStage(litLift(b) * scale).toFixed(2)}px` }; });
  }
  return kick;
}

function open(from: LanternFrom, first: CardFollow | null): Play {
  const speed = from.speed !== undefined && from.speed > 0 ? from.speed : 1, hand = from.at !== undefined, delay = Math.max(0, from.delayMs ?? 0), t0 = hand ? 0 : LANTERN.caster;
  const scale = (first?.w ?? toScreen(160)) / UNIT, stage = pool.pop() ?? fresh(), giver = from.el ? CardFollow.of(from.el) : null, at: Pt = { x: 0, y: 0 };
  if (from.at) { at.x = from.at.x / scale; at.y = from.at.y / scale; }
  else if (!giver) {
    const r = from.el?.getBoundingClientRect(), there = !!r && r.width > 0;
    at.x = (there ? r.left + r.width / 2 : from.spot?.x ?? window.innerWidth / 2) / scale;
    at.y = (there ? r.top + r.height / 2 : from.spot?.y ?? window.innerHeight / 2) / scale;
  }
  stage.mount(scale);
  const card = hand ? StudyCard.make(LANTERN_HOST) : null;
  let over = false;
  const play: Play = {
    key: from.key, t: t0 - delay, t0, delay, scale, speed, souls: [], sound: null,
    end: () => {
      if (over) return;
      over = true;
      clearTimeout(wall); stop(); live.delete(play);
      card?.drop();
      stage.unmount();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(() => play.end(), 6000 + delay); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    const { t } = play;
    if (t > lanternEnd(play.souls)) { play.end(); return; }
    if (giver && t < LANTERN.leave) { const { now } = giver.update(); at.x = now.x / scale; at.y = Math.max(46, now.y / scale - ABOVE); }
    for (const c of play.souls) {
      const { now } = c.follow.update();
      c.x = now.x / scale; c.y = now.y / scale; c.s = now.s; c.tilt = now.tilt;
      if (t < c.leave) { c.x0 = at.x; c.y0 = at.y; }
      if (!c.hit && t >= c.land) { c.hit = true; if (!c.follow.gone) c.follow.own(moveCard(c.follow.card, kickFrames(scale), KICK_MS, speed)); }
    }
    card?.pose(t < 0 ? { x: at.x, y: at.y, s: 1, al: 1, hot: 0 } : foldPose(t, at), SPELL_W / CARD_W, scale);
    stage.over.buf.reset(); stage.under.buf.reset();
    if (t >= t0) drawLantern(stage.over.buf, stage.under.buf, t, at, hand, play.souls, LITE_ART);
    stage.over.commit(); stage.under.commit();
  });
  live.add(play);
  // Its sound once every Undead of this cast has been asked for.
  queueMicrotask(() => { if (!over) play.sound = sfx.lanternCast(delay - t0, lanternMix(hand, play.souls.length ? Math.min(...play.souls.map((c) => c.land)) : null), speed); });
  return play;
}

/**
 * Free one soul for each Undead in `els`. Returns when each one's number goes up (real ms from now), or -1 for any that cannot be drawn.
 * With none, the spell still folds and bursts.
 */
export function playLantern(from: LanternFrom, els: readonly (Element | null | undefined)[]): number[] {
  const out = els.map(() => -1);
  if (!canLantern(from.speed)) return out;
  const held = els.map((el) => (el ? CardFollow.of(el) : null));
  let play: Play | undefined;
  for (const p of live) if (p.key === from.key && p.t < p.t0 + JOIN_MS) play = p;
  if (!play) { if (live.size >= LIVE_MAX) return out; play = open(from, held.find((f) => f !== null) ?? null); }
  const p = play;
  held.forEach((follow, i) => {
    if (!follow) return;
    let c = p.souls.find((s) => s.follow.card === follow.card);
    if (!c) {
      const k = p.souls.length, far = follow.card.closest('[data-zone="tavern"]') !== null;
      c = { x: follow.now.x / p.scale, y: follow.now.y / p.scale, s: 1, tilt: 0, k, leave: leaveAt(k), land: landAt(k, far), far, taunt: follow.card.querySelector('.tframe-img') !== null, x0: 0, y0: 0, el: els[i]!, follow, hit: false };
      p.souls.push(c);
    }
    out[i] = Math.max(0, c.land - p.t) / p.speed;
  });
  return out;
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearLanterns(): void { for (const p of [...live]) { p.sound?.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the first scene built and its shader linked, its sounds decoded. */
export function warmLantern(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { if (pool.length === 0) pool.push(fresh()); pool[0]?.[slot === 'under' ? 'under' : 'over'].link(renderer); }, 0);
  });
  sfx.warmLanternCast();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearLanterns); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __lanternT?: () => number[] }).__lanternT = () => [...live].map((p) => Math.round(p.t));
}
