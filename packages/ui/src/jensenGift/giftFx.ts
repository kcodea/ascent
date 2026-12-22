/**
 * THE PARTING GIFT, playing it (R-JENSEN-GIFT-01, owner 2026-12-19). Jensen & Fi's Echo in a fight, on both sides: the dynamite, and the
 * killer going up with it. The picture is `giftDraw.ts`, when it happens `choreo/partingGift.ts`.
 *
 * `throwGift` starts one and says how long it is until the blast, the same answer whether or not anything can be drawn. The beat clock
 * waits for that, and the beat that takes the killer off the board calls `blow`: the blast, its sound and the killer's death are one
 * frame. Until then the dynamite waits, however late the beat is.
 *
 * The killer's real card is hidden from that frame (`data-blown`, styles.css, only while it is dying) and its picture flies in pieces,
 * so a killer that comes back is itself again at once.
 */
import { CardFollow } from '../cardFollow';
import { pixiFx } from '../pixiFx';
import { FireStage, moveCard } from '../felFire/fireStage';
import { place as restPlace } from '../cleanCut/cutFx';
import { cardReady, CutCard, levelBox, paintCard } from '../shardStream/cardCut';
import { toStage } from '../stage';
import { sfx, type SfxHandle } from '../sfx';
import { DynamiteSprite, loadDynamite, uploadDynamite } from './dynamiteArt';
import { blownPose, drawGift, GIFT_CARD_W, killerPose, knockPose, landShake, type Pt, SETTLE_MS } from './giftDraw';
import { MINE_LIGHT } from './giftFuel';
import { GIFT } from './giftTiming';

/** Above this playback speed (a Skip) nothing is drawn; the killer still goes when it should. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** White hot, and warm, on the gold ramp. */
const HOT = 4, WARM = 3;

/** Where a fallen card stood: the middle of it on screen and its width. */
export interface Slot { x: number; y: number; w: number }
export interface GiftHandle { /** Real ms from now until the blast (0 once it is due). */ blowIn: () => number; /** It goes off now. */ blow: () => void }
interface Play {
  id: string; stage: GiftStage; scale: number; speed: number; t: number; blown: boolean; landed: boolean;
  thrower: Element | null; killer: Element; card: Element; S: Pt; C: Pt; k: number; /** The killer and (while it stands) the thrower, wherever they go until the blast. */ at: CardFollow | null; from: CardFollow | null;
  aimed: boolean; whole: boolean; lit: boolean; sounds: (SfxHandle | null)[]; end: () => void;
}

/** One gift's drawing surface: the fire's two layers, and under its sparks the dynamite and the killer's card. Pooled. */
class GiftStage {
  readonly fire = new FireStage(MINE_LIGHT);
  readonly dynamite = new DynamiteSprite();
  readonly pieces = new CutCard(MINE_LIGHT);
  readonly glow = new CutCard(MINE_LIGHT);
  constructor() {
    for (const c of [this.dynamite.box, this.glow.mesh]) this.fire.overBox.addChildAt(c, 0);
    this.fire.underBox.addChild(this.pieces.mesh); // they fly out under the other cards, so no number is ever covered
  }
  release(): void { this.fire.unmount(); this.dynamite.clear(); this.pieces.clear(); this.glow.clear(); this.glow.mesh.position.set(0, 0); this.glow.mesh.rotation = 0; }
  destroy(): void { this.dynamite.destroy(); this.pieces.destroy(); this.glow.destroy(); this.fire.destroy(); }
}

const pool: GiftStage[] = [];
const live = new Set<Play>();
export const giftsLive = (): number => live.size;
let serial = 0;

const STEP = 1000 / 120;
/** A card's own move as keyframes, ending at rest. */
function keys(ms: number, scale: number, at: (b: number) => { x: number; y: number; s?: number; rot?: number }): Keyframe[] {
  const n = Math.round(ms / STEP);
  return Array.from({ length: n + 1 }, (_, i) => {
    const p = i === n ? { x: 0, y: 0 } : at((ms * i) / n);
    return { scale: (p.s ?? 1).toFixed(4), rotate: `${(p.rot ?? 0).toFixed(4)}rad`, translate: `${toStage(p.x * scale).toFixed(2)}px ${toStage(p.y * scale).toFixed(2)}px` };
  });
}
/** Every other card on the board (each one on its own, never a row: a moved row gets a drawing order of its own). */
const others = (killer: Element): Element[] => [...document.querySelectorAll('[data-zone="tavern"] .unit, [data-zone="warband"] .unit')].filter((u) => u !== killer && !u.classList.contains('dying'))
  .flatMap((u) => u.querySelector('.card') ?? []);
function knock(play: Play): void {
  const cards = others(play.killer).map((el) => [el, el.getBoundingClientRect()] as const);
  for (const [el, r] of cards) {
    const c = { x: (r.left + r.width / 2) / play.scale, y: (r.top + r.height / 2) / play.scale };
    moveCard(el, keys(SETTLE_MS, play.scale, (b) => knockPose(b, c, play.C)), SETTLE_MS, play.speed);
  }
}

/** Look at where the two of them really are: a minion still settling after its swing is read as if it had. */
function aim(play: Play): void {
  const c = play.killer.isConnected ? restPlace(play.killer) : null, s = play.thrower?.isConnected ? restPlace(play.thrower) : null;
  if (c) { play.C = { x: c.x / play.scale, y: c.y / play.scale }; play.k = c.w / play.scale / GIFT_CARD_W; play.at = CardFollow.of(play.killer); }
  if (s) play.S = { x: s.x / play.scale, y: s.y / play.scale };
  if (s && !play.thrower!.classList.contains('dying')) play.from = CardFollow.of(play.thrower);
}

function open(killer: Element, thrower: Element | null, from: Slot | null, speed: number, t: number): Play | null {
  const c = restPlace(killer), s = (thrower && restPlace(thrower)) ?? from;
  if (!c || !(c.w > 0)) return null;
  const stage = pool.pop() ?? new GiftStage(), scale = c.w / GIFT_CARD_W, C = { x: c.x / scale, y: c.y / scale };
  stage.fire.mount(scale);
  let done = false, wall: ReturnType<typeof setTimeout> | null = null;
  const play: Play = {
    id: String(++serial), stage, scale, speed, t, blown: false, landed: t >= GIFT.near, thrower, killer, card: killer.querySelector('.card') ?? killer,
    S: s ? { x: s.x / scale, y: s.y / scale } : C, C, k: 1, at: null, from: null, aimed: false, whole: false, lit: false, sounds: [],
    end: () => {
      if (done) return;
      done = true;
      if (wall) clearTimeout(wall);
      stop();
      live.delete(play);
      if (killer.getAttribute('data-blown') === play.id) killer.removeAttribute('data-blown');
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  wall = setTimeout(() => play.end(), 12000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    if (!play.blown) play.t = Math.min(play.t, GIFT.blow - 0.5); // it goes off when the killer goes, never before
    if (play.t >= GIFT.end) { play.end(); return; }
    frame(play);
  });
  live.add(play);
  return play;
}

function frame(play: Play): void {
  const { stage, t } = play, { under, over } = stage.fire;
  if (t >= 0 && !play.aimed && !play.blown) { play.aimed = true; aim(play); play.sounds.push(sfx.giftFuse(play.speed)); }
  if (!play.blown) for (const [f, p] of [[play.at, play.C], [play.from, play.S]] as const) if (f) { const { now } = f.update(); p.x = now.x / play.scale; p.y = now.y / play.scale; }
  if (t >= GIFT.near && !play.landed) {
    play.landed = true;
    const ms = GIFT.blow - GIFT.near;
    const own = moveCard(play.card, keys(ms, play.scale, (b) => ({ ...killerPose(GIFT.near + b), y: 0 })), ms, play.speed);
    play.at?.own(own);
    const jolt = keys(300, play.scale, landShake);
    for (const el of others(play.killer)) moveCard(el, jolt, 300, play.speed);
  }
  paint(play);
  under.buf.reset(); over.buf.reset();
  stage.dynamite.draw(drawGift(under.buf, over.buf, t, play.S, play.C));
  under.commit(); over.commit();
  const p = killerPose(t);
  stage.glow.mesh.position.set(play.C.x + p.x, play.C.y);
  stage.glow.mesh.rotation = play.at?.now.tilt ?? 0;
  stage.glow.drawLit(0, 0, play.k * (play.at?.now.s ?? 1) * p.s, play.lit ? p.flash : 0, WARM);
  if (play.blown) stage.pieces.drawPieces((j, out) => { const on = blownPose(t - GIFT.blow, j, play.C, out); out.s *= play.k; return on; }, HOT);
}

/** The killer's card is copied once its fight has gone quiet, one picture a frame, long before it is due. */
function paint(play: Play, now = false): void {
  if ((play.whole && play.lit) || (play.t < 0 && !now) || !cardReady(play.card)) return;
  const box = levelBox(play.card, restPlace(play.killer)?.tilt ?? 0);
  if (!play.whole) { play.whole = true; play.stage.pieces.setCard(paintCard(play.card, false, box), pixiFx.renderer); if (!now) return; }
  if (!play.lit && !now) { play.lit = true; play.stage.glow.setCard(paintCard(play.card, true, box), pixiFx.renderer); }
}

/** The blast: the killer's card leaves the board on this frame, in pieces. */
function blow(play: Play): void {
  if (play.blown) return;
  if (!play.whole) { aim(play); paint(play, true); }
  play.blown = true;
  play.t = GIFT.blow;
  if (play.whole) play.killer.setAttribute('data-blown', play.id);
  play.sounds.push(sfx.giftBoom(play.speed));
  knock(play);
}

const speedOf = (speed?: number): number => (speed !== undefined && speed > 0 && Number.isFinite(speed) ? speed : 1);
/**
 * One gift, thrown by `thrower` (or from `from`, where it stood) at `killer`. `leadMs` (1x) is how long until the purple Echo skull
 * bursts. `due`: the killer goes on this very frame (a replay opened in the middle of it), so it is only the blast.
 */
export function throwGift(killer: Element | null, thrower: Element | null, from: Slot | null, o: { speed?: number; leadMs?: number; due?: boolean } = {}): GiftHandle {
  const speed = speedOf(o.speed), t0 = o.due ? GIFT.blow : -Math.max(0, o.leadMs ?? 0);
  const play = killer && pixiFx.renderer !== null && speed <= MAX_SPEED ? open(killer, thrower, from, speed, t0) : null, born = performance.now();
  if (o.due && play) blow(play);
  return {
    blowIn: () => Math.max(0, GIFT.blow - (play && live.has(play) ? play.t : t0 + (performance.now() - born) * speed)) / speed,
    blow: () => { if (play && live.has(play)) blow(play); },
  };
}

/** End every gift now, with its sound: a seek, a reset, the hard stop. */
export function clearGifts(): void {
  for (const p of [...live]) { for (const s of p.sounds) s?.stop(); p.end(); }
}

let warmed = false;
/** WARM-UP, once at boot: the dynamite decoded and on the GPU, the shaders compiled and the sounds decoded before the first one. */
export function warmPartingGift(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmGift();
  void loadDynamite();
  const stage = (): GiftStage => { if (pool.length === 0) pool.push(new GiftStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); s.pieces.link(renderer); return; }
      s.fire.over.link(renderer); s.glow.link(renderer);
      uploadDynamite(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearGifts); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __giftsLive: giftsLive, __gift: throwGift, __giftT: () => [...live].map((p) => Math.round(p.t)) });
}
