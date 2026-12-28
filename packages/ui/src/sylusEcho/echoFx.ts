/**
 * SYLUS'S ECHO AGAIN, playing it (R-SYLUS-ECHO-AGAIN-01, owner 2026-12-19): one play for each time a Sylus makes an Echo go off
 * again, in a fight, in the Shop, at Start and End of Turn, on both sides. The picture is `echoDraw.ts`; the Echo's own purple
 * skull pops up in it a second time. What the Echo then does is not drawn here: it plays as it always does, from the moment the
 * ring closes (`ECHO_AGAIN.payout`), which every clock reserves whether or not anything can be drawn.
 */
import { atHome, type Home } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { pixiFx } from '../pixiFx';
import { GRAVE_SMOKE } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardCentre, cardReady, CutCard, frameBox, levelBox, paintCard } from '../shardStream/cardCut';
import { followSlot } from '../slotFollow';
import { sfx, type SfxHandle } from '../sfx';
import { drawEchoAgain, ECHO_CARD_W, ghostPose, SmokePath, SWELL_MS, sylusPose } from './echoDraw';
import { ECHO_AGAIN } from './echoTiming';
import { GhostCard } from './ghostCard';

/** Above this playback speed (a Skip) nothing is drawn; the Echo still goes off on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;

/** One play's drawing surface: the smoke and the ghost under the cards, and the light on Sylus's own card. Pooled. */
class EchoStage {
  readonly smoke = new FireStage(GRAVE_SMOKE);
  readonly ghost = new GhostCard();
  readonly lit = new CutCard(GRAVE_SMOKE);
  readonly path = new SmokePath();
  constructor() { this.smoke.underBox.addChild(this.ghost.mesh); this.smoke.overBox.addChild(this.lit.mesh); }
  release(): void { this.smoke.unmount(); this.ghost.clear(); this.lit.clear(); this.lit.mesh.rotation = 0; }
  destroy(): void { this.ghost.destroy(); this.lit.destroy(); this.smoke.destroy(); }
}
const pool: EchoStage[] = [];
const live = new Set<{ end: () => void; sound: SfxHandle | null }>();
export const echoesLive = (): number => live.size;

/** A place on the board in screen px: the middle of a unit's slot, and its width. */
export interface Slot { cx: number; cy: number; w: number }
/** One end of the smoke. `unit` = its element on screen, if it has one; `slot` = where it belongs (a unit caught mid swing is drawn
 *  from there), or where it last stood when it is gone. */
export interface EchoEnd { unit: Element | null; slot?: Slot | null }
interface Placed { card: Element | null; x: number; y: number; w: number; tilt: number }

function place({ unit, slot }: EchoEnd): Placed | null {
  const card = unit && (unit.querySelector('.card') ?? unit);
  if (unit && card) {
    const m = /^matrix\(([^,]+),([^,]+)/.exec(getComputedStyle(unit).transform);
    const tilt = m ? Math.atan2(+m[2]!, +m[1]!) : 0, f = frameBox(card, levelBox(card, tilt));
    if (f) {
      const c = cardCentre(f), r = unit.getBoundingClientRect();
      if (slot) { c.x += slot.cx - (r.left + r.width / 2); c.y += slot.cy - (r.top + r.height / 2); }
      return { card, x: c.x, y: c.y, w: f.w, tilt };
    }
  }
  return slot ? { card: null, x: slot.cx, y: slot.cy, w: 0, tilt: 0 } : null;
}

let swell: Keyframe[] | null = null;
const swellKeys = (): Keyframe[] => (swell ??= Array.from({ length: 41 }, (_, i) => ({ scale: i === 40 ? '1' : sylusPose((SWELL_MS * i) / 40).s.toFixed(4) })));

export interface EchoAgainCall {
  sylus: EchoEnd;
  /** The minion whose Echo goes off again. */
  body: EchoEnd;
  /** It is dead, so it shows again as a ghost: from its own card while that is still on the board, else from this picture. */
  ghost: boolean;
  picture?: HTMLCanvasElement | null;
  enemy?: boolean;
  speed?: number;
}
/** Play one repeat, starting now. False when there is no place on screen to play it (the Echo still goes off on time). */
export function playEchoAgain(c: EchoAgainCall): boolean {
  if (typeof document === 'undefined') return false;
  const speed = c.speed !== undefined && c.speed > 0 && Number.isFinite(c.speed) ? c.speed : 1;
  if (speed > MAX_SPEED) return false;
  const A = place(c.sylus), B = place(c.body), w = A?.w || B?.w || c.sylus.slot?.w || c.body.slot?.w || 0;
  if (!A || !B || w <= 0) return false;
  const sound = sfx.echoAgain(speed);
  if (pixiFx.renderer === null) return true;
  const scale = w / ECHO_CARD_W, up = c.enemy ? 1 : -1, rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const stage = pool.pop() ?? new EchoStage(), slideB = followSlot(c.body.unit);
  // Both cards wherever they are; a dead one's ghost stands in its slot and closes up with the row.
  const held = (e: EchoEnd): CardFollow | null => CardFollow.of(e.unit, e.slot && { x: e.slot.cx, y: e.slot.cy }), fA = held(c.sylus), fB = c.ghost ? null : held(c.body);
  const S: Home = { x: A.x / scale, y: A.y / scale, off: atHome() }, C: Home = { x: B.x / scale, y: B.y / scale, off: atHome() };
  const track = (f: CardFollow | null, h: Home): void => { const now = f?.update().now; if (now) { h.x = now.x / scale; h.y = now.y / scale; h.off!.s = now.s; h.off!.tilt = now.tilt; } };
  let t = 0, done = false, skull = false, picture = c.picture ?? null, litUp = false;
  stage.smoke.mount(scale);
  if (c.ghost && picture) { stage.ghost.setCard(picture, pixiFx.renderer); picture = null; }
  let ghostDue = c.ghost && !c.picture && B.card !== null;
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
  const wall = setTimeout(play.end, 4000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    t += dt * rate;
    if (t >= ECHO_AGAIN.end) { play.end(); return; }
    // The two cards are copied on the play's first frames, one a frame, well before they are due.
    if (!litUp && A.card && cardReady(A.card)) { litUp = true; stage.lit.setCard(paintCard(A.card, true, levelBox(A.card, fA?.now.tilt ?? A.tilt)), pixiFx.renderer); }
    else if (ghostDue && B.card && cardReady(B.card)) { ghostDue = false; stage.ghost.setCard(paintCard(B.card, false, levelBox(B.card, B.tilt)), pixiFx.renderer); }
    track(fA, S);
    if (fB) track(fB, C); else C.x = (B.x + (slideB?.() ?? 0)) / scale;
    if (!skull && t >= ECHO_AGAIN.skull) { skull = true; const at = { x: C.x * scale, y: C.y * scale }, go = fB ? () => { const { x, y } = fB.update().now; return { x: x - at.x, y: y - at.y }; } : followSlot(c.body.unit); pixiFx.deathrattle(at.x, at.y, w, go, rate, fB ? { card: () => c.body.unit, lives: true } : undefined); }
    stage.path.set(S, C, up);
    const { under } = stage.smoke;
    under.buf.reset();
    drawEchoAgain(under.buf, t, S, C, stage.path);
    under.commit();
    stage.ghost.draw(C.x, C.y, c.ghost ? ghostPose(t) : null);
    const p = sylusPose(t);
    stage.lit.mesh.position.set(S.x, S.y);
    stage.lit.mesh.rotation = S.off!.tilt;
    stage.lit.drawLit(0, 0, S.off!.s * p.s * (A.w ? A.w / w : 1), p.flash, 3);
  });
  live.add(play);
  const swell = moveCard(A.card, swellKeys(), SWELL_MS, speed);
  fA?.own(swell);
  return true;
}

/** End every play now, with its sound: a seek, a reset, the hard stop. */
export function clearEchoAgain(): void { for (const p of [...live]) { p.sound?.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot: the shaders compiled and the sounds decoded before his first repeat. */
export function warmEchoAgain(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmEchoAgain();
  const stage = (): EchoStage => { if (pool.length === 0) pool.push(new EchoStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.smoke.under.link(renderer); s.ghost.link(renderer); } else s.lit.link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearEchoAgain); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __echoAgainLive: echoesLive, __echoAgain: playEchoAgain });
}
