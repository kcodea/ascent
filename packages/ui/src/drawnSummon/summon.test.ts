// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), mounted: [] as string[], scale: 1, renderer: {} as object | null, calm: false }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    get renderer() { return fx.renderer; }, getTimeScale: () => fx.scale, ensureUnderSlot: async () => null, onRendererReady: () => {},
    mountLayer: (_: unknown, slot = 'over') => { fx.mounted.push(slot); return () => { fx.mounted.splice(fx.mounted.indexOf(slot), 1); }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf: InstanceType<typeof m.FireBuf>; mesh = {}; constructor(_: unknown, max?: number) { this.buf = new m.FireBuf(max); } commit(): void {} clear(): void { this.buf.reset(); } link(): void {} }
  return { ...m, FireLayer };
});
vi.mock('../tribeBuff/tribeMesh', async (real) => {
  class CardLightMesh { mesh = { rotation: 0, visible: true }; lendCard(): void {} draw(): void {} clear(): void {} destroy(): void {} }
  return { ...(await real<typeof import('../tribeBuff/tribeMesh')>()), CardLightMesh };
});
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} removeChild(): void {} } }));
vi.mock('../cardFollow', () => ({
  CardFollow: { of: (el: HTMLElement) => ({ x0: +el.dataset.x!, y0: 500, w: 190, gone: false, now: { x: +el.dataset.x!, y: 500, s: 1, tilt: 0 }, own: (a: unknown) => a, update() { return this; } }) },
}));

import { CARD_INDEX } from '@game/content';
import { FireBuf, K, RAMP_STEP } from '../felFire/fireMesh';
import { TRIBE_SETS } from '../tribeBuff/tribeTiming';
import { drawSummon, EVERY, SUMMON, SUMMON_PICTURES, summonPose, WHEEL } from './summonDraw';
import { clearSummons, isSummonDrawn, LIGHTS, playSummons, summonSets, summonsLive } from './summonFx';

const read = (p: string): string => readFileSync(fileURLToPath(new URL(p, import.meta.url)), 'utf8');
const tick = (ms: number): void => { for (let t = 0; t < ms; t += 10) for (const f of [...fx.ticks]) f(10); };
interface Pose { currentTime: number; cancelled: boolean; pause(): void; cancel(): void }
const poses: Pose[] = [], frames: { opacity: number }[][] = [];
const body = (uid: string, x: number): HTMLElement => {
  const unit = document.createElement('div'), card = document.createElement('div');
  unit.className = 'unit summoned'; unit.dataset.x = String(x); unit.dataset.uid = uid; card.className = 'card';
  card.animate = ((k: { opacity: number }[]) => { frames.push(k); const a: Pose = { currentTime: 0, cancelled: false, pause() {}, cancel() { this.cancelled = true; } }; poses.push(a); return a; }) as never;
  unit.append(card); document.body.append(unit);
  return unit;
};
const summon = (uids: string[], speed = 1): number => playSummons(uids.map((uid, i) => ({ uid, el: body(uid, 200 + i * 200), cardId: 'pup' })), speed);

beforeEach(() => {
  vi.useFakeTimers(); poses.length = 0; Object.assign(fx, { scale: 1, renderer: {}, calm: false });
  window.matchMedia = (() => ({ matches: fx.calm })) as never;
});
afterEach(() => { clearSummons(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('a summoned minion: drawn, then smoke (R-FX-SUMMON-DRAWN-01)', () => {
  const at = (t: number, one = 4, two = one): number[][] => {
    const e = new FireBuf(SUMMON_PICTURES);
    drawSummon(e, { x: 500, y: 500 }, t, one, two, 0, false);
    return Array.from({ length: e.n }, (_, i) => [...e.v.subarray(i * 20, i * 20 + 20)]);
  };
  it('the minion is hidden while its frame is drawn, whole by 185 ms, and at rest soon after', () => {
    expect(summonPose(SUMMON.show).alpha).toBe(0);
    expect(summonPose(SUMMON.there + 5).alpha).toBe(1);
    expect(summonPose(SUMMON.settled).s).toBeCloseTo(1, 2);
    expect(summonPose(SUMMON.own + 100).flash).toBeLessThan(0.05);
  });
  it('the line comes first and the smoke only once the minion is there; both are gone at the end', () => {
    const kinds = (t: number): Set<number> => new Set(at(t).map((p) => Math.floor(p[4]! + 0.001)));
    expect(kinds(90)).toEqual(new Set([K.GLOW, K.THREAD]));
    expect(kinds(300).has(18)).toBe(true);
    expect([at(0).length, at(SUMMON.end).length]).toEqual([0, 0]);
  });
  it('never uses a dark picture, and one minion fits its share of the layer at every moment', () => {
    for (let t = 0; t <= SUMMON.end; t += 5) {
      const p = at(t);
      expect(p.length).toBeLessThan(SUMMON_PICTURES);
      for (const q of p) expect([K.DARK, K.SMOKE, K.HOLE]).not.toContain(Math.floor(q[4]!));
    }
  });
  it('wears its type: every type has its colours, and two types share it', () => {
    for (const d of Object.values(CARD_INDEX)) for (const s of summonSets({ cardId: d.id })) expect(d.universalTribe ? s === EVERY : TRIBE_SETS[s] !== undefined).toBe(true);
    expect(summonSets({ cardId: 'pup' }).map((s) => TRIBE_SETS[s])).toEqual(['beast', 'beast']);
    expect(summonSets({ cardId: 'pup', tribe: 'beast', tribe2: 'mech' }).map((s) => TRIBE_SETS[s])).toEqual(['beast', 'mech']);
    expect(new Set(at(90, 5, 3).map((p) => Math.floor(p[8]! / RAMP_STEP)))).toEqual(new Set([5, 3]));
  });
  it('one of every type is a soft rainbow: each colour on its own ninth, in one line and one ring of smoke', () => {
    const sets = (ps: number[][]): Set<number> => new Set(ps.map((p) => Math.floor(p[8]! / RAMP_STEP))), pale = TRIBE_SETS.indexOf('neutral');
    expect(summonSets({ cardId: 'n2_paragon' })).toEqual([EVERY, EVERY]);
    expect(summonSets({ cardId: Object.values(CARD_INDEX).find((d) => (d.tribe ?? 'neutral') === 'neutral' && !d.universalTribe)!.id })).toEqual([pale, pale]);
    expect(WHEEL.map((s) => TRIBE_SETS[s])).toEqual(['kobold', 'spirit', 'gold', 'dragon', 'beast', 'undead', 'celestial', 'mech', 'demon']);
    // The line is in every colour while its tips and the glow inside stay pale.
    expect(sets(at(90, EVERY))).toEqual(new Set([EVERY, pale]));
    // No more sheets of smoke than a minion of one type, and a mote of each colour.
    const smoke = (one: number): number => at(300, one).filter((p) => Math.floor(p[4]!) === 18).length;
    expect(smoke(EVERY)).toBe(smoke(5));
    const seen = new Set<number>();
    for (let t = 190; t < SUMMON.end; t += 10) for (const s of sets(at(t, EVERY))) seen.add(s);
    for (const w of WHEEL) expect(seen).toContain(w);
    for (let t = 0; t <= SUMMON.end; t += 5) expect(at(t, EVERY).length).toBeLessThan(SUMMON_PICTURES);
  });
});

describe('playing it', () => {
  it('several overlap: the seventh is there 420 ms after the first, on one layer under the cards and one over', () => {
    expect(summon(['a', 'b', 'c', 'd', 'e', 'f', 'g'])).toBe(7);
    expect([...fx.mounted].sort()).toEqual(['over', 'under']);
    tick(200);
    expect(poses[0]!.currentTime).toBeGreaterThanOrEqual(180);
    expect(poses[6]!.currentTime).toBe(0);
    tick(420);
    expect(poses[6]!.currentTime).toBeGreaterThanOrEqual(180);
    tick(700);
    expect([summonsLive(), fx.mounted.length, fx.ticks.size]).toEqual([0, 0, 0]);
    expect(poses.every((p) => p.cancelled)).toBe(true);
  });
  it('a hidden card is kept drawable, and the lights a full row needs are built at boot (no first-use stall)', () => {
    summon(['a']);
    expect(Math.min(...frames.at(-1)!.map((k) => +k.opacity))).toBeGreaterThan(0);
    expect(LIGHTS).toBeGreaterThanOrEqual((SUMMON.own - SUMMON.show) / SUMMON.gap);
    expect(read('./summonFx.ts')).toMatch(/for \(let i = 0; i < LIGHTS; i\+\+\).*l\.link\(renderer\); l\.ready\(renderer\);/);
  });
  it('keeps the speed of the fight', () => {
    summon(['a'], 4);
    tick(180);
    expect(summonsLive()).toBe(0);
  });
  it('a minion that swings, is hit or dies while its frame is still being drawn is there at once', () => {
    summon(['a']);
    tick(40);
    document.querySelector('.unit')!.className = 'unit attacking';
    tick(10);
    expect(poses[0]!.currentTime).toBeGreaterThanOrEqual(SUMMON.there);
  });
  it('never leaves a minion hidden: a clear, a hidden tab, a Skip and reduced motion', () => {
    summon(['a']); clearSummons();
    expect([poses[0]!.cancelled, isSummonDrawn('a')]).toEqual([true, false]);
    summon(['b']); vi.advanceTimersByTime(4000);
    expect([poses[1]!.cancelled, fx.ticks.size]).toEqual([true, 0]);
    expect(summon(['c'], 20)).toBe(0);
    fx.calm = true;
    expect(summon(['d'])).toBe(0);
    expect(poses.length).toBe(2);
  });
});

describe('every way a minion is summoned', () => {
  const combat = read('../useCombatReplay.ts'), shop = read('../Recruit.tsx');
  it('a fight: any body a `summon` put on either board, the moment it is drawn', () => {
    const at = combat.indexOf('const summonedKeys = useMemo'), part = combat.slice(at, at + 2600);
    expect(part).toContain("if (e.type === 'summon')");
    expect(part).toContain("[['p', visibleFrame.player], ['e', visibleFrame.enemy]]");
    expect(part).toContain('playSummons(');
    expect(part).toContain('!isHandSummonInFlight(u.uid)');
    expect(combat.match(/clearSummons\(\);/g)!.length).toBeGreaterThanOrEqual(2);
  });
  it('the Shop and End of Turn: any minion the row has just gained, but not one with an arrival of its own', () => {
    const at = shop.indexOf('const rowSeenRef'), part = shop.slice(at, at + 2000);
    expect(part).toContain('displayBoard.filter(');
    for (const own of ['playerPlacedRef', 'chooseOnePreview?.card.uid', 'was.held', 'was.hand.has', "f.kind === 'rise'", 'sotArrivedRef', 'isHandSummonInFlight']) expect(part).toContain(own);
    expect(shop).toContain('if (!isSummonDrawn(uid)) puffOnBoard(uid);');
  });
});
