// @vitest-environment jsdom
/**
 * CHRONOS, DRAWING IN TIME (R-CHRONOS-DRAW-01, owner 2026-12-20): the picture, its times, which End of Turn beats are his, and
 * that End of Turn is no longer for it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: [] as unknown[][] }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, getTimeScale: () => 1, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('./selfCards', () => ({ SelfCards: class { mesh = {}; setCard(): void {} draw(): void {} hide(): void {} clear(): void {} link(): void {} destroy(): void {} } }));
vi.mock('../shardStream/cardCut', async (real) => ({
  ...(await real<typeof import('../shardStream/cardCut')>()),
  CutCard: class { mesh = { visible: false }; setCard(): void {} drawLit(): void {} link(): void {} destroy(): void {} },
  cardReady: () => false, levelBox: () => null, frameBox: () => ({ w: 190 }), cardCentre: () => ({ x: 300, y: 800 }),
}));
vi.mock('../sfx', async (real) => {
  const m = await real<typeof import('../sfx')>();
  return { CHRONOS_DRAW_MIX: m.CHRONOS_DRAW_MIX, sfx: { chronosDraw: (cues: unknown[][]) => { fx.sounds.push(...cues); return { stop(): void {} }; }, warmChronosDraw: () => {} } };
});
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import { CARD_INDEX } from '@game/content';
import { createRun, reduceWithPresentation, type BoardCard, type RunState } from '@game/sim';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { shippedBeatConfig } from '../choreographer/beatConfig';
import { compileTimeline } from '../choreographer/compileTimeline';
import type { CompiledBeat } from '../choreographer/timelineTypes';
import { FireBuf } from '../felFire/fireMesh';
import { CHRONOS_DRAW_MIX } from '../sfx';
import { chronosLeadIn, chronosRepeatOf } from './combatDraw';
import { channelLevel, chronosPose, drawAura, drawMinion, minionTick, selvesAt, sway, TK, type ChronosPose, type Self } from './drawPaint';
import { clearDrawingInTime, drawsLive, playDrawingInTime } from './drawFx';
import { DRAW, drawSounds, onLeadClock, playEnd, type DrawPlan } from './drawTiming';
import { planEotChannels, withDrawingInTime } from './eotChannels';

const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) for (const fn of [...fx.ticks]) fn(16); };
beforeEach(() => { vi.useFakeTimers(); fx.sounds = []; });
afterEach(() => { clearDrawingInTime(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

const one: DrawPlan = { chronos: 'c', repeats: [{ at: 450, lead: 450, minion: 'm' }], release: 1050 };
const pose = (): ChronosPose => ({ x: 0, y: 0, rot: 0, s: 1, flash: 0, v: 0 });

describe('the picture', () => {
  it('he rises into the lead-in, holds through the repeat and is gone soon after he lets go', () => {
    expect(channelLevel(one, 0)).toBeLessThan(0.01);
    expect(channelLevel(one, 200)).toBeGreaterThan(0.5);
    expect(channelLevel(one, 800)).toBeCloseTo(1, 2);
    expect(channelLevel(one, one.release + DRAW.fade)).toBe(0);
  });
  it('a Gilded channel holds between its two repeats and lets go once', () => {
    const two: DrawPlan = { chronos: 'c', repeats: [{ at: 450, lead: 450, minion: 'm' }, { at: 1150, lead: 450, minion: 'm' }], release: 1750 };
    for (let t = 500; t <= two.release - 130; t += 50) expect(channelLevel(two, t)).toBeGreaterThan(0.99);
  });
  it('the sway is slow and light: about two units, never a fast buzz', () => {
    let big = 0, flips = 0, prev = 0;
    for (let t = 0; t < 1000; t++) { const x = sway(t, 1).x; big = Math.max(big, Math.abs(x)); if (Math.sign(x) !== Math.sign(prev) && prev !== 0) flips++; prev = x; }
    expect(big).toBeLessThan(2.6);
    expect(flips / 2).toBeLessThan(6); // fewer than six full swings a second
  });
  it('he is lit softly and grows a little, never past 8%', () => {
    let s = 0, f = 0;
    for (let t = 0; t < playEnd(one); t += 5) { const p = chronosPose(one, t, pose()); s = Math.max(s, p.s); f = Math.max(f, p.flash); }
    expect(s).toBeGreaterThan(1.03);
    expect(s).toBeLessThan(1.08);
    expect(f).toBeLessThan(0.5);
    expect(chronosPose(one, playEnd(one), pose()).flash).toBe(0);
  });
  it('the second selves: four a side slide out, fold home one by one, and are all home as the repeat starts', () => {
    const out: Self[] = [];
    expect(selvesAt(-430, out)).toHaveLength(0);
    expect(selvesAt(-300, out, false)).toHaveLength(8);
    expect(selvesAt(-150, out, false)).toHaveLength(6); // the outermost pair is home
    expect(selvesAt(-10, out)).toHaveLength(0);
    expect(selvesAt(0, out)).toHaveLength(0);
    for (const q of [-400, -300, -100]) for (const s of selvesAt(q, out)) { expect(s.alpha).toBeLessThanOrEqual(0.95); expect(Math.abs(s.dx)).toBeLessThan(260); }
  });
  it('a step home flashes the minion, the last one brightest, and it is over soon after the repeat starts', () => {
    expect(minionTick(-210).flash).toBe(0);
    expect(minionTick(-195).flash).toBeGreaterThan(0.25);
    expect(minionTick(-30).flash).toBeGreaterThan(minionTick(-195).flash);
    expect(minionTick(150).flash).toBe(0);
  });
  it('the minion part draws its rings under the card, a soft one each step, and nothing before the selves', () => {
    const e = new FireBuf(), U = { x: 900, y: 800, k: 1 };
    drawMinion(e, -500, U);
    expect(e.n).toBe(0);
    drawMinion(e, -100, U);
    const kinds = Array.from({ length: e.n }, (_, i) => e.v[i * 20 + 4]!);
    expect(kinds.filter((k) => Math.floor(k) === TK.SHOCK).length).toBeGreaterThanOrEqual(2);
  });
  it('the aura belongs to the table: it is drawn where he rests whatever his sway', () => {
    const at = (t: number): number[] => { const e = new FireBuf(); drawAura(e, one, t, { x: 300, y: 800, k: 1 }, 1, 17); return [e.v[0]!, e.v[1]!]; };
    expect(at(600)).toEqual([300, 800]);
    expect(at(637)).toEqual([300, 800]);
  });
  it('no picture darkens the board: every kind it draws is light', () => {
    const e = new FireBuf();
    for (let t = 0; t < playEnd(one); t += 40) { drawAura(e, one, t, { x: 300, y: 800, k: 1 }, channelLevel(one, t), 17); drawMinion(e, onLeadClock(t - 450, 450), { x: 900, y: 800, k: 1 }); }
    const kinds = new Set(Array.from({ length: e.n }, (_, i) => Math.floor(e.v[i * 20 + 4]!)));
    expect([...kinds].every((k) => [0, TK.HAZE, TK.SHOCK, TK.GOLD].includes(k))).toBe(true);
  });
});

describe('its times and its sound', () => {
  it('a shorter lead-in squeezes the steps, and they still land before the repeat', () => {
    expect(onLeadClock(-150, 300)).toBe(-225);
    expect(onLeadClock(100, 300)).toBe(100);
    const plan: DrawPlan = { chronos: 'c', repeats: [{ at: 300, lead: 300, minion: null }], release: 900 };
    const s = drawSounds(plan, CHRONOS_DRAW_MIX);
    expect(s[0]).toEqual([0, 'fx/ch-draw', CHRONOS_DRAW_MIX.swell[1], 1]);
    expect(s.slice(1).every(([at]) => at < 300 && at > 0)).toBe(true);
  });
  it('"Drawn in": a swell 450 ms ahead of each repeat and four quiet ticks, rising, at the measured levels; no hum', () => {
    const plan: DrawPlan = { chronos: 'c', repeats: [{ at: 450, lead: 450, minion: 'm' }, { at: 1150, lead: 450, minion: 'm' }], release: 1750 };
    const s = drawSounds(plan, CHRONOS_DRAW_MIX);
    expect(s.map((c) => [c[0], c[1]])).toEqual([
      [0, 'fx/ch-draw'], [250, 'turntick-1'], [305, 'turntick-2'], [360, 'turntick-3'], [415, 'turntick-4'],
      [700, 'fx/ch-draw'], [950, 'turntick-1'], [1005, 'turntick-2'], [1060, 'turntick-3'], [1115, 'turntick-4'],
    ]);
    // R-CHRONOS-DRAW-01: measured leaving the game at about -27 dB (the other special effects: -20 to -27).
    expect(CHRONOS_DRAW_MIX).toEqual({ swell: ['fx/ch-draw', 0.283], ticks: [['turntick-1', 0.0554, 1], ['turntick-2', 0.0679, 1.12], ['turntick-3', 0.0917, 1.24], ['turntick-4', 0.1187, 1.36]] });
    expect(s.every((c) => !/hum|drone|pad/i.test(c[1]))).toBe(true);
  });
});

/** A compiled beat, as little of one as these need. */
const beat = (id: string, startMs: number, o: Partial<CompiledBeat> = {}): CompiledBeat => ({
  id, nodeId: id, mode: 'ownBeat', lane: 'source', startMs, deliveryMs: startMs + 200, completionMs: startMs + 500, recoveryEndMs: startMs + 650,
  source: { kind: 'minion', id: 'k_assembler', label: 'A', uid: 'a', side: 'player' }, trigger: 'endOfTurn', ...o,
} as CompiledBeat);

describe('which End of Turn beats are his', () => {
  it('each minion\'s repeat is its own channel; he rests through each first fire', () => {
    const ch = planEotChannels([
      beat('a0', 0), beat('a1', 700, { chronos: { uid: 'c', tick: 0 } }),
      beat('b0', 1400, { source: { kind: 'minion', id: 'x', label: 'B', uid: 'b', side: 'player' } }),
      beat('b1', 2100, { source: { kind: 'minion', id: 'x', label: 'B', uid: 'b', side: 'player' }, chronos: { uid: 'c', tick: 0 } }),
    ]);
    expect(ch.map((c) => c.startMs)).toEqual([250, 1650]);
    expect(ch[0]!.plan).toEqual({ chronos: 'c', release: 1050, repeats: [{ at: 450, lead: 450, minion: 'a' }] });
    expect(ch[1]!.plan.repeats[0]!.minion).toBe('b');
  });
  it('a Gilded Chronos channels through both repeats and lets go once, after what the last one set off is done', () => {
    const ch = planEotChannels([
      beat('a0', 0), beat('a1', 700, { chronos: { uid: 'c', tick: 0 } }), beat('a2', 1190, { chronos: { uid: 'c', tick: 0 } }),
      beat('kid', 1300, { parentBeatId: 'a2', completionMs: 2400 }),
    ]);
    expect(ch).toHaveLength(1);
    expect(ch[0]!.plan.repeats.map((r) => [r.at, r.lead])).toEqual([[450, 450], [940, 450]]);
    expect(ch[0]!.plan.release).toBe(2400 - 250);
  });
  it('a repeat that comes sooner gets a shorter lead-in; a repeat\'s later ticks are not new repeats', () => {
    const ch = planEotChannels([beat('a0', 0), beat('a1', 300, { chronos: { uid: 'c', tick: 0 } }), beat('a1b', 500, { chronos: { uid: 'c', tick: 1 } })]);
    expect(ch[0]!.plan.repeats).toEqual([{ at: 300, lead: 300, minion: 'a' }]);
    expect(ch[0]!.startMs).toBe(0);
  });
  it('a rune or the hero has no minion to draw the selves on: he channels alone', () => {
    const ch = planEotChannels([beat('r0', 0, { source: { kind: 'rune', id: 'rune_coffers', label: 'Coffers', side: 'player' } }), beat('r1', 700, { source: { kind: 'rune', id: 'rune_coffers', label: 'Coffers', side: 'player' }, chronos: { uid: 'c', tick: 0 } })]);
    expect(ch[0]!.plan.repeats[0]!.minion).toBeNull();
  });
  it('the player starts each channel as the clock reaches it, once, even when a frame skips past it', () => {
    const seen: number[] = [];
    const base = { advanceTo: vi.fn(), seek: vi.fn(), finish: vi.fn(), projection: vi.fn(), playheadMs: () => 0, isComplete: () => false };
    const p = withDrawingInTime(base as never, [{ startMs: 250, plan: one }, { startMs: 900, plan: one }], (_c, late) => seen.push(late));
    p.advanceTo(100); p.advanceTo(260); p.advanceTo(300); p.advanceTo(1000);
    expect(seen).toEqual([10, 100]);
    expect(base.advanceTo).toHaveBeenCalledTimes(4);
  });
});

describe('End of Turn is no longer for him (4 End of Turn minions and a Gilded Chronos)', () => {
  const card = (uid: string, cardId: string, golden = false): BoardCard =>
    ({ uid, cardId, tribe: CARD_INDEX[cardId]!.tribe, attack: 3, health: 3, keywords: [], golden }) as BoardCard;
  const timeline = (strip: boolean) => {
    const s = { ...createRun(3, 'warden'), phase: 'recruit', hand: [], board: [card('a', 'k_assembler'), card('b', 'k_assembler'), card('c', 'chronos', true), card('d', 'k_assembler'), card('e', 'k_assembler')] } as RunState;
    const batch = reduceWithPresentation(s, { type: 'faceOmen' }, true).batch!;
    if (strip) for (const e of batch.events) delete (e as { chronos?: unknown }).chronos;
    return compileTimeline(normalizePresentationBatch(batch), { config: shippedBeatConfig() });
  };
  it('the same length with his marks as without them, and every repeat of every minion is his', () => {
    const marked = timeline(false), plain = timeline(true);
    expect(marked.durationMs).toBe(plain.durationMs);
    const ch = planEotChannels(marked.beats);
    expect(ch).toHaveLength(4);
    expect(ch.every((c) => c.plan.repeats.length === 2)).toBe(true);
    // The channels never overlap: each lets go before (or as) the next one opens, or the next opens on its own tail.
    console.info(`[chronos draw] End of Turn: ${Math.round(plain.durationMs)} ms before, ${Math.round(marked.durationMs)} ms after; channels at ${ch.map((c) => Math.round(c.startMs)).join(', ')}`);
  });
});

describe('the fight', () => {
  it('only an End of Turn fire he added is his', () => {
    const of = (e: unknown): ReturnType<typeof chronosRepeatOf> => chronosRepeatOf({ primary: e } as Parameters<typeof chronosRepeatOf>[0]);
    expect(of({ type: 'shout', source: 'r', target: 'm', eot: true, chronos: 'c' })).toEqual({ chronos: 'c', target: 'm' });
    expect(of({ type: 'shout', source: 'r', target: 'm', eot: true })).toBeNull();
    expect(of({ type: 'shout', source: 'r', target: 'm', drakko: 'd' })).toBeNull();
  });
  it('his lead-in fits in the wait before the repeat, so the fight is no longer', () => {
    expect(chronosLeadIn(600, 1)).toEqual({ at: 150, lead: 450 });
    expect(chronosLeadIn(300, 1)).toEqual({ at: 0, lead: 300 });
    expect(chronosLeadIn(300, 2)).toEqual({ at: 75, lead: 450 });
  });
});

describe('playing it', () => {
  const unit = (): HTMLElement => { const u = document.createElement('div'), c = document.createElement('div'); c.className = 'card'; u.appendChild(c); document.body.appendChild(u); return u; };
  it('plays, sounds once, and cleans up after itself', () => {
    const ok = playDrawingInTime({ chronos: { unit: unit() }, repeats: [{ at: 450, lead: 450, minion: { unit: unit() } }], release: 1050 });
    expect(ok).toBe(true);
    expect(drawsLive()).toBe(1);
    expect(fx.sounds.length).toBe(5);
    run(playEnd(one) + 50);
    expect(drawsLive()).toBe(0);
    expect(fx.layers).toBe(0);
  });
  it('a Skip draws and sounds nothing; nothing on screen plays nothing', () => {
    expect(playDrawingInTime({ chronos: { unit: unit() }, repeats: [{ at: 450, lead: 450, minion: null }], release: 1050, speed: 12 })).toBe(false);
    expect(playDrawingInTime({ chronos: null, repeats: [{ at: 450, lead: 450, minion: null }], release: 1050 })).toBe(false);
    expect(fx.sounds.length).toBe(0);
  });
  it('a clear ends every play at once', () => {
    playDrawingInTime({ chronos: { unit: unit() }, repeats: [{ at: 450, lead: 450, minion: null }], release: 1050 });
    clearDrawingInTime();
    expect(drawsLive()).toBe(0);
    expect(fx.layers).toBe(0);
  });
});
