/**
 * SHARD STREAM, the play (R-FX-CONSUME-SHARDS-01, owner 2026-12-18: "Build it"): every Consume in the Shop and at End of Turn,
 * a Shop minion or a Fodder, eaten by a Demon or by the Starform (starlight blue). The picture is `shardDraw.ts`, the card it
 * cuts up is `cardCut.ts`, and the light is the fel fire's surface. This file owns WHEN it plays and what must be given back.
 *
 * The caller has already put a copy of the meal on the board (Recruit's `.fodderghost`). It quivers, and on the burst the copy
 * is hidden and its 18 pieces are drawn instead, on the same frame. `SHARD.hit` is when the number goes up.
 *
 * PERF: stages and cards are POOLED and their shaders linked at boot (`warmShardStream`). A play is one draw call behind the
 * minions and, in front, one for the light plus one per card. Boxes are read when it starts and twice more (a minion played
 * this moment is still sliding into place). Cards are painted one per frame during the wind up, before the burst needs them.
 */
import { Container } from 'pixi.js';
import { pixiFx } from '../pixiFx';
import { FireLayer, IMP, STARLIGHT, type Fuel } from '../felFire/fireMesh';
import { moveCard } from '../felFire/fireStage';
import { LITE_ART } from '../phoneArt';
import { sfx, type SfxHandle } from '../sfx';
import { toStage } from '../stage';
import { cardCentre, cardReady, CutCard, frameBox, paintCard } from './cardCut';
import { biteOf, CARD_W, drawEater, drawMeal, eaterOf, eaterPose, FULL, LIGHT, mealPose, piecePose, SHARD, type Bite, type Eater, type Pt } from './shardDraw';

export { SHARD } from './shardDraw';

/** One meal: the copy of it on the board, and who eats it (null: nobody is on screen, so it streams down and away). */
export interface ShardMeal { ghost: HTMLElement; eater: Element | null; pop?: boolean }

// ───────────────────────────────────────────── the pools ─────────────────────────────────────────────
class Stage {
  readonly over: FireLayer;
  readonly under: FireLayer;
  readonly overBox = new Container();
  readonly underBox = new Container();
  readonly cards = new Container();
  private offs: Array<() => void> = [];
  constructor(readonly fuel: Fuel) {
    this.over = new FireLayer(fuel); this.under = new FireLayer(fuel);
    this.overBox.addChild(this.cards, this.over.mesh);
    this.underBox.addChild(this.under.mesh);
  }
  mount(k: number): void {
    this.overBox.scale.set(k); this.underBox.scale.set(k);
    this.offs = [pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.underBox, 'under')];
  }
  unmount(): void {
    for (const off of this.offs) off();
    this.offs = [];
    this.over.clear(); this.under.clear();
  }
  destroy(): void { this.over.destroy(); this.under.destroy(); this.overBox.destroy({ children: true }); this.underBox.destroy(); }
}
const STAGES_MAX = 3, CUTS_MAX = 8;
const stages = new Map<Fuel, Stage[]>([[IMP, []], [STARLIGHT, []]]);
const cuts = new Map<Fuel, CutCard[]>([[IMP, []], [STARLIGHT, []]]);
const live = new Set<() => void>();
export const shardStreamsLive = (): number => live.size;
export const shardStreamsPooled = (): number => [...stages.values()].reduce((n, p) => n + p.length, 0);

// ───────────────────────────────────────────── one play ─────────────────────────────────────────────
interface Mouth { el: Element; ea: Eater; card: CutCard; x: number; y: number }

/** Play one Consume: every meal eaten at this moment. Returns a stop. */
export function playShardStream(meals: readonly ShardMeal[], opts: { star?: boolean; sound?: boolean } = {}): () => void {
  if (typeof document === 'undefined' || meals.length === 0) return () => {};
  const sound: SfxHandle | null = opts.sound === false ? null : sfx.consumeStream();
  const boxes = meals.map((m) => frameBox(m.ghost.querySelector('.card') ?? m.ghost));
  const first = boxes.find((b) => b);
  const moves: Array<Animation | null> = [];
  const hide = (): void => { for (const m of meals) m.ghost.style.visibility = 'hidden'; };
  if (!first || !pixiFx.renderer) { // nothing to draw on: the meal still goes, on time
    const timer = setTimeout(hide, SHARD.burst);
    return () => { clearTimeout(timer); sound?.stop(); };
  }
  const k = first.w / CARD_W, fuel = opts.star ? STARLIGHT : IMP;
  const at = (card: Element): Pt | null => { const b = frameBox(card), c = b && cardCentre(b); return c && { x: c.x / k, y: c.y / k }; };

  // who eats what
  const els = [...new Set(meals.map((m) => m.eater))], spots = new Map(els.map((el) => [el, el ? at(el) : null]));
  const bites: Bite[] = meals.map((m, i) => {
    const M = cardCentre(boxes[i] ?? first), from = { x: M.x / k, y: M.y / k };
    const E = spots.get(m.eater) ?? { x: from.x, y: from.y + 320 };
    return biteOf(from, E, i, meals.filter((o) => o.eater === m.eater).length);
  });
  const stage = stages.get(fuel)!.pop() ?? new Stage(fuel);
  const take = (): CutCard => { const c = cuts.get(fuel)!.pop() ?? new CutCard(fuel); stage.cards.addChild(c.mesh); return c; };
  const mouths: Mouth[] = els.flatMap((el, i) => {
    const E = el ? spots.get(el) : null;
    if (!el || !E) return [];
    const mine = bites.filter((_, j) => meals[j]!.eater === el), ea = eaterOf({ ...E }, mine, i);
    for (const b of mine) b.E = ea.E; // one point, shared: if the row is still sliding, the mist follows the card
    return [{ el, ea, card: take(), x: E.x, y: E.y }];
  });
  const plates = meals.map(take);
  stage.mount(k);

  // the cards' own moves, run by the browser's compositor
  const px = (v: number): string => `${toStage(v * k).toFixed(2)}px`;
  const film = (ms: number, pose: (t: number) => { x: number; y: number; s: number }): Keyframe[] => {
    const n = Math.ceil(ms / 16);
    return Array.from({ length: n + 1 }, (_, i) => { const p = i === n ? { x: 0, y: 0, s: 1 } : pose((i / n) * ms); return { translate: `${px(p.x)} ${px(p.y)}`, scale: p.s.toFixed(4) }; });
  };
  for (const m of mouths) moves.push(moveCard(m.el, film(SHARD.end, (t) => eaterPose(t, m.ea)), SHARD.end, 1));
  for (const m of meals) {
    moves.push(moveCard(m.ghost, film(SHARD.burst + 40, (t) => mealPose(Math.min(t, SHARD.burst))), SHARD.burst + 40, 1));
    if (m.pop && m.ghost.firstElementChild) moves.push(moveCard(m.ghost.firstElementChild, [{ scale: '0.75', opacity: 0 }, { scale: '1', opacity: 1 }], 120, 1));
  }

  // ONE CLOCK for the cards (the browser moves them) and the light (drawn here): both count from this frame. Left alone, a
  // browser move starts whenever its first picture is ready, and the light then runs ahead of the card it sits on.
  const clock = (): number | null => { const n = document.timeline?.currentTime; return typeof n === 'number' ? n : null; };
  const began = clock();
  if (began !== null) for (const a of moves) if (a) a.startTime = began;

  const density = LITE_ART || meals.length > 5 ? LIGHT : FULL;
  // painted one a frame: the eaters first (their light starts at once), then the meals
  const toPaint: Array<() => boolean> = [
    ...mouths.map((m) => (): boolean => { m.card.setCard(paintCard(m.el, true), pixiFx.renderer); return true; }),
    ...meals.map((m, i) => (): boolean => {
      const card = m.ghost.querySelector('.card') ?? m.ghost;
      if (!cardReady(card)) return false;
      plates[i]!.setCard(paintCard(card), pixiFx.renderer);
      return true;
    }),
  ];
  const rate = 1 / Math.max(0.01, pixiFx.getTimeScale());
  const looks = [110, 380];
  let t = 0, done = false, burst = false;
  const finish = (): void => {
    if (done) return;
    done = true;
    clearTimeout(wall);
    stop();
    hide();
    for (const a of moves) { try { a?.cancel(); } catch { /* gone with its card */ } }
    for (const c of [...mouths.map((m) => m.card), ...plates]) {
      stage.cards.removeChild(c.mesh);
      c.clear();
      if (cuts.get(fuel)!.length < CUTS_MAX) cuts.get(fuel)!.push(c); else c.destroy();
    }
    stage.unmount();
    if (stages.get(fuel)!.length < STAGES_MAX) stages.get(fuel)!.push(stage); else stage.destroy();
    live.delete(end);
  };
  const end = (): void => { if (!done) sound?.stop(); finish(); };
  const stop = pixiFx.addUpdater((dtMs) => {
    if (done) return;
    const now = clock();
    if (began !== null && now !== null) t = now - began;
    if (t >= SHARD.end) { finish(); return; }
    for (let n = toPaint.length > 8 ? 2 : 1; n > 0 && toPaint.length && t < SHARD.burst + 60; n--) { const job = toPaint.shift()!; if (!job()) toPaint.push(job); }
    if (looks.length && t >= looks[0]!) {
      looks.shift();
      for (const m of mouths) {
        const here = m.el.isConnected ? at(m.el) : null, p = eaterPose(t, m.ea);
        if (here && Math.hypot(here.x - p.x - m.x, here.y - p.y - m.y) > 3) { m.x = here.x - p.x; m.y = here.y - p.y; }
      }
    }
    for (const m of mouths) { m.ea.E.x += (m.x - m.ea.E.x) * 0.3; m.ea.E.y += (m.y - m.ea.E.y) * 0.3; }
    if (!burst && t >= SHARD.burst) { burst = true; hide(); }
    stage.over.buf.reset(); stage.under.buf.reset();
    for (const m of mouths) {
      const p = eaterPose(t, m.ea);
      m.card.drawLit(m.ea.E.x + p.x, m.ea.E.y + p.y, p.s, p.flash, p.tint);
    }
    bites.forEach((b, i) => {
      const plate = plates[i]!;
      if (!burst) { const p = mealPose(t); plate.drawLit(b.M.x + p.x, b.M.y + p.y, p.s, p.flash, 4); }
      else plate.drawPieces((j, out) => piecePose(t, j, b, out));
      drawMeal(stage.over.buf, stage.under.buf, t, b, density);
    });
    for (const m of mouths) drawEater(stage.over.buf, stage.under.buf, t, m.ea);
    stage.over.commit(); stage.under.commit();
    if (began === null) t += dtMs * rate;
  });
  const wall = setTimeout(finish, SHARD.end + 800); // a hidden tab stops the frame clock
  live.add(end);
  return end;
}

// ───────────────────────────────────────────── boot and teardown ─────────────────────────────────────────────
/** End every play now and give everything back. */
export function clearShardStreams(): void {
  for (const end of [...live]) end();
  live.clear();
}

let warmed = false;
/** WARM-UP, once at boot (`Game.tsx`): the sounds are fetched, one stage and the cards of a first bite are built, and both
 *  shaders are linked on the canvases they draw on, each in its own task. */
export function warmShardStream(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  sfx.warmConsume();
  for (const fuel of [IMP, STARLIGHT]) {
    pixiFx.onRendererReady((renderer, slot) => {
      if (slot === 'above') return;
      setTimeout(() => {
        const sp = stages.get(fuel)!, cp = cuts.get(fuel)!;
        if (sp.length === 0) sp.push(new Stage(fuel));
        sp[0]![slot === 'under' ? 'under' : 'over'].link(renderer);
        if (slot === 'under') return;
        while (cp.length < (fuel === IMP ? 4 : 2)) cp.push(new CutCard(fuel));
        setTimeout(() => cp[0]?.link(renderer), 0);
      }, 0);
    });
  }
  void pixiFx.ensureUnderSlot();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearShardStreams); });
}

// DEV / perf bench: how many plays are on screen. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  (window as unknown as { __shardsLive?: () => number }).__shardsLive = shardStreamsLive;
}
