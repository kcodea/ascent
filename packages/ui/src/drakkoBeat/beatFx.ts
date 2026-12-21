/**
 * DRAKKO'S SECOND BEAT, playing it (R-DRAKKO-BEAT-01, owner 2026-12-19): one play for each time a Drakko makes a Shout go off
 * again, in a fight, in the Shop, at Start and End of Turn, on both sides. The picture is `beatDraw.ts` and `auraMesh.ts`. What
 * the Shout then does is not drawn here: it plays as it always does, `BEAT.payout` after his first thump.
 */
import gsap from 'gsap';
import { pixiFx } from '../pixiFx';
import { DRUM_ROSE } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardCentre, cardReady, frameBox, levelBox, paintCard } from '../shardStream/cardCut';
import { slideLeft } from '../rowSlide';
import { followSlot } from '../slotFollow';
import { toScreen } from '../stage';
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

const num = (el: Element, p: string): number => Number(gsap.getProperty(el, p)) || 0;
/** Where a Shop card rests, whatever is moving it right now. */
function shopSlot(el: HTMLElement): Slot | null {
  const p = el.offsetParent?.getBoundingClientRect();
  return p ? { cx: p.left + toScreen(el.offsetLeft + el.offsetWidth / 2), cy: p.top + toScreen(el.offsetTop + el.offsetHeight / 2), w: toScreen(el.offsetWidth) } : null;
}

/**
 * A card, followed. It is measured ONCE; after that where it is comes from what moves it: its row's own slide (`followSlot` in a
 * fight, `slideLeft` in the Shop) and the move GSAP is writing on it (a lunge, a leap), each read from its own clock. Layout is read
 * again only when a card joins or leaves its Shop row, once.
 */
export class Tracked {
  readonly spot: Spot = { x: 0, y: 0, k: 1 };
  tilt = 0;
  moving = false;
  private readonly slide: (() => number) | null;
  private readonly row: Element | null;
  private kids = 0;
  private left = 0;
  private constructor(readonly card: Element | null, private readonly unit: Element | null, private x: number, private readonly y: number, readonly w: number) {
    this.row = unit?.closest('.unit') ? null : unit?.closest('.row') ?? null;
    if (this.row) { this.kids = this.row.childElementCount; this.left = (unit as HTMLElement).offsetLeft; }
    this.slide = this.row ? () => toScreen(slideLeft(unit!)) : followSlot(unit);
  }
  static of({ unit, slot }: BeatEnd): Tracked | null {
    const card = unit && (unit.querySelector('.card') ?? unit);
    if (unit && card) {
      const m = /^matrix\(([^,]+),([^,]+)/.exec(getComputedStyle(unit).transform), tilt = m ? Math.atan2(+m[2]!, +m[1]!) : 0;
      const f = frameBox(card, levelBox(card, tilt));
      if (f) {
        const c = cardCentre(f), r = unit.getBoundingClientRect(), k = m ? Math.hypot(+m[1]!, +m[2]!) || 1 : 1;
        // The middle of its frame sits a little off the middle of its box: that offset is the card's own, so it shrinks with it.
        const at = slot ?? (unit.closest('.unit') ? null : shopSlot(unit as HTMLElement)) ?? { cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
        return new Tracked(card, unit, at.cx + (c.x - (r.left + r.width / 2)) / k, at.cy + (c.y - (r.top + r.height / 2)) / k, f.w / k);
      }
    }
    return slot ? new Tracked(null, null, slot.cx, slot.cy, 0) : null;
  }
  /** Bring `spot` up to now, in the picture's units. */
  update(scale: number): void {
    const el = this.unit, own = el && (el as unknown as { _gsap?: unknown })._gsap && el.isConnected ? el : null;
    const dx = own ? toScreen(num(own, 'x')) : 0, dy = own ? toScreen(num(own, 'y')) : 0;
    this.spot.k = own ? Math.abs(num(own, 'scaleX')) || 1 : 1;
    this.tilt = own ? (num(own, 'rotation') * Math.PI) / 180 : 0;
    this.moving = Math.hypot(dx, dy) > this.w * 0.08 || Math.abs(this.spot.k - 1) > 0.04;
    if (this.row && this.row.childElementCount !== this.kids && el!.isConnected) {
      const left = (el as HTMLElement).offsetLeft;
      this.x += toScreen(left - this.left);
      this.left = left;
      this.kids = this.row.childElementCount;
    }
    this.spot.x = (this.x + (this.slide?.() ?? 0) + dx) / scale;
    this.spot.y = (this.y + dy) / scale;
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
  moveCard(S.card, thumpKeys(), THUMP_MS, speed);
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
