/**
 * DRAKKO'S SECOND BEAT, playing it (R-DRAKKO-BEAT-01, owner 2026-12-19): one play for each time a Drakko makes a Shout go off
 * again, in a fight, in the Shop, at Start and End of Turn, on both sides. The picture is `beatDraw.ts` and `auraMesh.ts`. What
 * the Shout then does is not drawn here: it plays as it always does, `BEAT.payout` after his first thump.
 */
import { CardFollow } from '../cardFollow';
import { pixiFx } from '../pixiFx';
import { DRUM_ROSE } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardReady, levelBox, paintCard } from '../shardStream/cardCut';
import { sfx, type SfxHandle } from '../sfx';
import { AuraMesh } from './auraMesh';
import { auraAt, drakkoScale, drawBeat, newAura, THUMP_MS, type Spot } from './beatDraw';
import { BEAT } from './beatTiming';

/** Above this playback speed (a Skip) nothing is drawn; the Shout still goes off on time. */
const MAX_SPEED = 8;
const POOL_MAX = 3;
/** A card's frame width in the picture's units. */
const CARD_W = 190;

/** One play's drawing surface: what lies on the table, and his aura on his own card. Pooled. */
class BeatStage {
  readonly table = new FireStage(DRUM_ROSE);
  readonly aura = new AuraMesh();
  constructor() { this.table.overBox.addChild(this.aura.mesh); }
  release(): void { this.table.unmount(); this.aura.clear(); this.aura.mesh.rotation = 0; }
  destroy(): void { this.aura.destroy(); this.table.destroy(); }
}
const pool: BeatStage[] = [];
const live = new Set<{ end: () => void; sound: SfxHandle | null }>();
export const beatsLive = (): number => live.size;

/** A place on the board in screen px: the middle of a unit's slot, and its width. */
export interface Slot { cx: number; cy: number; w: number }
/** A card in the beat. `unit` = its element on screen, if it has one; `slot` = where it stands at rest (a unit caught in the middle
 *  of a move is found from there), or where it last stood when it is gone. */
export interface BeatEnd { unit: Element | null; slot?: Slot | null }

/** A card, followed wherever it goes (`cardFollow.ts`), in the picture's own units. One that has left the board stays at its slot. */
export class Tracked {
  readonly spot: Spot;
  tilt = 0;
  moving = false;
  private constructor(readonly card: Element | null, private readonly at: CardFollow | null, private readonly rest: { x: number; y: number }, readonly w: number) { this.spot = { ...rest, k: 1 }; }
  static of({ unit, slot }: BeatEnd): Tracked | null {
    const rest = slot ? { x: slot.cx, y: slot.cy } : null, at = CardFollow.of(unit, rest);
    if (at) return new Tracked(at.card, at, { x: at.x0, y: at.y0 }, at.w);
    return rest ? new Tracked(null, null, rest, 0) : null;
  }
  /** This move of its card is the effect's own, and already in its picture. */
  own(a: Animation | null): Animation | null { return this.at ? this.at.own(a) : a; }
  /** Bring `spot` up to now, in the picture's units. */
  update(scale: number): void {
    const now = this.at?.update().now;
    this.spot.x = (now ?? this.rest).x / scale; this.spot.y = (now ?? this.rest).y / scale;
    this.spot.k = now?.s ?? 1; this.tilt = now?.tilt ?? 0;
    this.moving = this.at?.moving ?? false;
  }
}

let thump: Keyframe[] | null = null;
const thumpKeys = (): Keyframe[] => (thump ??= Array.from({ length: 57 }, (_, i) => ({ scale: i === 56 ? '1' : drakkoScale((THUMP_MS * i) / 56).toFixed(4) })));

export interface SecondBeatCall {
  drakko: BeatEnd;
  /** The minion whose Shout goes off again: the ring closes on it. */
  minion: BeatEnd;
  speed?: number;
}
/** Play one beat, starting now. False when there is no Drakko on screen to play it on (the Shout still goes off on time). */
export function playSecondBeat(c: SecondBeatCall): boolean {
  if (typeof document === 'undefined') return false;
  const speed = c.speed !== undefined && c.speed > 0 && Number.isFinite(c.speed) ? c.speed : 1;
  if (speed > MAX_SPEED) return false;
  const S = Tracked.of(c.drakko), C = Tracked.of(c.minion);
  if (!S?.card || S.w <= 0) return false;
  const sound = sfx.drakkoBeat(speed);
  if (pixiFx.renderer === null) return true;
  const scale = S.w / CARD_W, rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const stage = pool.pop() ?? new BeatStage(), aura = newAura();
  let t = 0, done = false, cut = false;
  stage.table.mount(scale);
  const play = {
    sound,
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      live.delete(play);
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(play.end, 3000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    t += dt * rate;
    if (t >= BEAT.end) { play.end(); return; }
    S.update(scale);
    C?.update(scale);
    if (!cut && cardReady(S.card!)) { cut = true; stage.aura.setCard(paintCard(S.card!, true, levelBox(S.card!, S.tilt)), pixiFx.renderer); }
    auraAt(t, aura);
    const { under } = stage.table;
    under.buf.reset();
    drawBeat(under.buf, t, S.spot, aura, C?.spot ?? null, C?.moving ?? false);
    under.commit();
    stage.aura.mesh.rotation = S.tilt;
    stage.aura.draw(S.spot.x, S.spot.y, S.spot.k * drakkoScale(t), aura);
  });
  live.add(play);
  S.own(moveCard(S.card, thumpKeys(), THUMP_MS, speed));
  return true;
}

/** End every beat now, with its sound: a seek, a reset, the hard stop. */
export function clearSecondBeats(): void { for (const p of [...live]) { p.sound?.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot: the shaders compiled and the drum decoded before his first beat. */
export function warmSecondBeat(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmDrakkoBeat();
  const stage = (): BeatStage => { if (pool.length === 0) pool.push(new BeatStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { if (slot === 'under') stage().table.under.link(renderer); else stage().aura.link(renderer); }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearSecondBeats); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __secondBeatLive: beatsLive, __secondBeat: playSecondBeat });
}
