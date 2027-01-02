/**
 * WARHORN CAPTAIN, SOUND THE HORN, playing it (R-CAPTAIN-HORN-01, owner 2026-12-19). Replaces the Dwarf ribbon on every Dwarf his
 * Shout gives stats to: in the Shop, at Start and End of Turn and in a fight, on both sides. The picture is `hornDraw.ts`.
 *
 * `soundHorn` is asked once for everything one Captain gives and answers when each Dwarf is struck (ms at 1x from now, once for
 * every Shout): that is when its number goes up, and the answer is the same whether or not anything can be drawn. The Shop asks
 * one Dwarf at a time (`askHorn`); one asked for a moment later joins the Shout already under way.
 */
import { offSpot } from '../landingSpot';
import { pixiFx } from '../pixiFx';
import { HOLY_GOLD } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { onShopAction } from '../fx/actionPressure';
import { cardCentre, cardReady, CutCard, frameBox, levelBox, paintCard } from '../shardStream/cardCut';
import { sfx, type SfxHandle } from '../sfx';
import { toScreen, toStage } from '../stage';
import { captainPose, drawHorn, dwarfPose, HORN_CARD_W, STREAK_MS, struck, STRUCK_MS, type CardPose, type Pt, type Struck } from './hornDraw';
import { HORN, hornGap, hornHitAt } from './hornTiming';

/** Above this playback speed (a Skip) nothing is drawn; the numbers still land on time. */
const MAX_SPEED = 8;
const POOL_MAX = 2;
/** A Shout asked for before the last one's light has landed waits for it, but never longer than this (1x): a long chain lets go. */
const MAX_WAIT_MS = 3 * HORN.gap;
/** A Shout takes on another Dwarf until this long (ms at 1x) after it began: a beat hands its gains out one by one. */
const JOIN_MS = 370;

/** A card that is lit: its gold hot copy, and where it is in the play's units. */
interface Lit { el: Element; x: number; y: number; k: number; tilt: number; cut: CutCard; painted: boolean }
/** One Dwarf: struck by the first `fires` Shouts of its volley. `moved`: how many of those have moved its card. */
interface Target { d: Struck; lit: Lit; fires: number; moved: number }
/** Shouts going off one after another, `gap` apart. `begun`: how many have started. */
interface Volley { from: number; fires: number; gap: number; S: Pt; captain: Lit; targets: Target[]; begun: number; sounds: (SfxHandle | null)[] }
interface Play { key: Element; shop: boolean; stage: HornStage; t: number; scale: number; speed: number; volleys: Volley[]; lits: Map<Element, Lit>; /** When the Captain last began to blow. */ blew: number; end: () => void }

/** One play's drawing surface: the fire's two layers, with the lit cards under the glint. Pooled. */
class HornStage {
  readonly fire = new FireStage(HOLY_GOLD);
  private readonly cuts: CutCard[] = [];
  private used = 0;
  constructor() { this.addCut(); }
  private addCut(): CutCard {
    const c = new CutCard(HOLY_GOLD);
    this.fire.overBox.addChildAt(c.mesh, 0);
    this.cuts.push(c);
    return c;
  }
  cut(): CutCard { return this.cuts[this.used++] ?? this.lend(); }
  private lend(): CutCard { const c = this.addCut(); this.used = this.cuts.length; return c; }
  get firstCut(): CutCard { return this.cuts[0]!; }
  release(): void {
    this.fire.unmount();
    for (const c of this.cuts) { c.clear(); c.mesh.position.set(0, 0); c.mesh.rotation = 0; }
    this.used = 0;
  }
  destroy(): void { for (const c of this.cuts) c.destroy(); this.fire.destroy(); }
}

const pool: HornStage[] = [];
const live = new Set<Play>();
export const hornsLive = (): number => live.size;

interface Placed { el: Element; x: number; y: number; w: number; tilt: number }
/** Where a card lies on screen, and how far over it is tilted. `home`: where it will come to rest (a card just played is still
 *  sliding into its place in the Shop's row). */
function place(unit: Element, home = false): Placed | null {
  const el = unit.querySelector('.card') ?? unit;
  const css = typeof getComputedStyle === 'function' ? getComputedStyle(unit) : null;
  const m = /^matrix\(([^,]+),([^,]+)/.exec(css?.transform ?? ''), tilt = m ? Math.atan2(+m[2]!, +m[1]!) : 0, f = frameBox(el, levelBox(el, tilt));
  if (!f) return null;
  const at = { el, ...cardCentre(f), w: f.w, tilt }, parent = (unit as HTMLElement).offsetParent;
  const off = offSpot(unit);
  if (off.x !== 0 || off.y !== 0) { at.x += off.x; at.y += off.y; return at; }
  // The row makes room with `translate` (R-PERF-ROW-SLIDE-01), a card just dropped settles with `transform`.
  if (home && parent && (m || (css?.translate && css.translate !== 'none'))) {
    const p = parent.getBoundingClientRect(), r = unit.getBoundingClientRect(), h = unit as HTMLElement;
    at.x += p.left + toScreen(h.offsetLeft + h.offsetWidth / 2) - (r.left + r.width / 2);
    at.y += p.top + toScreen(h.offsetTop + h.offsetHeight / 2) - (r.top + r.height / 2);
  }
  return at;
}

const STEP = 1000 / 120;
/** A card's whole move as keyframes, ending flat at home. */
function keys(ms: number, scale: number, at: (t: number) => CardPose): Keyframe[] {
  const n = Math.round(ms / STEP);
  return Array.from({ length: n + 1 }, (_, i) => {
    if (i === n) return { scale: '1', rotate: '0rad', translate: '0px 0px' };
    const p = at((ms * i) / n);
    return { scale: p.s.toFixed(4), rotate: `${p.rot.toFixed(4)}rad`, translate: `${toStage(p.x * scale).toFixed(2)}px ${toStage(p.y * scale).toFixed(2)}px` };
  });
}

/** A struck Dwarf only punches in place, so `translate` is left alone: its row may still be sliding to make room for him. */
const PUNCH: Keyframe[] = keys(STRUCK_MS, 1, dwarfPose).map(({ scale }) => ({ scale: scale! }));

const volleyEnd = (v: Volley): number => v.from + (v.fires - 1) * v.gap + Math.max(HORN.end, ...v.targets.map((g) => g.d.hit + STRUCK_MS + 60));

function open(key: Element, scale: number, speed: number, shop: boolean): Play {
  const stage = pool.pop() ?? new HornStage();
  stage.fire.mount(scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false, wall: ReturnType<typeof setTimeout> | null = null;
  const play: Play = {
    key, shop, stage, t: 0, scale, speed, volleys: [], lits: new Map(), blew: -Infinity,
    end: () => {
      if (done) return;
      done = true;
      if (wall) clearTimeout(wall);
      stop();
      live.delete(play);
      stage.release();
      if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
    },
  };
  wall = setTimeout(() => play.end(), 12000 / Math.min(1, speed)); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    const { under, over } = stage.fire;
    under.buf.reset(); over.buf.reset();
    let busy = false;
    for (const v of play.volleys) {
      if (play.t >= volleyEnd(v)) continue;
      busy = true;
      for (let k = 0; k < v.fires; k++) {
        const t = play.t - v.from - k * v.gap;
        if (t < 0) break;
        if (k >= v.begun) begin(play, v, k);
        const hit = v.targets.filter((g) => k < g.fires);
        drawHorn(under.buf, over.buf, t, v.S, hit.map((g) => g.d));
        for (const g of hit) {
          if (g.moved > k || t < g.d.hit) continue;
          g.moved = k + 1;
          moveCard(g.lit.el, PUNCH, STRUCK_MS, speed);
        }
      }
    }
    if (!busy) { play.end(); return; }
    under.commit(); over.commit();
    light(play);
  });
  live.add(play);
  return play;
}

/** One Shout starts: its sound (one thump, however many Dwarves hear it) and the Captain's own card. */
function begin(play: Play, v: Volley, k: number): void {
  v.begun = k + 1;
  v.sounds.push(sfx.captainHorn(play.speed, v.targets.length > 0));
  // He rears back again out of whatever is left of the Shout before: never a jump to flat.
  const was = captainPose(play.t - play.blew);
  play.blew = play.t;
  moveCard(v.captain.el, keys(HORN.card, play.scale, (t) => {
    const p = captainPose(t), left = Math.max(0, 1 - t / 130) ** 2;
    return { ...p, rot: p.rot + was.rot * left, x: p.x + was.x * left, y: p.y + was.y * left, s: p.s + (was.s - 1) * left };
  }), HORN.card, play.speed);
}

/** The cards themselves lighting up. One card is copied per frame, well before its light is due. */
function light(play: Play): void {
  const glow = new Map<Lit, CardPose>();
  const add = (l: Lit, p: CardPose): void => { const g = glow.get(l); if (!g || p.flash > g.flash) glow.set(l, p); };
  for (const v of play.volleys) {
    for (let k = 0; k < v.fires; k++) {
      const t = play.t - v.from - k * v.gap;
      if (t < 0) break;
      add(v.captain, captainPose(t));
      for (const g of v.targets) if (k < g.fires) add(g.lit, dwarfPose(t - g.d.hit));
    }
  }
  let painting = true;
  for (const [l, p] of glow) {
    if (painting && !l.painted && cardReady(l.el)) {
      painting = false;
      l.painted = true;
      l.cut.setCard(paintCard(l.el, true, levelBox(l.el, l.tilt)), pixiFx.renderer);
    }
    l.cut.mesh.position.set(l.x + p.x, l.y + p.y);
    l.cut.mesh.rotation = l.tilt + p.rot;
    l.cut.drawLit(0, 0, l.k * p.s, p.flash, p.tint);
  }
}

const litAt = (play: Play, p: Placed): Lit => {
  let l = play.lits.get(p.el);
  if (!l) { l = { el: p.el, x: p.x / play.scale, y: p.y / play.scale, k: p.w / HORN_CARD_W / play.scale, tilt: p.tilt, cut: play.stage.cut(), painted: false }; play.lits.set(p.el, l); }
  return l;
};

export interface HornDwarf { el: Element; /** How many of the Captain's Shouts gave to it (Drakko: 2). */ count?: number }
export interface HornOpts { speed?: number; /** How many times he Shouts, when that is more than any Dwarf was given to. */ fires?: number; shop?: boolean }
/**
 * Sound the horn for these Dwarves (none: he blows it alone). `captain` and each `el` are the cards' units on screen. Returns, for
 * each Dwarf, when it is struck (ms at 1x from now, once per Shout), or null when the Captain cannot be found on screen.
 */
export function soundHorn(captain: Element, dwarves: readonly HornDwarf[], o: HornOpts = {}): number[][] | null {
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1, shop = o.shop === true;
  const at = place(captain, shop), all = dwarves.map((a) => place(a.el, shop));
  if (!at) return null;
  let play = [...live].find((p) => p.key === captain && p.speed === speed) ?? null;
  // A Shout into a picture already playing keeps its scale: a Dwarf still punching from the one before measures too wide.
  const scale = play?.scale ?? (all.find((p) => p !== null) ?? at).w / HORN_CARD_W, S = { x: at.x / scale, y: at.y / scale };
  const counts = dwarves.map((a) => Math.max(1, a.count ?? 1)), fires = Math.max(1, o.fires ?? 1, ...counts), gap = hornGap(fires);

  const last = play?.volleys[play.volleys.length - 1], wait = play && last ? last.from + last.fires * last.gap - play.t : 0;
  const start = Math.min(MAX_WAIT_MS, Math.max(0, wait));
  const aim = all.map((p, i) => (p ? struck(S, { x: p.x / scale, y: p.y / scale }, i) : null));
  const out = counts.map((n, i) => Array.from({ length: n }, (_, k) => start + k * gap + (aim[i]?.hit ?? hornHitAt(0))));
  if (pixiFx.renderer === null || speed > MAX_SPEED || wait > MAX_WAIT_MS) return out;
  play ??= open(captain, scale, speed, shop);
  const to = play, targets = aim.flatMap((d, i): Target[] => (d ? [{ d, lit: litAt(to, all[i]!), fires: counts[i]!, moved: 0 }] : []));
  play.volleys.push({ from: play.t + start, fires, gap, S, captain: litAt(play, at), targets, begun: 0, sounds: [] });
  return out;
}

// ───────────────────────────────────────────── the Shop ─────────────────────────────────────────────
const boardUnit = (uid: string): Element | null => document.querySelector(`[data-zone="warband"] [data-uid="${uid}"]`);
/** This Dwarf hears the Shout already under way, if it has not been given to by it yet. When it is struck, or null. */
function joinHorn(captain: Element, dwarf: Element, fires: number): number[] | null {
  const play = [...live].find((p) => p.key === captain && p.speed === 1), v = play?.volleys[play.volleys.length - 1];
  if (!play || !v || play.t - v.from > JOIN_MS) return null;
  const at = place(dwarf, true);
  if (!at || v.targets.some((g) => g.lit.el === at.el)) return null;
  const d = struck(v.S, { x: at.x / play.scale, y: at.y / play.scale }, v.targets.length);
  d.hit = Math.max(d.hit, play.t - v.from + STREAK_MS); // asked for late: its streak still has to run
  v.targets.push({ d, lit: litAt(play, at), fires, moved: 0 });
  if (fires > v.fires) { v.fires = fires; if (v.begun < 2) v.gap = hornGap(fires); }
  return Array.from({ length: fires }, (_, k) => v.from + k * v.gap + d.hit - play.t);
}
/**
 * Outside a fight each gain arrives on its own. Strikes this Dwarf with the Shout already under way when there is one, and returns
 * when each of the `fires` Shouts lands on it (ms from now). Null when the Captain or the Dwarf is not on the board (the caller
 * keeps the stock ribbon).
 */
export function askHorn(captainUid: string, dwarfUid: string, fires = 1): number[] | null {
  if (typeof document === 'undefined') return null;
  const captain = boardUnit(captainUid), dwarf = boardUnit(dwarfUid);
  if (!captain || !dwarf) return null;
  return joinHorn(captain, dwarf, fires) ?? soundHorn(captain, [{ el: dwarf, count: fires }], { shop: true })?.[0] ?? null;
}
/** A Shout in the Shop with no other Dwarf to hear it: he blows the horn all the same. */
export function hornAlone(captainUid: string, fires: number): void {
  const captain = typeof document === 'undefined' ? null : boardUnit(captainUid);
  if (captain) soundHorn(captain, [], { shop: true, fires });
}
// Rapid Shop input (R-PERF-APM-01): a Shout of an earlier action that has not gone off yet does not.
onShopAction((rapid) => {
  if (!rapid) return;
  for (const p of live) if (p.shop) for (const v of p.volleys) v.fires = Math.max(1, v.begun);
});

/** End every Shout now, with its sound: a seek, a reset, the hard stop. */
export function clearHorns(): void {
  for (const p of [...live]) {
    for (const v of p.volleys) for (const h of v.sounds) h?.stop();
    p.end();
  }
}

let warmed = false;
/** WARM-UP, once at boot: the shaders compiled and the sounds decoded before his first Shout. */
export function warmCaptainHorn(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmCaptainHorn();
  const stage = (): HornStage => { if (pool.length === 0) pool.push(new HornStage()); return pool[0]!; };
  setTimeout(stage, 0);
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      const s = stage();
      if (slot === 'under') { s.fire.under.link(renderer); return; }
      s.fire.over.link(renderer); s.firstCut.link(renderer);
    }, 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearHorns); });
}

// DEV / perf bench: how many are on screen, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __hornLive: hornsLive, __horn: soundHorn });
}
