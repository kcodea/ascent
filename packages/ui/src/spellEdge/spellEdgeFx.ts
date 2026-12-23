/**
 * EDGE FIRE, playing it (R-SPELL-EDGE-FIRE-01): the one effect for "your spells got stronger", whatever did it and in every phase. The
 * picture is `spellEdgeDraw.ts`, the numbers `spellEdgeNumber.ts`, where it starts `spellEdgeSource.ts`. It adds no time to anything.
 *
 * PERF: one draw call however many spells are held. Scenes are pooled and the shader linked at boot (`warmSpellEdge`). A card is measured
 * once, as the play opens; numbers are painted one a frame, before they are needed.
 */
import { Container } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { handCardElement, spellScalesWithSpellPower } from '../handBuffFx';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { sfx, type SfxHandle } from '../sfx';
import { toScreen, toStage, xToStage, yToStage } from '../stage';
import { StudyCard } from '../studyCast/studyCard';
import { ABOVE, type Aim, cardPose, drawStudy, HH, HW, SMALL, STUDY } from '../studyCast/studyDraw';
import { drawSpellEdge, gainNumber, type Giver, giverScale, HAND_W, hitAt, lerp, openAt, reachAt, SPELL_CARD, SPELL_EDGE, SPELL_FIRE, type Spell, spellLift, spellNumber, spellScale, UNIT_W } from './spellEdgeDraw';
import { EdgeNumber, type Pair } from './spellEdgeNumber';
import { spellBuffSourceEl } from './spellEdgeSource';
import { spellValue } from './spellEdgeValue';

/** Above this playback speed (a Skip) nothing is drawn. */
const MAX_SPEED = 8;
const POOL_MAX = 3;
/** A second gain from the same source this soon after the first is the same moment, and joins it. */
const JOIN_MS = 80;
/** Picture units: how far apart the hand opens (each card, and in all), and how big the numbers are. */
const SPREAD = 36, SPREAD_ALL = 230, SPELL_NUM = 39, GAIN_NUM = 54;
/** Half a hand card's plate, in picture units: where a card starts to cover the one before it. */
const PLATE = 93;
/** Two Quick Studies this close together ring once. */
const STUDY_SOUND_GAP = 120;

export interface SpellGain { attack: number; health: number }
export interface SpellEdgeOptions {
  /** The hand on screen. Only spells whose printed value moves are touched. */
  hand: readonly { uid: string; cardId: string }[];
  /** What raised it: a card's uid or one of the sim's anchors. */
  by?: string;
  /** Its element, where the caller knows it better (a fight). */
  el?: Element | null;
  speed?: number;
  /** In a fight: the gain shows at once and is gone before the swing. */
  fight?: boolean;
  /** Quick Study did it (R-FX-QUICK-STUDY-01): its card burns up first and passes the fire on. `at`: where you dropped it (screen px);
   *  none, and a small one jumps out of `by`. `foe`: an opponent's cast, so the card burns and none of your spells answer. */
  study?: { at?: { x: number; y: number }; foe?: boolean };
}

class Stage {
  readonly box = new Container();
  readonly layer = new FireLayer(SPELL_FIRE);
  private off: (() => void) | null = null;
  constructor() { this.box.addChild(this.layer.mesh); }
  mount(scale: number): void { this.box.scale.set(scale); this.off = pixiFx.mountLayer(this.box); }
  release(): void { this.off?.(); this.off = null; this.layer.clear(); }
  destroy(): void { this.release(); this.layer.destroy(); this.box.destroy(); }
}
interface Held { uid: string; cardId: string; follow: CardFollow; pose: Spell; gap: number; num: EdgeNumber | null; done: boolean }
interface Play { key: string; t: number; gain: SpellGain; open: number; spread: boolean; moves: (Animation | null)[]; spells: Held[]; painted: boolean; sound: SfxHandle | null; end: () => void }

const pool: Stage[] = [];
const numbers: EdgeNumber[] = [];
const live = new Set<Play>();
let studyRang = -Infinity;
export const spellEdgesLive = (): number => live.size;

const calm = (): boolean => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Can it be drawn now? No (a Skip, reduced motion, no canvas): the caller's plain cue stands in. */
export const canSpellEdge = (speed = 1): boolean => typeof document !== 'undefined' && pixiFx.renderer !== null && speed > 0 && speed <= MAX_SPEED && !calm();

const handRow = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-zone="hand"] .card[data-uid]')];
/** Moving the hand under a pointer that is busy there would pull the card away from it. */
const handBusy = (): boolean => document.querySelector('.dragcard, .row.hand:hover') !== null;

/** Your spells just gained `gain`. True when it is drawn. */
export function playSpellEdge(gain: SpellGain, o: SpellEdgeOptions): boolean {
  const speed = o.speed !== undefined && o.speed > 0 ? o.speed : 1, fight = o.fight === true;
  const study = o.study, foe = study?.foe === true;
  if ((!foe && gain.attack <= 0 && gain.health <= 0) || !canSpellEdge(speed)) return false;
  const key = `${o.by ?? ''}|${fight}`;
  for (const p of live) if (p.key === key && p.t < JOIN_MS && !p.painted) { p.gain = { attack: p.gain.attack + gain.attack, health: p.gain.health + gain.health }; return true; }

  // Quick Study opens before Edge Fire's own zero. In a fight its fire falls into the caster, and Edge Fire starts there; anywhere else it
  // falls straight into the spells, just as Edge Fire reaches them.
  const lead = study ? (fight ? STUDY.caster : STUDY.spells - SPELL_EDGE.first) : 0, t0 = study ? -lead - (study.at ? 0 : STUDY.pop) : 0, lit = !!study && !fight;
  const END = foe ? STUDY.end - lead : SPELL_EDGE.end;

  // ── hold of everything it touches, once ──
  const row = handRow(), found: Held[] = [];
  for (const c of o.hand) {
    if (!spellScalesWithSpellPower(c.cardId)) continue;
    const el = handCardElement(c.uid), follow = el && CardFollow.of(el);
    if (follow) found.push({ uid: c.uid, cardId: c.cardId, follow, pose: { x: 0, y: 0, s: 1, tilt: 0, cover: Infinity }, gap: Infinity, num: null, done: false });
  }
  const at = (h: Held): number => row.indexOf(h.follow.card);
  const spells = found.sort((a, b) => at(a) - at(b)), n = spells.length;
  const src = o.el ?? spellBuffSourceEl(o.by), isCard = !!src && (src.classList.contains('card') || src.querySelector('.card') !== null);
  const giverCard = isCard ? CardFollow.of(src) : null;
  const scale = n > 0 ? spells[0]!.follow.w / HAND_W : giverCard ? giverCard.w / UNIT_W : toScreen(1.2);
  const g: Giver = { x: 0, y: 0, s: 1, tilt: 0, rx: 0, ry: 0 };
  if (giverCard) { g.rx = (58 / UNIT_W) * (giverCard.w / scale); g.ry = (74 / 58) * g.rx; }
  else if (study?.at) { g.x = study.at.x / scale; g.y = study.at.y / scale; }
  else {
    // A rune's badge, the hero's power, the Equipment: all of them stay where they are. Nothing at all: from above the hand's middle.
    const r = (src ?? document.querySelector('[data-zone="tavern"]'))?.getBoundingClientRect();
    if (!r || r.width <= 0) { if (n === 0) return false; g.x = spells.reduce((s, h) => s + h.follow.x0, 0) / n / scale; g.y = spells[0]!.follow.y0 / scale - 230; }
    else { g.x = (r.left + r.width / 2) / scale; g.y = (r.top + r.height / 2) / scale; if (src) { g.rx = r.width / 2 / scale; g.ry = r.height / 2 / scale; } }
  }

  // ── the hand opens, and each spell takes its hit ──
  let from = 0;
  for (const p of live) { if (p.spread) from = Math.max(from, openAt(p.t, p.open)); for (const m of p.moves) m?.cancel(); p.moves = []; }
  const N = row.length, spread = n > 1 && !handBusy(), step = spread ? Math.min(SPREAD, SPREAD_ALL / Math.max(1, N - 1)) : 0, moves: (Animation | null)[] = [];
  const px = (u: number): number => toStage(u * scale);
  row.forEach((el, i) => {
    const j = spells.findIndex((h) => h.follow.card === el), dx = (i - (N - 1) / 2) * step;
    if (j < 0 && step === 0) return;
    const count = j < 0 ? 40 : 84, hit = j < 0 ? 0 : hitAt(j, n), frames: Keyframe[] = [];
    for (let k = 0; k <= count; k++) {
      const t = lerp(t0, END, k / count), b = t - hit, last = k === count;
      frames.push({ translate: last ? '0px 0px' : `${px(dx * openAt(t, from)).toFixed(2)}px ${(j < 0 ? 0 : px(spellLift(b))).toFixed(2)}px`, ...(j < 0 ? {} : { scale: last ? '1' : spellScale(b).toFixed(4) }) });
    }
    moves.push(moveCard(el, frames, END - t0, speed));
    const next = row[i + 1];
    if (j >= 0 && next) spells[j]!.gap = toScreen(next.offsetLeft - el.offsetLeft) / scale;
  });
  if (!fight && src) moves.push(moveCard(giverCard?.card ?? src, Array.from({ length: 31 }, (_, k) => ({ scale: k === 30 ? '1' : giverScale((440 * k) / 30).toFixed(4) })), 440, speed));

  // Two numbers side by side never touch: a packed hand gets smaller ones.
  let pitch = Infinity;
  for (let j = 1; j < n; j++) pitch = Math.min(pitch, (spells[j]!.follow.x0 - spells[j - 1]!.follow.x0) / scale + step * (at(spells[j]!) - at(spells[j - 1]!)));

  const stage = pool.pop() ?? new Stage();
  stage.mount(scale);
  const card = study ? StudyCard.make() : null, cardAt = { x: 0, y: 0 }, z = study?.at ? 1 : SMALL, aims: Aim[] = [];
  let over = false, gainNum: EdgeNumber | null = null;
  const give = (e: EdgeNumber | null): void => { if (e) { e.hide(); numbers.push(e); } };
  const play: Play = {
    key, t: t0, gain: { ...gain }, open: from, spread, moves, spells, painted: false, sound: null,
    end: () => {
      if (over) return;
      over = true;
      clearTimeout(wall); stop(); live.delete(play);
      for (const m of play.moves) m?.cancel();
      for (const h of spells) { give(h.num); h.num = null; }
      give(gainNum); gainNum = null;
      card?.drop();
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  const wall = setTimeout(() => play.end(), 6000); // a hidden tab stops the frame clock
  const gainAt = { x: 0, y: 0 }, poses = spells.map((h) => h.pose);
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    const t = play.t;
    if (t > END) { play.end(); return; }
    if (giverCard) { const { now } = giverCard.update(); g.x = now.x / scale; g.y = now.y / scale; g.s = now.s; g.tilt = now.tilt; }
    const k = spread ? openAt(t, from) : 0;
    for (const h of spells) {
      const { now } = h.follow.update(), p = h.pose;
      p.x = now.x / scale; p.y = now.y / scale; p.s = now.s * (h.follow.w / scale / HAND_W); p.tilt = now.tilt;
      p.cover = h.gap + step * k - PLATE;
    }
    const buf = stage.layer.buf;
    buf.reset();
    if (study) {
      const T = t + lead, from = study.at ? null : g;
      if (from) { // above its caster, and never off the screen
        cardAt.x = Math.min(window.innerWidth / scale - HW * z - 12, Math.max(HW * z + 12, g.x)); cardAt.y = Math.max(HH * z + 12, g.y - ABOVE);
      } else { cardAt.x = g.x; cardAt.y = g.y; }
      if (fight) { const a = (aims[0] ??= { x: 0, y: 0, hit: STUDY.caster }); a.x = g.x + Math.sin(g.tilt) * g.ry; a.y = g.y - Math.cos(g.tilt) * g.ry; }
      else for (let j = 0; j < n; j++) { const c = poses[j]!, a = (aims[j] ??= { x: 0, y: 0, hit: reachAt(j, n) + lead }), h = SPELL_CARD.h * c.s; a.x = c.x + Math.sin(c.tilt) * h; a.y = c.y - Math.cos(c.tilt) * h; }
      card?.pose(cardPose(T, cardAt, from), z, scale);
      drawStudy(buf, T, cardAt, z, from, aims, LITE_ART);
    }
    if (!foe) drawSpellEdge(buf, t, g, poses, LITE_ART, lit);
    stage.layer.commit();

    // ── the numbers: at most one painted a frame ──
    let painted = false;
    if (foe) return;
    const gp = gainNumber(lit ? t + lead - 25 : t, fight); // over the burnt card, 215 ms after it caught
    if (!play.painted && t > (fight ? 60 : lit ? 60 : SPELL_EDGE.meet - 60)) {
      play.painted = painted = true;
      gainNum = numbers.pop() ?? new EdgeNumber();
      gainNum.show(play.gain, px(GAIN_NUM));
      // Above the source's top edge, and never off the screen.
      gainAt.x = Math.min(window.innerWidth / scale - 80, Math.max(80, g.x)); gainAt.y = lit ? cardAt.y + 26 : Math.max(40, g.y - Math.min(g.ry, 77) - 23);
    }
    if (gainNum) { if (gp) gainNum.move(xToStage(gainAt.x * scale), yToStage((gainAt.y + gp.y) * scale), 0, 1, gp); else if (t > SPELL_EDGE.meet + 200) { give(gainNum); gainNum = null; } }
    for (let j = 0; j < n; j++) {
      const h = spells[j]!, b = t - hitAt(j, n) + 10;
      if (h.done || b < -60) continue;
      if (h.follow.gone || b > SPELL_EDGE.hold + 170) { give(h.num); h.num = null; h.done = true; continue; }
      if (!h.num) {
        if (painted) continue;
        painted = true;
        for (const q of live) if (q !== play) for (const old of q.spells) if (old.uid === h.uid && old.num) { give(old.num); old.num = null; old.done = true; }
        const v: Pair = spellValue(h.cardId, h.follow.card.querySelector('.desc')?.textContent ?? '', play.gain);
        const chars = [v.attack, v.health].reduce<number>((s, q) => s + (q === undefined ? 0 : String(q).length + 1), 0) + (v.attack !== undefined && v.health !== undefined ? 0.7 : 0);
        const size = Math.max(22, Math.min(SPELL_NUM, (SPELL_NUM * (pitch - 6)) / (SPELL_NUM * 0.6 * chars + 9)));
        h.num = numbers.pop() ?? new EdgeNumber();
        h.num.show(v, px(size));
      }
      const np = spellNumber(b);
      if (!np) continue;
      const p = h.pose, C = p.s * Math.cos(p.tilt), S = p.s * Math.sin(p.tilt);
      h.num.move(xToStage((p.x + C * np.x - S * np.y) * scale), yToStage((p.y + S * np.x + C * np.y) * scale), 0, p.s, np);
    }
  });
  live.add(play);
  if (study && performance.now() - studyRang >= STUDY_SOUND_GAP) {
    studyRang = performance.now();
    play.sound = sfx.studyCast(-(t0 + lead), foe ? [] : fight ? [STUDY.caster] : spells.map((_, j) => reachAt(j, n) + lead), speed);
  }
  return true;
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearSpellEdges(): void { for (const p of [...live]) { p.sound?.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the first scene built and its shader linked, and the numbers' canvases made. */
export function warmSpellEdge(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot !== 'over') return;
    setTimeout(() => { if (pool.length === 0) pool.push(new Stage()); pool[0]!.layer.link(renderer); }, 0);
  });
  sfx.warmStudyCast();
  setTimeout(() => { while (numbers.length < 5) numbers.push(new EdgeNumber()); }, 60);
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearSpellEdges); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __spellEdgeLive?: () => number }).__spellEdgeLive = spellEdgesLive;
  (window as unknown as { __spellEdgeT?: () => number[] }).__spellEdgeT = () => [...live].map((p) => Math.round(p.t));
}
