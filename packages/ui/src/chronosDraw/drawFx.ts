/**
 * CHRONOS, DRAWING IN TIME, playing it (R-CHRONOS-DRAW-01, owner 2026-12-20): one play for each run of End of Turn repeats a
 * Chronos adds, in the Shop's End of Turn and in a fight (an End of Turn fired mid-fight), on both sides. He rises, sways
 * slowly and glows while a soft aura on the table draws light in; second selves slide out of the minion and fold back before
 * each repeat; he settles once the last repeat is done. What the repeated effect then does is not drawn here: it plays as it
 * always does. The picture is `drawPaint.ts`; its times are `drawTiming.ts`.
 */
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import { cardReady, levelBox, paintCard, CutCard } from '../shardStream/cardCut';
import { LITE_ART } from '../phoneArt';
import { sfx, CHRONOS_DRAW_MIX, type SfxHandle } from '../sfx';
import { Tracked, type BeatEnd } from '../drakkoBeat/beatFx';
import { chronosPose, drawAura, drawMinion, minionTick, selvesAt, type ChronosPose, type Self } from './drawPaint';
import { DRAW, drawSounds, onLeadClock, playEnd, repeatAt, type DrawPlan } from './drawTiming';
import { SelfCards } from './selfCards';
import { TIME_GEM } from './timeFuel';

/** Above this playback speed (a Skip) nothing is drawn or heard; the repeats still play on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** A card's frame width in the picture's units. */
const CARD_W = 190;
/** One keyframe of his sway every this many ms. */
const KEY_MS = 16;

/** One play's drawing surface: the table under the cards (aura, wisps, rings, second selves) and the light on the two cards. */
class DrawStage {
  readonly table = new FireStage(TIME_GEM);
  readonly selves = new SelfCards();
  readonly glow = new CutCard(TIME_GEM);
  readonly lit = new CutCard(TIME_GEM);
  constructor() {
    this.table.underBox.addChildAt(this.selves.mesh, 0); // the selves under the light on the table
    this.table.overBox.addChild(this.glow.mesh, this.lit.mesh);
  }
  release(): void {
    this.table.unmount();
    this.selves.clear();
    for (const c of [this.glow, this.lit]) { c.mesh.visible = false; c.setCard(null, null); }
  }
  destroy(): void { this.release(); this.selves.destroy(); this.glow.destroy(); this.lit.destroy(); this.table.destroy(); }
}
const pool: DrawStage[] = [];
const live = new Set<{ end: () => void; sound: SfxHandle | null }>();
export const drawsLive = (): number => live.size;

/** One call: Chronos, and each repeat he draws in with the minion it goes through (none: a rune, a quest or the hero). Times
 *  are ms from now at 1x (`DrawPlan`). */
export interface DrawCall {
  chronos: BeatEnd | null;
  repeats: Array<{ at: number; lead: number; minion: BeatEnd | null }>;
  release: number;
  speed?: number;
  /** How far into the play it already is (the clock passed its start a frame ago): it picks up from there. */
  from?: number;
}

/** His sway, rise and settle as keyframes for his card, in CSS px (`css` = CSS px per picture unit). */
function swayKeys(plan: DrawPlan, css: number): Keyframe[] {
  const end = playEnd(plan), n = Math.max(2, Math.ceil(end / KEY_MS)), p: ChronosPose = { x: 0, y: 0, rot: 0, s: 1, flash: 0, v: 0 };
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (end * i) / n;
    chronosPose(plan, t, p);
    const last = i === n;
    return { translate: last ? '0px 0px' : `${(p.x * css).toFixed(2)}px ${(p.y * css).toFixed(2)}px`, scale: last ? '1' : p.s.toFixed(4), rotate: last ? '0rad' : `${p.rot.toFixed(4)}rad` };
  });
}
/** The minion's small dip on each step home, as keyframes for its card. */
function tickKeys(plan: DrawPlan, uid: string): Keyframe[] {
  const end = playEnd(plan), n = Math.max(2, Math.ceil(end / KEY_MS));
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = (end * i) / n;
    let s = 1;
    for (const r of plan.repeats) if (r.minion === uid) s *= minionTick(onLeadClock(t - r.at, r.lead)).s;
    return { scale: i === n ? '1' : s.toFixed(4) };
  });
}

const screenPerCss = (el: Element): number => { const w = (el as HTMLElement).offsetWidth; return w > 0 ? el.getBoundingClientRect().width / w : 1; };

/** Play one channel, starting now. False when there is nothing on screen to play it on (the repeats still play on time). */
export function playDrawingInTime(c: DrawCall): boolean {
  if (typeof document === 'undefined' || c.repeats.length === 0) return false;
  const speed = c.speed !== undefined && c.speed > 0 && Number.isFinite(c.speed) ? c.speed : 1;
  if (speed > MAX_SPEED) return false;
  const S = c.chronos ? Tracked.of(c.chronos) : null;
  const byUid = new Map<string, Tracked>(), uidOf = new Map<BeatEnd, string>();
  c.repeats.forEach((r, i) => {
    if (!r.minion) return;
    const key = `m${i}`;
    const prev = [...uidOf].find(([end]) => end.unit !== null && end.unit === r.minion!.unit);
    if (prev) { uidOf.set(r.minion, prev[1]); return; }
    const m = Tracked.of(r.minion);
    if (m) { byUid.set(key, m); uidOf.set(r.minion, key); }
  });
  const plan: DrawPlan = { chronos: 'chronos', release: c.release, repeats: c.repeats.map((r) => ({ at: r.at, lead: r.lead, minion: r.minion ? uidOf.get(r.minion) ?? null : null })) };
  const sizer = S?.w ? S : [...byUid.values()].find((m) => m.w > 0);
  if (!sizer || !(sizer.w > 0)) return false;
  const from = Math.max(0, c.from ?? 0);
  const sound = sfx.chronosDraw(drawSounds(plan, CHRONOS_DRAW_MIX).filter((q) => q[0] >= from - 30).map(([at, clip, gain, rate]) => [at - from, clip, gain, rate] as const), speed);
  if (pixiFx.renderer === null) return true;
  const scale = sizer.w / CARD_W, rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  const stage = pool.pop() ?? new DrawStage(), end = playEnd(plan), wisps = LITE_ART ? 8 : 17;
  const pose: ChronosPose = { x: 0, y: 0, rot: 0, s: 1, flash: 0, v: 0 }, selves: Self[] = [];
  let t = from, done = false, glowCut = false, selfFor: string | null = null, litFor: string | null = null;
  stage.table.mount(scale);
  const moves: Array<Animation | null> = [];
  if (S?.card) moves.push(S.own(moveCard(S.card, swayKeys(plan, scale / screenPerCss(S.card)), end, speed)));
  for (const [uid, m] of byUid) if (m.card) moves.push(m.own(moveCard(m.card, tickKeys(plan, uid), end, speed)));
  if (from > 0) for (const a of moves) if (a) a.currentTime = from / speed;
  const play = {
    sound,
    end: () => {
      if (done) return;
      done = true;
      clearTimeout(wall);
      stop();
      for (const a of moves) { try { a?.cancel(); } catch { /* gone */ } }
      live.delete(play);
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(play.end, (end + 2000) / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    t += dt * rate;
    if (t >= end) { play.end(); return; }
    S?.update(scale);
    for (const m of byUid.values()) m.update(scale);
    chronosPose(plan, t, pose);
    const { under } = stage.table;
    under.buf.reset();
    if (S) drawAura(under.buf, plan, t, S.spot, pose.v, wisps);
    // Each repeat's minion: its selves before the repeat, its rings on the way home.
    let selfShown = false, flash = 0, flashOn: Tracked | null = null, flashS = 1, flashUid: string | null = null;
    for (const r of plan.repeats) {
      const q = onLeadClock(t - r.at, r.lead), M = r.minion ? byUid.get(r.minion) : undefined;
      if (!M || !r.minion || q < DRAW.selves || q > 260) continue;
      drawMinion(under.buf, q, M.spot);
      if (!selfShown && q < 0 && M.card) {
        if (selfFor !== r.minion && cardReady(M.card)) { selfFor = r.minion; stage.selves.setCard(paintCard(M.card, false, levelBox(M.card, M.tilt)), pixiFx.renderer); }
        if (selfFor === r.minion) { stage.selves.draw(M.spot.x, M.spot.y, M.spot.k, selvesAt(q, selves, !LITE_ART), t); selfShown = true; }
      }
      const tick = minionTick(q);
      if (tick.flash > flash) { flash = tick.flash; flashOn = M; flashS = tick.s; flashUid = r.minion; }
    }
    if (!selfShown) stage.selves.hide();
    under.commit();
    if (S?.card) {
      if (!glowCut && cardReady(S.card)) { glowCut = true; stage.glow.setCard(paintCard(S.card, true, levelBox(S.card, S.tilt)), pixiFx.renderer); }
      stage.glow.drawLit(S.spot.x + pose.x, S.spot.y + pose.y, S.spot.k * pose.s, pose.flash, 2.4);
    }
    if (flashOn?.card && flashUid) {
      if (litFor !== flashUid && cardReady(flashOn.card)) { litFor = flashUid; stage.lit.setCard(paintCard(flashOn.card, true, levelBox(flashOn.card, flashOn.tilt)), pixiFx.renderer); }
      stage.lit.drawLit(flashOn.spot.x, flashOn.spot.y, flashOn.spot.k * flashS, litFor === flashUid ? flash : 0, 2.5);
    } else stage.lit.mesh.visible = false;
  });
  live.add(play);
  return true;
}

/** End every play now, with its sound: a seek, a reset, a Skip, the hard stop. */
export function clearDrawingInTime(): void { for (const p of [...live]) { p.sound?.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot: the shaders compiled and the sounds decoded before his first repeat. */
export function warmDrawingInTime(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmChronosDraw();
  const stage = (): DrawStage => { if (pool.length === 0) pool.push(new DrawStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.table.under.link(renderer); s.selves.link(renderer); } else { s.table.over.link(renderer); s.glow.link(renderer); s.lit.link(renderer); }
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearDrawingInTime); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __chronosDrawLive: drawsLive, __chronosDraw: playDrawingInTime, __chronosRepeatAt: repeatAt });
}
