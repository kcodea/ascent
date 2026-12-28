// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { CARD_INDEX } from '@game/content';
import { SignBuf } from '../aleSigns/signMesh';
import { CONSEQUENCE_PRESENTERS } from '../choreographer/consequencePresenters';
import { FireBuf } from '../felFire/fireMesh';
import { heldFor, releaseAllStats } from '../fx/statHold';
import { recastLandMs } from '../multicast/dropDraw';
import type { Node } from '../tribeBuff/tribeKit';
import { Pen } from '../tribeBuff/tribeMesh';
import { drawFroth, drawLanding, drawPour, drawShadow, drawSword } from './swordDraw';
import { landWithSwords } from './swordNumber';
import { cardLift, cardScale, comingOf, heatAt, isBloodyAle, liftAt, splitCasts, stillAt, SWORD, SWORD_AGAIN, swordSteps } from './swordTiming';

/** R-FX-BLOODY-ALE-01: a sword over each minion a cast really buffed, up with its card and down with it, and the number on the hit. */
const CASTS: number[][] = [[0], [0, 440], [0, 440, 740], [0, 90, 180], [0, 260]];
describe('the lift', () => {
  it('is the real Ale', () => { expect(CARD_INDEX['wo_attack']?.spell).toBe(true); expect(isBloodyAle('wo_attack')).toBe(true); expect(isBloodyAle('wo_health')).toBe(false); });
  it('stands about 20% closer at its highest, and is down on the hit at 350', () => {
    expect(cardScale(275, [0])).toBeCloseTo(1.2, 3); expect(SWORD.hit).toBe(350);
    expect(liftAt(SWORD.up)).toBe(0); expect(liftAt(SWORD.hit)).toBe(0);
  });
  it('always ends at exactly its own size, and never rises higher for more casts', () => {
    for (const casts of CASTS) {
      expect(cardScale(stillAt(casts), casts)).toBe(1);
      for (let t = 0; t < stillAt(casts); t += 5) { expect(cardScale(t, casts)).toBeLessThan(1.25); expect(cardScale(t, casts)).toBeGreaterThan(0.78); expect(cardLift(t, casts)).toBeLessThanOrEqual(1); }
    }
  });
  it('does not jump when another cast joins, whenever it joins', () => { for (let t = 0; t < 1000; t += 20) expect(cardScale(t, [0, t])).toBeCloseTo(cardScale(t, [0]), 6); });
  it('is white hot only from the hit', () => { expect(heatAt(-1)).toBe(0); expect(heatAt(10)).toBeGreaterThan(0.5); expect(heatAt(401)).toBe(0); });
});

describe('which minions, and what each cast gave', () => {
  const hit = (targetUid: string, attack = 3) => ({ targetUid, attack, health: 0 });
  it('one sword a minion that was really buffed: never made up to three', () => {
    expect([...comingOf([hit('a'), hit('b')], 1).keys()]).toEqual(['a', 'b']);
    expect(comingOf([], 1).size).toBe(0);
  });
  it('Edward Keg-hands doubles the number of ONE cast', () => { expect(comingOf([hit('a', 6)], 1).get('a')).toEqual({ at: [0], gains: [{ attack: 6, health: 0 }] }); });
  it('each cast of a multicast reaches its own minions, as its own copy comes down', () => {
    const hits = ['a', 'b', 'c', 'b', 'c', 'd'].map((u) => hit(u));
    expect(splitCasts(hits, 2, (h) => h.targetUid).map((c) => c.map((h) => h.targetUid).join(''))).toEqual(['abc', 'bcd']);
    const got = comingOf(hits, 2);
    expect(got.get('a')!.at).toEqual([0]); expect(got.get('b')!.at).toEqual([0, recastLandMs(1, true)]); expect(got.get('d')!.at).toEqual([recastLandMs(1, true)]);
  });
  it('whatever else the same action gave a minion goes up with the first sword', () => {
    const s = (at: number) => ({ at, gain: { attack: 3, health: 0 } });
    expect(swordSteps([s(350), s(550)], { attack: 8, health: 1 }, 100)).toEqual([{ at: 450, gain: { attack: 5, health: 1 } }, { at: 650, gain: { attack: 3, health: 0 } }]);
  });
});

describe('the number', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] }); });
  afterEach(() => { releaseAllStats(); vi.useRealTimers(); });
  it('changes once, on the hit', () => {
    landWithSwords('u', [{ at: 350, gain: { attack: 3, health: 0 } }]);
    vi.advanceTimersByTime(340); expect(heldFor('u')).toEqual({ attack: 3, health: 0 });
    vi.advanceTimersByTime(20); expect(heldFor('u')).toBeNull();
  });
  it('a second cast on its way keeps both parts on their own sword', () => {
    landWithSwords('u', [{ at: 350, gain: { attack: 3, health: 0 } }]);
    vi.advanceTimersByTime(200);
    landWithSwords('u', [{ at: 350, gain: { attack: 3, health: 0 } }]);
    expect(heldFor('u')).toEqual({ attack: 6, health: 0 });
    vi.advanceTimersByTime(160); expect(heldFor('u')).toEqual({ attack: 3, health: 0 });
    vi.advanceTimersByTime(200); expect(heldFor('u')).toBeNull();
  });
});

describe('the picture', () => {
  const node = (): Node => ({ x: 0, y: 0, k: 1, i: 0, hit: SWORD.hit, d: 1, gap: 0, set: 0 });
  const shot = (t: number, lite = false): { table: FireBuf; glow: FireBuf; signs: SignBuf } => {
    const pen = new Pen(), table = new FireBuf(), glow = new FireBuf(), signs = new SignBuf(['sword']), c = node();
    pen.buf = table;
    drawFroth(pen, t, { x: 500, y: 200 }, lite); drawPour(pen, t, { x: 500, y: 200 }, c); pen.on(c); drawShadow(pen, c, liftAt(t)); drawLanding(pen, t, c, lite);
    pen.buf = glow; drawSword(pen, signs, t, c, t, 1);
    return { table, glow, signs };
  };
  /** The sword's own height, the crystal's margin taken off, and its turn. */
  const sword = (t: number): { h: number; rot: number } => { const { v, n } = shot(t).signs, o = (n - 1) * 16; return { h: v[o + 3]! / 1.18, rot: v[o + 4]! }; };
  it('is only numbers, and the same frame from the same time', () => {
    for (let t = 0; t <= SWORD.end; t += 50) { const a = shot(t), b = shot(t); for (const k of ['table', 'glow'] as const) expect(a[k].v.subarray(0, a[k].n * 20).every(Number.isFinite)).toBe(true); expect(a.table.v.every((x, i) => x === b.table.v[i])).toBe(true); }
  });
  it('the sword points up, and grows from 81 to 220', () => {
    expect(sword(150).h).toBeLessThan(110); expect(sword(SWORD.risen).h).toBeCloseTo(220, 0); expect(sword(270).rot).toBeCloseTo(Math.PI, 3);
  });
  it('nothing lies over the card before the ale is there, or from the hit on', () => {
    for (const t of [0, 100, 140, SWORD.hit, SWORD.hit + 10, 500, SWORD.end]) { const s = shot(t); expect(s.signs.n, `${t}`).toBe(0); expect(s.glow.n, `${t}`).toBe(0); }
    expect(shot(SWORD.end).table.n).toBe(0);
  });
  it('the rings stay close to the card', () => {
    for (let t = SWORD.hit; t < SWORD.end; t += 10) { const { v, n } = shot(t).table; for (let i = 0; i < n; i++) if (v[i * 20 + 5] === 16) expect(v[i * 20 + 2]! / 1.11).toBeLessThan(90 * 1.3); }
  });
  it('draws fewer loose bits when it is told to', () => { expect(shot(420, true).table.n).toBeLessThan(shot(420).table.n); });
});

// ───────────────────────────────────── the play itself, on a stand-in card and clock ─────────────────────────────────────
const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), can: true, signs: true, layers: [] as { buf: { n: number } }[] }));
vi.mock('../pixiFx', () => ({ pixiFx: { addUpdater: (f: (dt: number) => void) => { fx.ticks.add(f); return () => { fx.ticks.delete(f); }; }, mountLayer: () => () => {}, getTimeScale: () => 1, onRendererReady: () => {}, renderer: null, rendererFor: () => null } }));
vi.mock('../spellEdge/spellEdgeFx', () => ({ canSpellEdge: () => fx.can }));
vi.mock('../aleSigns/signMesh', async (real) => {
  const m = await real<typeof import('../aleSigns/signMesh')>();
  class SignMesh { buf = new m.SignBuf(['sword']); mesh = { destroy(): void {} }; commit(): void {} clear(): void {} link(): void {} }
  return { ...m, SignMesh, signSheet: (_: string, names: readonly string[]) => ({ names, get source() { return fx.signs ? {} : null; }, load: async () => {} }) };
});
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); holes = new Float32Array(128); mesh = {}; constructor() { fx.layers.push(this); } commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('../tribeBuff/tribeMesh', async (real) => {
  class CardLightMesh { mesh = { rotation: 0 }; setCard(): void {} draw(): void {} clear(): void {} link(): void {} destroy(): void {} }
  return { ...(await real<typeof import('../tribeBuff/tribeMesh')>()), CardLightMesh };
});
vi.mock('../shardStream/cardCut', async (real) => ({ ...(await real<typeof import('../shardStream/cardCut')>()), cardReady: () => false }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} destroy(): void {} } }));

interface Fake { el: HTMLElement; anims: { frames: Keyframe[]; ms: number; cancelled: boolean }[] }
function fakeCard(left = 100): Fake {
  const el = document.createElement('div'), anims: Fake['anims'] = [];
  el.className = 'card';
  el.getBoundingClientRect = () => ({ left, top: 100, width: 154, height: 186, right: left + 154, bottom: 286, x: left, y: 100, toJSON: () => ({}) });
  el.animate = ((frames: Keyframe[], o: { duration: number }) => { const a = { frames, ms: o.duration, cancelled: false, currentTime: 0 }; anims.push(a); return Object.assign(a, { cancel: () => { a.cancelled = true; }, playState: 'running', effect: { getTiming: () => ({ fill: 'none' }) } }); }) as unknown as HTMLElement['animate'];
  document.body.append(el);
  return { el, anims };
}
describe('the play', () => {
  beforeAll(async () => { await import('./swordFx'); }, 120000);
  beforeEach(() => { fx.can = fx.signs = true; });
  afterEach(async () => { (await import('./swordFx')).clearSwords(); document.body.innerHTML = ''; });
  const lifts = (f: Fake): Fake['anims'] => f.anims.filter((a) => 'scale' in a.frames[0]!);
  const step = (n: number): void => { for (const tick of [...fx.ticks]) tick(n); };

  it('tells the caller when each number goes up, faster in a faster fight', async () => {
    const { raiseSword } = await import('./swordFx');
    expect(raiseSword(fakeCard().el)).toEqual([350]);
    expect(raiseSword(fakeCard().el, { at: [0, 200], speed: 2 })).toEqual([175, 275]);
  });
  it('two casts told in the same moment do not land as one', async () => {
    const { raiseSword, swordsLive } = await import('./swordFx'), f = fakeCard();
    expect([raiseSword(f.el), raiseSword(f.el), raiseSword(f.el)]).toEqual([[350], [350 + SWORD_AGAIN], [350 + 2 * SWORD_AGAIN]]);
    expect(swordsLive()).toBe(1);
  });
  it('steps aside when it can not be drawn, and lands on nobody', async () => {
    const { raiseSword, swordsLive } = await import('./swordFx');
    fx.can = false; expect(raiseSword(fakeCard().el)).toBeNull();
    fx.can = true; fx.signs = false; expect(raiseSword(fakeCard().el)).toBeNull();
    expect(raiseSword(null)).toBeNull(); expect(swordsLive()).toBe(0);
  });
  it('a second cast joins the first: one lift at a time, from where the card is, ending at its own size', async () => {
    const { raiseSword, swordsLive } = await import('./swordFx'), f = fakeCard();
    raiseSword(f.el); step(0); step(240); raiseSword(f.el);
    expect(swordsLive()).toBe(1);
    const [a, b] = lifts(f);
    expect(a!.cancelled).toBe(true); expect(b!.cancelled).toBe(false);
    expect(Number(b!.frames[0]!.scale)).toBeCloseTo(cardScale(240, [0]), 3); expect(b!.frames[b!.frames.length - 1]!.scale).toBe('1');
  });
  it('lets go of a card that is picked up, and is gone soon after', async () => {
    const { raiseSword, swordsLive } = await import('./swordFx'), f = fakeCard();
    raiseSword(f.el); step(0); step(260); f.el.classList.add('dragsrc'); step(16);
    const all = lifts(f);
    expect(all[0]!.cancelled).toBe(true); expect(all[1]!.ms).toBeLessThanOrEqual(140); expect(all[1]!.frames[1]!.scale).toBe('1');
    step(140); expect(swordsLive()).toBe(0);
  });
  it('foams once where it was poured, however many minions it reached', async () => {
    const { raiseSword } = await import('./swordFx'), from = { x: 900, y: 300 }, was = fx.layers.length;
    for (const x of [100, 300, 500]) raiseSword(fakeCard(x).el, { from });
    step(0); step(20);
    const drawn = fx.layers.slice(was).concat(fx.layers.slice(0, was)).map((l) => l.buf.n).filter((n) => n > 0);
    expect(drawn.filter((n) => n > 40)).toHaveLength(1);
  });
  it('the light never runs ahead of its card: the busy frame of the drop is not counted, and the card is put back on the same clock', async () => {
    const { raiseSword } = await import('./swordFx'), f = fakeCard();
    raiseSword(f.el); step(90); step(16);
    expect(Number((lifts(f)[0] as unknown as { currentTime: number }).currentTime)).toBeLessThan(60);
  });
  it('two cards side by side go up less, so they never cover each other\'s numbers', async () => {
    const { raiseSword } = await import('./swordFx'), a = fakeCard(100), b = fakeCard(270), c = fakeCard(900);
    for (const f of [a, b, c]) raiseSword(f.el);
    const top = (f: Fake): number => Math.max(...lifts(f).at(-1)!.frames.map((k) => Number(k.scale)));
    expect(top(a)).toBeCloseTo(1.12, 2); expect(top(b)).toBeCloseTo(1.12, 2); expect(top(c)).toBeCloseTo(1.2, 2);
  });
  it('a clear ends every play and gives the card back', async () => {
    const { clearSwords, raiseSword, swordsLive } = await import('./swordFx'), f = fakeCard();
    raiseSword(f.el); clearSwords();
    expect(swordsLive()).toBe(0); expect(f.anims.every((a) => a.cancelled)).toBe(true);
  });
});

describe('every way it is cast', () => {
  const src = (f: string): string => readFileSync(resolve('packages/ui/src', f), 'utf8');
  it('End of Turn: the gain goes to the spell itself, with who cast it', () => {
    for (const [by, who] of [[{ castByUid: 'm' }, { uid: 'm' }], [{ castByRune: 'rune_recurrence' }, { runeId: 'rune_recurrence' }]] as const) {
      const spellOnTarget = vi.fn(() => true), runeCastGain = vi.fn(), castFanOutGain = vi.fn();
      CONSEQUENCE_PRESENTERS.statsChanged({ consequence: { type: 'statsChanged', target: { uid: 'a', zone: 'board' }, attack: 3, health: 0, spellId: 'wo_attack', ...by }, beat: { source: {} }, ctx: { spellOnTarget, runeCastGain, castFanOutGain } } as never);
      expect(spellOnTarget).toHaveBeenCalledWith('wo_attack', 'a', { attack: 3, health: 0 }, expect.objectContaining(who));
      expect(runeCastGain).not.toHaveBeenCalled(); expect(castFanOutGain).not.toHaveBeenCalled();
    }
  });
  it('is asked for by your own cast, a minion\'s, a rune\'s, End of Turn and both kinds of combat buff', () => {
    const shop = src('Recruit.tsx'), fight = src('useCombatReplay.ts');
    expect(shop).toMatch(/if \(isBloodyAle\(cardId\) && canSword\(\)\)/);
    expect(shop).toMatch(/if \(isBloodyAle\(ev\.spellId\) && raiseSword\(/);
    expect(shop).toMatch(/if \(isBloodyAle\(spellId\)\) \{/);
    expect(fight.match(/combatSwords\([cs]\.spellId/g)).toHaveLength(2);
    expect(fight).toMatch(/clearSwords\(\);/);
  });
  it('still lets Edward Keg-hands answer it: his pulse is fired before the sword', () => {
    const shop = src('Recruit.tsx'), at = shop.indexOf('const fireSpellCastFx =');
    expect(shop.indexOf('fireAleWatchers(cardId);', at)).toBeLessThan(shop.indexOf('isBloodyAle(cardId)', at));
  });
});
