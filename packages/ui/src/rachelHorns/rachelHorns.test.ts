// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: [] as { speed: number; again: boolean }[] }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, ensureUnderSlot: async () => null, ensureAboveSlot: async () => null, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('../shardStream/cardCut', async (real) => {
  class CutCard { mesh = { position: { set(): void {} }, rotation: 0, visible: true }; setCard(): void {} drawLit(): void {} clear(): void {} link(): void {} destroy(): void {} }
  return { ...(await real<typeof import('../shardStream/cardCut')>()), CutCard, cardReady: () => false };
});
vi.mock('../sfx', () => ({ sfx: { rachelHorns: (speed: number, again: boolean) => { fx.sounds.push({ speed, again }); return null; } } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import fs from 'node:fs';
import path from 'node:path';
import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';
import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { fireBuffFx } from '../buffFxRender';
import { CARD_FX_CLIPS } from '../audio/codeClips';
import { buildStorm, drawStorm, HORN_RISE, rachelPose, struckPose } from './hornsDraw';
import { heldFor, releaseStat } from '../fx/statHold';
import { askStorm, clearStorms, stormHold, stormRow, stormsLive } from './hornsFx';
import { HORNS_AGAIN, HORNS_FULL, PILE_MAX, pileLevel, SAME_MS } from './hornsMix';
import { isRachelBuff, rachelFiresByTick, rowFar } from './hornsPlan';
import { RACHEL_ID, RACHEL_KEY, STORM, stormHitAt } from './hornsTiming';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) { tick(16); vi.advanceTimersByTime(16); } };

/** Your board's row: card `i` places along, 190 wide. */
function boardCard(i: number, uid: string): HTMLElement {
  let row = document.querySelector('[data-zone="warband"] .row');
  if (!row) {
    const zone = document.createElement('div');
    zone.className = 'zone';
    zone.dataset.zone = 'warband';
    row = document.createElement('div');
    row.className = 'row';
    zone.appendChild(row);
    document.body.appendChild(zone);
  }
  const c = document.createElement('div');
  c.className = 'card';
  c.dataset.uid = uid;
  c.getBoundingClientRect = () => ({ left: 100 + i * 210, top: 500, width: 190, height: 230, right: 290 + i * 210, bottom: 730, x: 100 + i * 210, y: 500, toJSON: () => ({}) });
  c.animate = vi.fn(() => ({ cancel(): void {} })) as unknown as HTMLElement['animate'];
  row.appendChild(c);
  return c;
}
const buff = (source: string, target: string, attack = 2, health = 1, extra: Record<string, unknown> = {}): CombatEvent =>
  ({ type: 'buff', source, target, attack, health, key: RACHEL_KEY, ...extra }) as unknown as CombatEvent;

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); fx.sounds.length = 0; });
afterEach(() => { clearStorms(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('her buffs, read off the log (R-RACHEL-HORNS-01)', () => {
  const ids = new Map([['r', RACHEL_ID], ['r2', RACHEL_ID], ['lord', 'dm_ruinouslord'], ['a', 'dm_leech'], ['b', 'dm_hank']]);
  it('is her Demon-damage reaction only: Ruinous Lord shares the key and keeps his own; a spell or a Ruby leaving her keeps its own', () => {
    expect(CARD_INDEX[RACHEL_ID]?.effects?.[0]?.do).toBe('onFriendlyDemonDamageBuffTribe');
    expect(isRachelBuff(buff('r', 'a'), ids)).toBe(true);
    expect(isRachelBuff(buff('lord', 'a'), ids)).toBe(false);
    expect(isRachelBuff(buff('r', 'a', 2, 1, { spellId: 'sp_x' }), ids)).toBe(false);
    expect(isRachelBuff(buff('r', 'a', 2, 1, { ruby: true }), ids)).toBe(false);
    expect(isRachelBuff(buff('r', 'a', 2, 1, { key: 'factory:other' }), ids)).toBe(false);
    expect(isRachelBuff(buff('r', 'a', 0, 0), ids)).toBe(false);
  });
  it('groups each landed hit: two Rachels on one hit are two fires of that tick, each with its gifts', () => {
    const ev = [buff('r', 'a'), buff('r', 'b'), buff('r2', 'a'), buff('lord', 'b'), buff('r', 'a', 4, 2)];
    const ticks = rachelFiresByTick(ev, [{ start: 0, end: 4 }, { start: 4, end: 5 }], ids);
    expect(ticks[0]!.map((f) => f.source)).toEqual(['r', 'r2']);
    expect(ticks[0]![0]!.gifts).toEqual([{ target: 'a', gain: 3, i: 0 }, { target: 'b', gain: 3, i: 1 }]);
    expect(ticks[1]![0]!.gifts).toEqual([{ target: 'a', gain: 6, i: 4 }]);
  });
  it('counts places from the nearest Rachel: in the middle, at an end, and two of her', () => {
    const order = ['a', 'b', 'r', 'c', 'd'];
    expect([...rowFar(order, ['r']).values()]).toEqual([2, 1, 0, 1, 2]);
    expect([...rowFar(['a', 'b', 'c', 'r'], ['r']).values()]).toEqual([3, 2, 1, 0]);
    expect([...rowFar(['r', 'a', 'b', 'c', 'r2'], ['r', 'r2']).values()]).toEqual([0, 1, 2, 1, 0]);
  });
});

describe('the picture', () => {
  const row = (n: number, at: number): { x: number; y: number; far: number }[] => Array.from({ length: n }, (_, i) => ({ x: 200 + i * 210, y: 500, far: Math.abs(i - at) }));
  it('strikes her at 90, then one minion every 47 ms to both ends, and a full row of seven is over by 500', () => {
    const s = buildStorm(row(7, 3), [{ i: 3, horns: true }], -1, false);
    expect(s.row.map((c) => c.hit)).toEqual([231, 184, 137, 90, 137, 184, 231]);
    expect(Math.max(...buildStorm(row(7, 0), [{ i: 0, horns: true }], -1, false).row.map((c) => c.hit))).toBeLessThanOrEqual(STORM.strike + 6 * STORM.step);
    expect(s.end).toBeLessThanOrEqual(500 + 220);
    expect(stormHitAt(0)).toBe(STORM.lead + STORM.strike);
  });
  it('the horns curl past her top edge on your side, turned over on the enemy side, and stop short of the row above', () => {
    const mine = buildStorm(row(3, 1), [{ i: 1, horns: true }], -1, false).horns[0]!;
    const theirs = buildStorm(row(3, 1), [{ i: 1, horns: true }], 1, false).horns[0]!;
    const tip = (h: typeof mine): number => h.horns[0]!.at(1).y - h.y;
    expect(tip(mine)).toBeLessThan(-115);
    expect(tip(theirs)).toBeGreaterThan(115);
    expect(Math.abs(tip(mine))).toBeCloseTo(74 + (196 - 74) * HORN_RISE, 0);
  });
  it('a repeat is lighter: no horns', () => {
    const lite = buildStorm(row(5, 2), [{ i: 2, horns: false }], -1, true);
    expect(lite.horns).toHaveLength(0);
    expect(lite.bolts.length).toBeLessThan(buildStorm(row(5, 2), [{ i: 2, horns: true }], -1, false).bolts.length);
  });
  it('is a pure function of time, gone at its end, and a full row (two Rachels) fits the picture budget', () => {
    const s = buildStorm(row(7, 3), [{ i: 1, horns: true }, { i: 5, horns: true }], -1, false);
    const at = (t: number): FireBuf => { const b = new FireBuf(); drawStorm(b, t, s); return b; };
    expect([...at(180).v.subarray(0, 300)]).toEqual([...at(180).v.subarray(0, 300)]);
    let peak = 0;
    for (let t = -75; t < s.end; t += 8) peak = Math.max(peak, at(t).n);
    expect(peak).toBeGreaterThan(0);
    expect(peak).toBeLessThan(MAX_PICTURES);
    expect(at(s.end + 1).n).toBe(0);
  });
  it('the cards flash white hot on the strike and are home, unscaled, at the end; she swells only a touch', () => {
    expect(struckPose(-10).flash).toBe(0);
    expect(struckPose(20).flash).toBeGreaterThan(0.4);
    expect(Math.abs(struckPose(400).s - 1)).toBeLessThan(0.01);
    expect(Math.max(...Array.from({ length: 60 }, (_, i) => rachelPose(i * 8 - 80).s))).toBeLessThan(1.12);
  });
});

describe('in play', () => {
  it('sends one run per call, struck at the hit times whatever can be drawn, with one sound', () => {
    const els = ['a', 'r', 'b'].map((u, i) => boardCard(i, u));
    const hits = stormRow(['a', 'r', 'b'].map((uid, i) => ({ uid, el: els[i]!, far: Math.abs(i - 1) })), { rachels: ['r'], enemy: false, delayMs: 100 });
    expect([...hits.entries()]).toEqual([['a', 100 + stormHitAt(1)], ['r', 100 + stormHitAt(0)], ['b', 100 + stormHitAt(1)]]);
    expect(stormsLive()).toBe(1);
    run(200);
    expect(fx.sounds).toEqual([{ speed: 1, again: false }]);
    run(1000);
    expect(stormsLive()).toBe(0);
  });
  it('a second trigger while her horns are still up plays the lighter repeat with the quieter sound', () => {
    const els = ['a', 'r', 'b'].map((u, i) => boardCard(i, u));
    const m = ['a', 'r', 'b'].map((uid, i) => ({ uid, el: els[i]!, far: Math.abs(i - 1) }));
    stormRow(m, { rachels: ['r'], enemy: false });
    stormRow(m, { rachels: ['r'], enemy: false, delayMs: 160 });
    run(800);
    expect(fx.sounds).toEqual([{ speed: 1, again: false }, { speed: 1, again: true }]);
    stormRow(m, { rachels: ['r'], enemy: false });
    run(100);
    expect(fx.sounds.at(-1)).toEqual({ speed: 1, again: false });
  });
  it('the Shop: each gain joins her one run down the row, so one trigger is one run and one sound', () => {
    ['a', 'r', 'b', 'c'].forEach((u, i) => boardCard(i, u));
    const at = ['a', 'r', 'b', 'c'].map((u) => askStorm('r', u));
    expect(at).toEqual([stormHitAt(1), stormHitAt(0), stormHitAt(1), stormHitAt(2)]);
    run(200);
    expect(fx.sounds).toHaveLength(1);
    expect(askStorm('r', 'a')).not.toBeNull(); // she gave to it again: a new trigger, a new run
    run(200);
    expect(fx.sounds).toHaveLength(2);
    expect(askStorm('r', 'gone')).toBeNull();
  });
  it('End of Turn: her gift joins the run and its number is held for the strike; anyone else\'s is left alone', () => {
    ['a', 'r'].forEach((u, i) => boardCard(i, u));
    expect(stormHold({ cardId: 'dm_ruinouslord', uid: 'r' }, 'a', 2, 1)).toBe(false);
    expect(stormHold({ cardId: RACHEL_ID, uid: 'r' }, 'a', 0, 0)).toBe(false);
    expect(heldFor('a')).toBeNull();
    expect(stormHold({ cardId: RACHEL_ID, uid: 'r' }, 'a', 2, 1)).toBe(true);
    expect(heldFor('a')).not.toBeNull();
    expect(stormsLive()).toBe(1);
    releaseStat('a');
  });
  it('her Shop gift plays the storm instead of the stock ribbon; Ruinous Lord keeps his', () => {
    ['a', 'r'].forEach((u, i) => boardCard(i, u));
    const land = fireBuffFx({ source: { x: 1, y: 1 }, target: { x: 2, y: 2 }, cardId: RACHEL_ID, tribe: 'demon', sourceless: false, uids: { source: 'r', target: 'a' } });
    expect(land).toBe(stormHitAt(1));
    expect(stormsLive()).toBe(1);
    clearStorms();
    fireBuffFx({ source: { x: 1, y: 1 }, target: { x: 2, y: 2 }, cardId: 'dm_ruinouslord', tribe: 'demon', sourceless: false, uids: { source: 'r', target: 'a' } });
    expect(stormsLive()).toBe(0);
  });
});

describe('the sound', () => {
  it('is the approved mix: windup, her own zap and a little of the heavy hit, at the approved level', () => {
    expect(HORNS_FULL.map((c) => c[1])).toEqual(['windup', 'fx/rr-zap', 'fx/combo-heavy']);
    expect(HORNS_FULL.map((c) => +c[2].toFixed(3))).toEqual([0.195, 0.148, 0.014]);
    expect(HORNS_AGAIN.map((c) => c[1])).toEqual(['fx/rr-zap']);
    expect(HORNS_AGAIN[0]![2]).toBeLessThan(HORNS_FULL[1]![2]);
    expect(fs.existsSync(path.join(__dirname, '../audio/fx/rr-zap.mp3'))).toBe(true);
    expect(CARD_FX_CLIPS[RACHEL_ID]).toEqual(expect.arrayContaining(['fx/rr-zap', 'fx/combo-heavy']));
  });
  it('never stacks: a copy right on top of another is dropped, a pile is softened and capped', () => {
    expect(pileLevel([], 1000)).toBe(1);
    expect(pileLevel([1000 - SAME_MS + 5], 1000)).toBe(0);
    expect(pileLevel([700], 1000)).toBeLessThan(1);
    expect(pileLevel(Array.from({ length: PILE_MAX }, (_, i) => 500 + i * 100), 1000)).toBe(0);
  });
});
