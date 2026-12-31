/**
 * THE CORE'S TWO SCENES, playing them (R-FX-CORE-SHARD-01). The picture is `coreShardDraw.ts`, the sound `coreShardMix.ts`; `coreFace.ts` asks
 * for them when the Core's Shards or its Awakening change. A bought Shard is no longer in the Shop, so it comes out of the hero power (owner
 * 2026-12-27). It adds no wait to the rules: the socket fills as the Shard lands in it, the Core shows its new numbers as the power reaches it, and the Awakening choice opens after that.
 *
 * PERF: three draw calls of light and one small batch of crystals. Warmed only when a Core is first on screen (`warmCoreShards`).
 */
import { useEffect, useState } from 'react';
import { Container, Sprite, Texture } from 'pixi.js';
import { CardFollow } from '../cardFollow';
import { FireLayer } from '../felFire/fireMesh';
import { FireStage, moveCard } from '../felFire/fireStage';
import { pixiFx } from '../pixiFx';
import { sfx, type SfxHandle } from '../sfx';
import { canSpellEdge } from '../spellEdge/spellEdgeFx';
import { toStage } from '../stage';
import { CORE_FUEL, type CoreAt, DEALT, drawDealt, drawFeed, drawShard, drawStir, drawWake, FEED, feedPose, PAIR_GAP, type Pt, type Row, SHARD, shardColour, shardPose, type Sheets, STIR, stirPose, WAKE, wakePose } from './coreShardDraw';
import { type ShardUp, wearFeed } from './shardFeed';
import { GROW, grown, LEARN, type Learned, makeRoom, playLearned } from './coreCard';
import { dealtMix, feedMix, shardMix, stirMix, wakeMix } from './coreShardMix';

/** A Shard for sale: the box its arch is painted in is this wide in the Shop's own px. */
const SALE_UNIT = 155.2;
const UNIT = 134, POOL_MAX = 4, GEMS = 6;
const URLS = import.meta.glob('./gems/*.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
const art = new Map<string, Texture>();

/** One play's surfaces: light behind the cards, light behind the crystals, the crystals, light in front. */
class CoreStage {
  readonly fire = new FireStage(CORE_FUEL);
  readonly back = new FireLayer(CORE_FUEL);
  private readonly box = new Container();
  private readonly gems = Array.from({ length: GEMS }, () => ({ shadow: new Sprite(), body: new Sprite(), flash: new Sprite() }));
  private n = 0;
  readonly sheets: Sheets;
  constructor() {
    for (const g of this.gems) this.box.addChild(g.shadow);
    for (const g of this.gems) this.box.addChild(g.body);
    for (const g of this.gems) { g.flash.blendMode = 'add'; this.box.addChild(g.flash); }
    for (const g of this.gems) for (const s of [g.shadow, g.body, g.flash]) { s.anchor.set(0.5); s.visible = false; }
    this.fire.overBox.addChildAt(this.back.mesh, 0);
    this.fire.overBox.addChildAt(this.box, 1);
    this.sheets = { under: this.fire.under.buf, back: this.back.buf, over: this.fire.over.buf, gem: (id, x, y, z, rot, lift, flash) => {
      const g = this.gems[this.n], tex = art.get(id);
      if (!g || !tex) return;
      this.n += 1;
      const put = (s: Sprite, X: number, Y: number, k: number, tint: number, al: number): void => { s.texture = tex; s.visible = al > 0.01; s.position.set(X, Y); s.rotation = rot; s.width = s.height = z * k; s.tint = tint; s.alpha = al; };
      put(g.shadow, x + lift * 0.12, y + 6 + lift * 0.34, 1, 0, 0.42 * (1 - Math.min(0.6, lift / 260)));
      put(g.body, x, y, 1, 0xffffff, 1);
      put(g.flash, x, y, 1, 0xffffff, Math.min(1, flash));
    } };
  }
  begin(): void { this.n = 0; this.sheets.under.reset(); this.sheets.back.reset(); this.sheets.over.reset(); }
  commit(): void {
    for (let i = this.n; i < GEMS; i++) { const g = this.gems[i]!; g.shadow.visible = g.body.visible = g.flash.visible = false; }
    this.fire.under.commit(); this.back.commit(); this.fire.over.commit();
  }
  unmount(): void { this.begin(); this.commit(); this.fire.unmount(); this.back.clear(); }
  destroy(): void { this.back.destroy(); this.fire.destroy(); }
}
const pool: CoreStage[] = [];

// ───────────── is one on its way in? (the Awakening choice waits for it) ─────────────
let busy = 0;
const heard = new Set<() => void>();
function hold(ms: number): void {
  busy += 1;
  setTimeout(() => { busy -= 1; for (const f of [...heard]) f(); }, ms);
}
/** True once the choice `key` may open: the Shard that earned it is in, or the Awakening before it has landed. Null: nothing to wait for. */
export function useCoreSettled(key: string | null): boolean {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    if (key === null) { setOpen(null); return undefined; } // the next one waits again, even with the same three choices
    const look = (): void => { if (busy === 0) setOpen(key); };
    const id = setTimeout(look, 30); // the Core's own card asks for its scene in this same commit
    heard.add(look);
    return () => { clearTimeout(id); heard.delete(look); };
  }, [key]);
  return key === null || open === key;
}

const live = new Set<{ end: () => void }>();
type Pose = (t: number) => { s: number; y: number };
/** The card's own move, as frames the compositor runs alone. */
const frames = (pose: Pose, ms: number, scale: number): Keyframe[] => {
  const n = Math.round(ms / 14);
  return Array.from({ length: n + 1 }, (_, i) => { const p = i === n ? { s: 1, y: 0 } : pose((ms * i) / n); return { scale: p.s.toFixed(4), translate: `0px ${toStage(p.y * scale).toFixed(2)}px` }; });
};

function start(card: Element, end: number, wait: number, pose: Pose | null, draw: (o: Sheets, t: number, c: CoreAt, scale: number) => void, mix: Parameters<typeof sfx.coreShard>[1], sale = false): boolean {
  const follow = canSpellEdge() ? CardFollow.of(card) : null;
  if (!follow) return false;
  const stage = pool.pop() ?? new CoreStage(), scale = follow.w / (sale ? SALE_UNIT : UNIT), at: CoreAt = { x: 0, y: 0, s: 1, taunt: false, arch: sale };
  stage.fire.mount(scale);
  let t = -wait, over = false, moved = false;
  const sound: SfxHandle | null = sfx.coreShard(wait, mix);
  const play = { end: (): void => {
    if (over) return;
    over = true; clearTimeout(wall); stop(); live.delete(play); stage.unmount();
    if (pool.length < POOL_MAX) pool.push(stage); else stage.destroy();
  } };
  const wall = setTimeout(play.end, end + wait + 1500); // a hidden tab stops the frame clock
  const stop = pixiFx.addUpdater((dt) => {
    t += dt / Math.max(0.01, pixiFx.getTimeScale());
    if (t > end) { play.end(); return; }
    if (sale && !follow.card.isConnected) { play.end(); return; } // bought
    if (t < 0) return;
    if (!moved && pose) { moved = true; follow.own(moveCard(follow.card, frames(pose, end, scale), end, 1)); }
    const { now } = follow.update();
    at.x = now.x / scale; at.y = now.y / scale; at.s = now.s; at.taunt = !sale && follow.card.querySelector('.tframe-img') !== null;
    stage.begin(); draw(stage.sheets, t, at, scale); stage.commit();
  });
  live.add(play);
  heardStop.set(play, sound);
  return true;
}
const heardStop = new WeakMap<object, SfxHandle | null>();

const heroPower = (): HTMLElement | null => document.querySelector<HTMLElement>('.statusbar .heropanel:not(.heropanel2):not(.equipslot) .heropowerbtn');
const middle = (r: DOMRect): Pt => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
/** Where the row's sockets are on screen once it holds `n` of them. The row is centred, so a longer one starts further left. */
function socketsOf(card: Element, n: number): Pt[] {
  const now = [...card.querySelectorAll('.coreshards > .cshard')].map((e) => middle(e.getBoundingClientRect()));
  if (now.length === 0 || now.length >= n || n > 6) return now;
  const step = now[1] ? now[1].x - now[0]!.x : card.getBoundingClientRect().width * 0.235, x = (now[0]!.x + now[now.length - 1]!.x) / 2 - (step * (n - 1)) / 2;
  return Array.from({ length: n }, (_, i) => ({ x: x + step * i, y: now[0]!.y }));
}
const POP = Array.from({ length: 32 }, (_, i): Keyframe => { const b = i * 14; return { scale: i === 31 ? '1' : (1 + 0.55 * Math.exp(-b * 0.01) * Math.cos(b * 0.018)).toFixed(4) }; });
/** One Shard for `playShards`: its socket in the row of `n` it makes, and whether it fills the row (then every socket feeds the Core). */
export interface ShardIn { id: string; at: number; n: number; fills: boolean; /** The row it fills, socket by socket. */ row?: readonly string[]; /** What the Core does more of now: shown over it. */ learned?: Learned }
/** These Shards go into the Core on `card`. `onSet(i)`: that one is in its socket. Returns when the last has filled the Core (ms from now), or
 *  null when it cannot be drawn. */
export function playShards(card: Element, ins: readonly ShardIn[], onSet: (i: number) => void): number | null {
  const btn = heroPower(), r = btn?.getBoundingClientRect(), hero = r && r.width > 0 ? middle(r) : null, from: Pt = { x: 0, y: 0 };
  let last: number | null = null, shown = 380;
  ins.forEach(({ id, at, n, fills, learned }, i) => {
    const wait = i * PAIR_GAP, spots = socketsOf(card, n), own = spots[Math.min(at, spots.length - 1)];
    let row: Row | null = null;
    const giant = id === 'shard_giant' && i === ins.length - 1, pose: Pose = giant ? (t) => (t < SHARD.land ? shardPose(t) : { s: grown(t - SHARD.land), y: 0 }) : shardPose;
    if (!start(card, giant ? SHARD.land + GROW.ms : SHARD.end, wait, pose, (o, t, c, scale) => {
      // the sockets ride the card: kept from its middle, measured once
      row ??= ((): Row => { const to = (p: Pt | undefined): Pt => (p ? { x: (p.x / scale - c.x) / c.s, y: (p.y / scale - c.y) / c.s } : { x: 0, y: 112 }); return { to: to(own), feed: fills ? spots.map(to) : [] }; })();
      if (hero) { from.x = hero.x / scale; from.y = hero.y / scale; }
      drawShard(o, t, id, hero ? from : null, c, row);
    }, shardMix(id))) return;
    setTimeout(() => {
      onSet(i);
      moveCard(card.querySelectorAll('.coreshards > .cshard')[at] ?? null, POP, 434, 1);
    }, wait + SHARD.set);
    if (giant) setTimeout(() => makeRoom(card, card.getBoundingClientRect().width), wait + SHARD.land);
    if (learned) { playLearned(card, learned, wait); shown = LEARN.ms; }
    last = wait + SHARD.land;
  });
  if (last !== null) {
    // The sixth is in: the Core stirs, and the Awakening choice opens on its pulse. It starts as the Core settles, or as what it learned fades.
    const end = ins[ins.length - 1]!, rest = shown > 380 ? shown - 380 : 300;
    if (end.fills) {
      const spots = socketsOf(card, end.n);
      let feed: Pt[] | null = null;
      if (start(card, STIR.end, last + rest, stirPose, (o, t, c, scale) => {
        feed ??= spots.map((p) => ({ x: (p.x / scale - c.x) / c.s, y: (p.y / scale - c.y) / c.s }));
        drawStir(o, t, end.row ?? [], c, feed);
      }, stirMix())) shown = rest + STIR.open;
    }
    hold(last + shown);
    moveCard(btn, [{ scale: '1' }, { scale: '1.1', offset: 0.23 }, { scale: '0.985', offset: 0.6 }, { scale: '1' }], 420, 1);
  }
  return last;
}
/** The Core on `card` becomes `to`: the Shards it was fed come back out and slam in. Returns when it changes (ms), or null. */
export function playAwakening(card: Element, fed: readonly string[], to: string): number | null {
  const six = fed.slice(0, 6);
  if (!start(card, WAKE.end, 0, (t) => wakePose(t, six.length), (o, t, c) => drawWake(o, t, six, to, c), wakeMix(six.length))) return null;
  hold(WAKE.slam + 700);
  return WAKE.slam;
}
/** The Shop went up a Tier and these Shards for sale give more now (R-FX-SHARD-UP-01): light from the Upgrade button into each, left to right. */
export function playShardFeeds(ups: readonly { up: ShardUp; card: HTMLElement }[]): void {
  const btn = document.querySelector('.tvbwrap')?.getBoundingClientRect(), hub = btn && btn.width > 0 ? middle(btn) : null, from: Pt = { x: 0, y: 0 };
  ups.forEach(({ up, card }, i) => {
    const wait = i * FEED.step, drawn = start(card, FEED.end, wait, feedPose, (o, t, c, scale) => {
      if (hub) { from.x = hub.x / scale; from.y = hub.y / scale; }
      drawFeed(o, t, up.id, hub ? from : null, c);
    }, i === 0 ? feedMix() : [], true);
    wearFeed(card, up, URLS[`./gems/${up.id}.webp`], shardColour(up.id), wait, !drawn);
  });
}
/** Shardfall and Matching Cut dealt these Shards into the Shop (R-FX-CORE-SPELL-01), `at` their place in the deal. `core`: Matching Cut's come
 *  from the Core on this card (null: from the hero power). The deal itself is the Shop's own; the rules never wait for this. */
export function playDealtShards(dealt: readonly { id: string; card: HTMLElement; at: number }[], cut: boolean, core: Element | null): void {
  const r = cut ? (core ?? heroPower())?.getBoundingClientRect() : undefined, home = r && r.width > 0 ? middle(r) : null, from: Pt = { x: 0, y: 0 };
  const first = Math.min(...dealt.map((d) => d.at));
  for (const { id, card, at } of dealt) {
    const hit = DEALT.hit + at * DEALT.step;
    start(card, hit + DEALT.end - DEALT.hit, 0, null, (o, t, c, scale) => {
      if (home) { from.x = home.x / scale; from.y = home.y / scale; }
      drawDealt(o, t, id, home ? from : null, c, hit);
    }, at === first ? dealtMix(cut, hit) : [], true);
  }
  if (cut && home) moveCard(core ?? heroPower(), [{ scale: '1' }, { scale: '1.05', offset: 0.3 }, { scale: '1' }], 260, 1);
}
/** End every play now: a reset, the hard stop. */
export function clearCoreShards(): void { for (const p of [...live]) { heardStop.get(p)?.stop(); p.end(); } }

let warmed = false;
/** Once, the first time a Core is on screen: the crystals decoded, one stage built and its shaders linked, the sounds decoded. */
export function warmCoreShards(): void {
  if (warmed || typeof document === 'undefined' || typeof Image === 'undefined') return;
  warmed = true;
  for (const [path, url] of Object.entries(URLS)) {
    const img = new Image(), id = path.slice(path.lastIndexOf('/') + 1, -5);
    img.src = url;
    void img.decode?.().then(() => { art.set(id, Texture.from(img)); }, () => undefined);
  }
  pixiFx.onRendererReady((renderer, slot) => {
    if (slot === 'above') return;
    setTimeout(() => { if (pool.length === 0) pool.push(new CoreStage()); const s = pool[0]; if (!s) return; if (slot === 'under') s.fire.under.link(renderer); else { s.fire.over.link(renderer); s.back.link(renderer); } }, 0);
  });
  sfx.warmCoreShard();
  void import('../combatHardStop').then((m) => { m.onCombatHardStop(clearCoreShards); });
}
