// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CardFollow } from '../cardFollow';
import { CARD_INDEX } from '@game/content';
import { SignBuf } from '../aleSigns/signMesh';
import { FireBuf } from '../felFire/fireMesh';
import type { Node } from '../tribeBuff/tribeKit';
import { Pen } from '../tribeBuff/tribeMesh';
import { drawArrows, drawLanding, drawPour, drawShadow } from './riseDraw';
import { cardLift, cardScale, castStarts, heatAt, isChampionsAle, liftAt, RISE, stillAt } from './riseTiming';

/** R-FX-CHAMPION-ALE-01: the arrow opens under the minion, lifts it, and its number goes up as it lands, whoever cast it. */
const CASTS: number[][] = [[0], [0, 440], [0, 440, 740], [0, 90, 180], [0, 260]];
describe('the lift', () => {
  it('is the real Ale', () => { expect(CARD_INDEX['wo_champion']?.spell).toBe(true); expect(isChampionsAle('wo_champion')).toBe(true); expect(isChampionsAle('wo_health')).toBe(false); });
  it('stands about 18% closer at its highest, and is down on the hit', () => {
    expect(cardScale(RISE.top, [0])).toBeCloseTo(1.18, 3);
    expect(liftAt(RISE.up)).toBe(0); expect(liftAt(RISE.hit)).toBe(0);
  });
  it('always ends at exactly its own size, and never rises higher for more casts', () => {
    for (const casts of CASTS) {
      expect(cardScale(stillAt(casts), casts)).toBe(1);
      for (let t = 0; t < stillAt(casts); t += 5) { expect(cardScale(t, casts)).toBeLessThan(1.22); expect(cardScale(t, casts)).toBeGreaterThan(0.8); expect(cardLift(t, casts)).toBeLessThanOrEqual(1); }
    }
  });
  it('does not jump when another cast joins, whenever it joins', () => {
    for (let t = 0; t < 1000; t += 20) expect(cardScale(t, [0, t])).toBeCloseTo(cardScale(t, [0]), 6);
  });
  it('is white hot only from the hit', () => { expect(heatAt(-1)).toBe(0); expect(heatAt(10)).toBeGreaterThan(0.4); expect(heatAt(401)).toBe(0); });
  it('repeats with the copies that come down in the Shop, and closer together in a fight', () => {
    expect(castStarts(3, true)).toEqual([0, 440, 740]); expect(castStarts(2, false)).toEqual([0, 200]); expect(castStarts(1, false, 90)).toEqual([90]);
  });
});

describe('the picture', () => {
  const node = (): Node => ({ x: 0, y: 0, k: 1, i: 0, hit: RISE.hit, d: 1, gap: 0, set: 0 });
  const shot = (t: number, lite = false): { fire: FireBuf; signs: SignBuf } => {
    const pen = new Pen(), fire = new FireBuf(), signs = new SignBuf(['arrow']), c = node();
    pen.buf = fire; pen.on(c);
    drawPour(pen, t, { x: 500, y: 200 }, c, lite); drawArrows(pen, signs, t, c, t, 1); drawShadow(pen, c, liftAt(t)); drawLanding(pen, t, c, lite);
    return { fire, signs };
  };
  it('is only numbers, and the same frame from the same time', () => {
    for (let t = 0; t <= RISE.end; t += 50) { const a = shot(t), b = shot(t); expect(a.fire.v.subarray(0, a.fire.n * 20).every(Number.isFinite)).toBe(true); expect(a.signs.v.subarray(0, a.signs.n * 16).every(Number.isFinite)).toBe(true); expect(a.fire.v.every((x, i) => x === b.fire.v[i])).toBe(true); }
  });
  it('has no arrow before the ale is there, one larger than the card at the lift, and nothing at the end', () => {
    expect(shot(150).signs.n).toBe(0);
    const { signs } = shot(200 + 150);
    expect(signs.n).toBeGreaterThan(2);
    let tallest = 0; for (let i = 0; i < signs.n; i++) tallest = Math.max(tallest, signs.v[i * 16 + 3]!);
    expect(tallest).toBeGreaterThan(230);
    expect(shot(RISE.end).signs.n).toBe(0); expect(shot(RISE.end).fire.n).toBe(0);
  });
  it('draws fewer loose bits when it is told to', () => { expect(shot(520, true).fire.n).toBeLessThan(shot(520).fire.n); });
});

// ───────────────────────────────────── the play itself, on a stand-in card and clock ─────────────────────────────────────
const fx = vi.hoisted(() => ({ layers: [] as { buf: { n: number; v: Float32Array } }[], ticks: new Set<(dt: number) => void>(), can: true, signs: true }));
vi.mock('../pixiFx', () => ({ pixiFx: { addUpdater: (f: (dt: number) => void) => { fx.ticks.add(f); return () => { fx.ticks.delete(f); }; }, mountLayer: () => () => {}, getTimeScale: () => 1, onRendererReady: () => {}, renderer: null, rendererFor: () => null } }));
vi.mock('../spellEdge/spellEdgeFx', () => ({ canSpellEdge: () => fx.can }));
vi.mock('../aleSigns/signMesh', async (real) => {
  const m = await real<typeof import('../aleSigns/signMesh')>();
  class SignMesh { buf = new m.SignBuf(['arrow']); mesh = { destroy(): void {} }; commit(): void {} clear(): void {} link(): void {} }
  return { ...m, SignMesh, signSheet: (_: string, names: readonly string[]) => ({ names, get source() { return fx.signs ? {} : null; }, load: async () => {} }) };
});
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; constructor() { fx.layers.push(this); } commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('../tribeBuff/tribeMesh', async (real) => {
  class CardLightMesh { mesh = { rotation: 0 }; setCard(): void {} draw(): void {} clear(): void {} link(): void {} destroy(): void {} }
  return { ...(await real<typeof import('../tribeBuff/tribeMesh')>()), CardLightMesh };
});
vi.mock('../shardStream/cardCut', async (real) => ({ ...(await real<typeof import('../shardStream/cardCut')>()), cardReady: () => false }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} destroy(): void {} } }));

interface Fake { el: HTMLElement; anims: { frames: Keyframe[]; ms: number; cancelled: boolean }[]; classes: DOMTokenList }
function fakeCard(): Fake {
  const el = document.createElement('div'), anims: Fake['anims'] = [];
  el.className = 'card';
  el.getBoundingClientRect = () => ({ left: 100, top: 100, width: 154, height: 186, right: 254, bottom: 286, x: 100, y: 100, toJSON: () => ({}) });
  el.animate = ((frames: Keyframe[], o: { duration: number }) => { const a = { frames, ms: o.duration, cancelled: false }; anims.push(a); return { cancel: () => { a.cancelled = true; }, playState: 'running', effect: { getTiming: () => ({ fill: 'none' }) } }; }) as unknown as HTMLElement['animate'];
  document.body.append(el);
  return { el, anims, classes: el.classList };
}
describe('the play', () => {
  beforeEach(() => { fx.can = fx.signs = true; });
  afterEach(async () => { (await import('./riseFx')).clearRises(); document.body.innerHTML = ''; });
  const lifts = (f: Fake): Fake['anims'] => f.anims.filter((a) => 'scale' in a.frames[0]!);

  it('tells the caller when each number goes up, faster in a faster fight', async () => {
    const { riseCard } = await import('./riseFx');
    expect(riseCard(fakeCard().el)).toEqual([460]);
    expect(riseCard(fakeCard().el, { at: [0, 200], speed: 2 })).toEqual([230, 330]);
  });
  it('steps aside when it can not be drawn, and lands on nobody', async () => {
    const { riseCard, risesLive } = await import('./riseFx');
    fx.can = false; expect(riseCard(fakeCard().el)).toBeNull();
    fx.can = true; fx.signs = false; expect(riseCard(fakeCard().el)).toBeNull();
    expect(riseCard(null)).toBeNull(); expect(risesLive()).toBe(0);
  });
  it('a second cast joins the first: one lift at a time, from where the card is, ending at its own size', async () => {
    const { riseCard, risesLive } = await import('./riseFx'), f = fakeCard();
    riseCard(f.el);
    for (const tick of [...fx.ticks]) tick(300);
    riseCard(f.el);
    expect(risesLive()).toBe(1);
    const [a, b] = lifts(f);
    expect(a!.cancelled).toBe(true); expect(b!.cancelled).toBe(false);
    expect(Number(b!.frames[0]!.scale)).toBeCloseTo(cardScale(300, [0]), 3);
    expect(b!.frames[b!.frames.length - 1]!.scale).toBe('1');
  });
  it('lets go of a card that is picked up, and is gone soon after', async () => {
    const { riseCard, risesLive } = await import('./riseFx'), f = fakeCard();
    riseCard(f.el);
    const step = (n: number): void => { for (const tick of [...fx.ticks]) tick(n); };
    step(340); f.classes.add('dragsrc'); step(16);
    const all = lifts(f);
    expect(all[0]!.cancelled).toBe(true); expect(all[1]!.ms).toBeLessThanOrEqual(140); expect(all[1]!.frames[1]!.scale).toBe('1');
    step(140); expect(risesLive()).toBe(0);
  });
  it('pours the ale from where it was cast, wherever the card is', async () => {
    const { riseCard } = await import('./riseFx');
    const { el } = fakeCard();
    riseCard(el, { from: { x: 900, y: 300 } });
    for (const f of [...fx.ticks]) f(20);
    const drawn = fx.layers.filter((l) => l.buf.n > 0), k = CardFollow.of(el)!.w / 190; // picture units to screen px
    expect(drawn.length).toBeGreaterThan(0);
    const { v } = drawn[0]!.buf; // the first thing drawn is the glow at the pour
    expect(v[0]! * k).toBeCloseTo(900, 0); expect(v[1]! * k).toBeCloseTo(300, 0);
  });
  it('a clear ends every play and gives the card back', async () => {
    const { clearRises, riseCard, risesLive } = await import('./riseFx'), f = fakeCard();
    riseCard(f.el); clearRises();
    expect(risesLive()).toBe(0); expect(f.anims.every((a) => a.cancelled)).toBe(true);
  });
});

describe('every way it is cast', () => {
  const src = (f: string): string => readFileSync(resolve('packages/ui/src/championAle', f), 'utf8');
  it('is asked for by your own cast, a minion\'s, a rune\'s, End of Turn and both kinds of combat buff', () => {
    const shop = src('../Recruit.tsx'), fight = src('../useCombatReplay.ts');
    expect(shop).toMatch(/isChampionsAle\(cardId\) && recipients\.length > 0/);
    expect(shop).toMatch(/if \(isChampionsAle\(ev\.spellId\)\)/);
    expect(shop.match(/isChampionsAle\(spellId\) && riseAtEnd\(/g)).toHaveLength(2);
    expect(fight.match(/combatCast\([cs]\.spellId/g)).toHaveLength(2);
    expect(fight).toMatch(/clearRises\(\);/);
  });
  it('still lets Edward Keg-hands answer it: his pulse is fired before the arrow', () => {
    const shop = src('../Recruit.tsx'), at = shop.indexOf('const fireSpellCastFx =');
    expect(shop.indexOf('fireAleWatchers(cardId);', at)).toBeLessThan(shop.indexOf('isChampionsAle(cardId)', at));
  });
});
