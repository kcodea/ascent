/**
 * SHOP BUFFS in a fight, playing them (R-SHOP-STIR-02, owner 2026-12-20). The picture is `fightDraw.ts` + `popArt.ts`, where it goes
 * is `fightPlan.ts`, the light along the board's edge is `edgeLight.ts`.
 *
 * One pop-up for each giver. A further buff from the same giver while its pop-up is up joins it: the mist goes round again and the
 * numbers step up. Nothing waits for it and no outcome depends on it.
 */
import { Container, type Renderer } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { pixiFx } from '../pixiFx';
import { FireLayer } from '../felFire/fireMesh';
import { sfx, type SfxHandle } from '../sfx';
import { RY, STIR_PURPLE } from './stirDraw';
import { buildPop, drawPop, type Pop, popEnd } from './fightDraw';
import { FELT, popSpot, type PopPlan, type Rect } from './fightPlan';
import { PopArt, popFont } from './popArt';
import { clearEdgeLights, lightEdge, warmEdgeLight } from './edgeLight';
import { fightStirMix } from '../shopStirFight/fightMix';
import { POP } from './stirTiming';
import { warmDraw } from './warmDraw';

/** Above this playback speed (a Skip) nothing is drawn. */
const MAX_SPEED = 8;
const POOL_MAX = 2, LIVE_MAX = 5;

class PopStage {
  readonly back = new FireLayer(STIR_PURPLE);
  readonly mid = new FireLayer(STIR_PURPLE);
  readonly front = new FireLayer(STIR_PURPLE);
  readonly art = new PopArt();
  private readonly underBox = new Container();
  private readonly overBox = new Container();
  /** The medallions lie over everything else in the fight: the skull that bursts out of a fallen giver, its last damage number. */
  private readonly topBox = new Container();
  private offs: (() => void)[] = [];
  constructor() {
    this.underBox.addChild(this.back.mesh);
    this.overBox.addChild(this.mid.mesh, this.art.word, this.front.mesh);
    this.topBox.addChild(this.art.medals);
  }
  at(x: number, y: number, scale: number): void { for (const b of [this.underBox, this.overBox, this.topBox]) { b.position.set(x, y); b.scale.set(scale); } }
  mount(x: number, y: number, scale: number): void {
    this.at(x, y, scale);
    this.offs = [pixiFx.mountLayer(this.underBox, 'under'), pixiFx.mountLayer(this.overBox), pixiFx.mountLayer(this.topBox, 'above')];
  }
  /** Compile and draw once on this canvas, off the play path. */
  link(renderer: Renderer, slot: string): void {
    if (slot === 'above') { this.art.upload(renderer); return; }
    const layers = [this.back, this.mid, this.front], pop = buildPop(false, { x: 0, y: 43 });
    if (slot === 'under') this.back.link(renderer); else { this.mid.link(renderer); this.art.upload(renderer); }
    warmDraw(renderer, slot === 'under' ? this.underBox : this.overBox, () => { drawPop(this.back.buf, this.mid.buf, this.front.buf, POP.hit + 60, pop, [{ at: 0 }]); for (const l of layers) l.commit(); }, () => { for (const l of layers) l.clear(); });
  }
  release(): void {
    for (const off of this.offs) off();
    this.offs = [];
    for (const l of [this.back, this.mid, this.front]) l.clear();
    this.art.hide();
  }
  destroy(): void { this.release(); for (const l of [this.back, this.mid, this.front]) l.destroy(); this.underBox.destroy({ children: true }); this.overBox.destroy({ children: true }); this.topBox.destroy({ children: true }); }
}

interface Fire { at: number; attack: number; health: number; begun: boolean; hit: boolean }
interface Play { key: string; pop: Pop; t: number; fires: Fire[]; sounds: SfxHandle[]; end: () => void }
const pool: PopStage[] = [];
const live = new Set<Play>();
let hits = 0;

/** Where a board art (the fight's, or the Shop's) lies on screen. Measured once a play, never per frame. */
export function boardArt(shop = false): Rect | null {
  const host = document.querySelector(shop ? '.boardbg:not(.boardbg--combat)' : '.boardbg--combat.shown');
  if (!host) return null;
  const probe = document.createElement('i');
  probe.style.cssText = 'position:absolute;visibility:hidden;left:var(--_board-l);top:var(--_board-tt);width:var(--_board-w);height:var(--_board-hh)';
  host.appendChild(probe);
  const r = probe.getBoundingClientRect();
  probe.remove();
  return r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}

export interface PopAsk extends PopPlan {
  /** The giver's place on the board (screen px), or where it fell, and the width of a card's frame there. */
  giver: { x: number; y: number }; cardW: number;
  /** The giver on the board: the pop-up stays above it wherever it goes. None for one that has fallen: it stays where that was. */
  unit?: Element | null;
  /** The middle of the opponent's row, or null with nobody left. */
  foeY: number | null;
  /** It gave this as it died. */
  fell?: boolean;
  speed?: number; /** Start this long (ms at 1x) from now. */ delayMs?: number;
}

/** Play one giver's Shop buffs. */
export function playPop(o: PopAsk): void {
  const speed = o.speed !== undefined && o.speed > 0 && Number.isFinite(o.speed) ? o.speed : 1, delay = Math.max(0, o.delayMs ?? 0);
  if (typeof document === 'undefined' || pixiFx.renderer === null || speed > MAX_SPEED || o.fires.length === 0 || o.cardW <= 0) return;
  const key = `${o.uid}:${o.one ? 1 : 3}`;
  const fires = (from: number): Fire[] => o.fires.map((f) => ({ ...f, at: from + f.at, begun: false, hit: false }));
  for (const p of live) {
    if (p.key !== key || p.t + delay > p.fires[p.fires.length - 1]!.at + POP.out) continue;
    p.fires.push(...fires(Math.max(p.t + delay, p.fires[p.fires.length - 1]!.at + 1)));
    return;
  }
  if (live.size >= LIVE_MAX) return;
  const art = boardArt(), felt = art && { left: art.x + art.w * FELT.left, right: art.x + art.w * FELT.right };
  const spot = popSpot(o.giver, o.cardW / 190, o.foeY, o.one, felt), giver = CardFollow.of(o.unit);
  const stage = pool.pop() ?? new PopStage();
  stage.mount(spot.x, spot.y, spot.scale);
  const rate = speed / Math.max(0.01, pixiFx.getTimeScale()); // the FX clock already carries a Skip's extra speed
  let done = false;
  const play: Play = {
    key, t: -delay, fires: fires(0), sounds: [],
    pop: buildPop(o.one, { x: (spot.from.x - spot.x) / spot.scale, y: (spot.from.y - spot.y) / spot.scale }, o.fell),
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
  const wall = setTimeout(() => play.end(), 8000 / Math.min(1, speed) + delay / speed); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    play.t += dt * rate;
    const { t } = play;
    if (t < 0) return;
    if (t > popEnd(play.fires[play.fires.length - 1]!.at)) { play.end(); return; }
    if (giver) {
      // As far over the top of its card as it began, wherever the card is and however big it is drawn.
      const { now, x0, y0 } = giver.update(), dx = now.x - x0, s = popSpot({ x: o.giver.x + dx, y: o.giver.y }, o.cardW / 190, o.foeY, o.one, felt);
      stage.at(s.x, spot.y + now.y - y0 - ((now.s - 1) * RY * o.cardW) / 190, s.scale);
      play.pop.giver.off!.dx = (s.from.x - s.x) / s.scale - play.pop.from.x; // held in by the edge of the board, the mist still leaves the card
    }
    let attack = 0, health = 0;
    for (const f of play.fires) {
      if (!f.begun && t >= f.at) { f.begun = true; hits++; const s = sfx.shopStir(fightStirMix(o.one), speed); if (s) play.sounds.push(s); }
      if (!f.hit && t >= f.at + POP.hit) { f.hit = true; if (art) lightEdge(art, rate); }
    }
    for (const l of [stage.back, stage.mid, stage.front]) l.buf.reset();
    const d = drawPop(stage.back.buf, stage.mid.buf, stage.front.buf, t, play.pop, play.fires);
    for (const l of [stage.back, stage.mid, stage.front]) l.commit();
    for (let i = 0; i < d.medal.landed; i++) { attack += play.fires[i]!.attack; health += play.fires[i]!.health; }
    stage.art.draw(d.word, d.medal, attack, health);
  });
  live.add(play);
}

/** End every pop-up now, with its sound and the light on the board's edge. */
export function clearPops(): void {
  for (const p of [...live]) { for (const s of p.sounds) s.stop(); p.end(); }
  clearEdgeLights();
}

let warmed = false;
/** WARM-UP, once at boot: the shaders linked, one stage built, the word painted and the edge maps on the GPU before the first one. */
export function warmPops(): void {
  if (warmed || typeof document === 'undefined') return;
  warmed = true;
  const stage = (): PopStage => { if (pool.length === 0) pool.push(new PopStage()); return pool[0]!; };
  pixiFx.onRendererReady((renderer, slot) => {
    void popFont().then(() => setTimeout(() => stage().link(renderer, slot), 0));
    if (slot === 'under') setTimeout(() => warmEdgeLight(renderer), 0);
  });
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearPops); });
}

// DEV / perf bench: how many have gone off, and a way to set one off. Stripped from player builds.
if ((import.meta.env.DEV || import.meta.env.VITE_PERF_BENCH === '1') && typeof window !== 'undefined') {
  Object.assign(window as unknown as Record<string, unknown>, { __stirFightHits: () => hits, __pop: playPop });
}
