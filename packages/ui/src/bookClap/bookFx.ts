/**
 * CLAP SHUT, playing it (R-FX-FRONT-TO-BACK-01): Front to Back, whoever casts it and in every phase. The picture is `bookDraw.ts`, its
 * pages `pageMesh.ts`, the sound `bookMix.ts`, when it claps `bookTiming.ts`. It adds no time to anything: a number goes up as the book
 * claps, and the caller is told when that is.
 *
 * PERF: three draw calls a play. Scenes are pooled, the shaders linked and the pages on the GPU at boot. A card is measured once.
 */
import { offFrom } from '../cardCarry';
import { CardFollow } from '../cardFollow';
import { FireStage, moveCard } from '../felFire/fireStage';
import { LITE_ART } from '../phoneArt';
import { pixiFx } from '../pixiFx';
import { sfx, type SfxHandle } from '../sfx';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { toStage } from '../stage';
import { BOOK_FUEL, bookEnd, bookPic, type BookPic, CLAP_KICK_MS, clapScale, clapShake, drawBook, drawHeld, heldScale, UNIT } from './bookDraw';
import { bookMix } from './bookMix';
import { CLAP_AGAIN, clapAt, HELD_AFTER, HELD_MS, type Strength, strengthOf, strengthOfAll } from './bookTiming';
import { loadPages, PageMesh, pagesReady } from './pageMesh';

const POOL_MAX = 3;
/** More than this at once and a new one only lands its number. */
const LIVE_MAX = 4;
const SHAKE_MS = 320;
const ORIGIN = { x: 0, y: 0 };

/** Can it be drawn now? No (a Skip, reduced motion, no canvas, no pages): the spell's plain look stands in. */
export const canBook = (speed = 1): boolean => pagesReady() && canSpellEdge(speed);

export interface BookOpts {
  speed?: number;
  /** Start this long from now (ms at 1x). */
  delayMs?: number;
  /** The copies of the spell you hold, asked for when they take the improvement. Leave out for an opponent's cast. */
  held?: () => readonly (HTMLElement | null)[];
}
interface Scene { stage: FireStage; pages: PageMesh }
interface HeldLit { follow: CardFollow; dx: number; dy: number; w: number }
interface Play { card: HTMLElement; follow: CardFollow; t: number; scale: number; speed: number; pic: BookPic; hit: number; held: HeldLit[] | null; ask: BookOpts['held']; sound: SfxHandle | null; end: () => void }

const pool: Scene[] = [];
const live = new Set<Play>();
export const booksLive = (): number => live.size;
function fresh(): Scene {
  const stage = new FireStage(BOOK_FUEL), pages = new PageMesh();
  stage.overBox.addChildAt(pages.mesh, 0); // the light lies on the pages, and both on the card
  return { stage, pages };
}

const kicks: Keyframe[][] = [];
const kickFrames = (s: Strength): Keyframe[] => (kicks[s] ??= Array.from({ length: 47 }, (_, i) => ({ scale: i === 46 ? '1' : clapScale((CLAP_KICK_MS * i) / 46, s).toFixed(4) })));
let nudge: Keyframe[] | null = null;
const heldFrames = (): Keyframe[] => (nudge ??= Array.from({ length: 41 }, (_, i) => ({ scale: i === 40 ? '1' : heldScale((400 * i) / 40).toFixed(4) })));
/** The table's small shake, worn by the two rows (the compositor runs it alone). */
function shakeRows(s: Strength, scale: number, speed: number): void {
  const n = 32, frames = Array.from({ length: n + 1 }, (_, i): Keyframe => { const p = clapShake((SHAKE_MS * i) / n, s); return { translate: `${toStage(p.x * scale).toFixed(2)}px ${toStage(p.y * scale).toFixed(2)}px` }; });
  for (const row of document.querySelectorAll(".zone[data-zone='tavern'] .row, .zone[data-zone='warband'] .row")) moveCard(row, frames, SHAKE_MS, speed);
}

/** Your copies, measured once as they light up: where the number is on each. */
function lightHeld(play: Play): HeldLit[] {
  const out: HeldLit[] = [];
  for (const el of play.ask?.() ?? []) {
    const follow = el && CardFollow.of(el), desc = el?.querySelector('.desc'), text = ([...(desc?.querySelectorAll('*') ?? [])].find((e) => /^\+\d+\/\+\d+/.test(e.textContent ?? '')) ?? desc)?.getBoundingClientRect();
    if (!el || !follow || !text || text.width === 0) continue;
    const { x, y } = follow.now;
    out.push({ follow, dx: text.left + text.width / 2 - x, dy: text.top + text.height / 2 - y, w: Math.min(76, (text.width / play.scale) * 0.9) });
    follow.own(moveCard(el, heldFrames(), 400, play.speed));
  }
  return out;
}

function open(follow: CardFollow, s: Strength, o: BookOpts, speed: number): Play {
  const scene = pool.pop() ?? fresh(), { stage, pages } = scene, scale = follow.w / UNIT, delay = Math.max(0, o.delayMs ?? 0), pic = bookPic(s), { off } = pic.home;
  stage.mount(scale);
  let over = false;
  const play: Play = {
    card: follow.card, follow, t: -delay, scale, speed, pic, hit: 0, held: null, ask: o.held, sound: null,
    end: () => {
      if (over) return;
      over = true;
      clearTimeout(wall); stop(); live.delete(play);
      pages.clear(); stage.unmount();
      if (pool.length < POOL_MAX) pool.push(scene); else { stage.overBox.removeChild(pages.mesh); pages.destroy(); stage.destroy(); }
    },
  };
  const wall = setTimeout(() => play.end(), 9000 + delay); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * (speed / Math.max(0.01, pixiFx.getTimeScale())); // the FX clock already carries a Skip's extra speed
    const { t } = play, heldAt = pic.claps[pic.claps.length - 1]! + HELD_AFTER;
    if (t > Math.max(bookEnd(pic), play.ask ? heldAt + HELD_MS : 0)) { play.end(); return; }
    offFrom(off, follow.update().now, ORIGIN, scale);
    while (play.hit < pic.claps.length && t >= pic.claps[play.hit]!) {
      const p = pic.power[play.hit]!;
      play.hit += 1;
      if (!follow.gone) follow.own(moveCard(follow.card, kickFrames(p), CLAP_KICK_MS, speed));
      shakeRows(p, scale, speed);
    }
    const a = stage.over.buf, b = stage.under.buf;
    a.reset(); b.reset(); pages.buf.reset();
    if (t >= 0) drawBook(pages.buf, a, b, t, pic, LITE_ART);
    if (play.ask && t >= heldAt) {
      play.held ??= lightHeld(play);
      for (const h of play.held) { const { now, gone } = h.follow.update(); if (!gone) drawHeld(a, t - heldAt, (now.x + h.dx) / scale, (now.y + h.dy) / scale, h.w); }
    }
    stage.over.commit(); stage.under.commit(); pages.commit();
  });
  live.add(play);
  // Its sound once every cast of this moment has been asked for.
  queueMicrotask(() => { if (!over) play.sound = sfx.bookClap(delay, bookMix(s, pic.claps, play.ask ? pic.claps[pic.claps.length - 1]! + HELD_AFTER : null), speed); });
  return play;
}

/**
 * Clap the book on `el`, once for each cast in `gains` (the stats that cast gave, Attack and Health together). Returns when each number
 * goes up (real ms from now), or null when it cannot be drawn. A minion with a book on it already gets the new claps on that one.
 */
export function clapBook(el: Element | null | undefined, gains: readonly number[], o: BookOpts = {}): number[] | null {
  const speed = o.speed !== undefined && o.speed > 0 ? o.speed : 1;
  if (!el || gains.length === 0) return null;
  if (!canBook(speed)) { if (!pagesReady()) void loadPages(); return null; }
  const follow = CardFollow.of(el);
  if (!follow) return null;
  let play: Play | undefined;
  for (const p of live) if (p.card === follow.card && p.t < p.pic.claps[p.pic.claps.length - 1]!) play = p;
  if (!play) { if (live.size >= LIVE_MAX) return null; play = open(follow, strengthOfAll(gains), o, speed); }
  const { pic, t } = play, out: number[] = [];
  for (const g of gains) {
    const n = pic.claps.length, at = n === 0 ? clapAt(pic.s, 0) : pic.claps[n - 1]! + CLAP_AGAIN;
    pic.claps.push(at); pic.power.push(strengthOf(g));
    out.push(Math.max(0, at - t) / speed);
  }
  return out;
}

/** End every play now: a seek, a reset, the hard stop. */
export function clearBooks(): void { for (const p of [...live]) { p.sound?.stop(); p.end(); } }

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the scenes built, their shaders linked and its pages on the GPU, its sounds decoded. */
export function warmBook(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => {
      if (pool.length === 0) for (let i = 0; i < (LITE_ART ? 1 : POOL_MAX); i++) pool.push(fresh()); // one cast often buffs two
      for (const s of pool) { if (slot === 'under') s.stage.under.link(renderer); else { s.stage.over.link(renderer); s.pages.link(renderer); } }
    }, 0);
  });
  sfx.warmBookClap();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearBooks); });
}

// DEV / perf bench: how many plays are on screen, and where each is. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __bookT?: () => number[] }).__bookT = () => [...live].map((p) => Math.round(p.t));
}
