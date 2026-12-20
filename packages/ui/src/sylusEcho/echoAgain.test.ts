// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: 0, skulls: 0, ghosts: 0 }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, ensureUnderSlot: async () => null, ensureAboveSlot: async () => null, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
    deathrattle: () => { fx.skulls++; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('../shardStream/cardCut', async (real) => {
  class CutCard { mesh = { position: { set(): void {} }, rotation: 0 }; setCard(): void {} drawLit(): void {} clear(): void {} link(): void {} destroy(): void {} }
  return { ...(await real<typeof import('../shardStream/cardCut')>()), CutCard, cardReady: () => false };
});
vi.mock('./ghostCard', () => ({ GhostCard: class { mesh = {}; setCard(): void {} draw(_x: number, _y: number, p: unknown): void { if (p) fx.ghosts++; } clear(): void {} link(): void {} destroy(): void {} } }));
vi.mock('../sfx', () => ({ sfx: { echoAgain: () => { fx.sounds++; return { stop(): void {} }; }, warmEchoAgain: () => {} } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { createRun, reduceWithPresentation, type BoardCard, type RunState } from '@game/sim';
import { compileMoments } from '../choreo/compile';
import { echoAgainOf, fallenAt, lastEchoAgainOf, nextEchoAgain } from '../choreo/channels/echoAgain';
import { holdMs } from '../choreo/clock';
import { holdShopEchoes, planShopEchoes, releaseShopEcho, shopSlotOpenMs, shopSlotTakers, type EchoRepeat } from '../choreo/echoAgainShop';
import { SHOP_CHAIN_SLOT_MS } from '../choreo/shoutChain';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { compileTimeline } from '../choreographer/compileTimeline';
import { FireBuf, K, MAX_PICTURES } from '../felFire/fireMesh';
import { NO_SOT_HOLDS, planSotBeats, sotHolding, type SotCue } from '../sotBeats';
import { drawEchoAgain, ghostPose, SmokePath, sylusPose } from './echoDraw';
import { clearEchoAgain, echoesLive, playEchoAgain } from './echoFx';
import { ECHO_AGAIN, ECHO_AGAIN_AFTER_MS } from './echoTiming';

const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) for (const fn of [...fx.ticks]) fn(16); };
beforeEach(() => { vi.useFakeTimers(); Object.assign(fx, { sounds: 0, skulls: 0, ghosts: 0 }); });
afterEach(() => { clearEchoAgain(); fx.ticks.clear(); vi.useRealTimers(); });

describe('the picture (R-SYLUS-ECHO-AGAIN-01)', () => {
  const A = { x: 300, y: 800 }, draw = (b: number, bx = 900, up: 1 | -1 = -1): FireBuf => {
    const e = new FireBuf(), p = new SmokePath(), C = { x: bx, y: 800 };
    p.set(A, C, up);
    drawEchoAgain(e, b, A, C, p);
    return e;
  };
  it('is a pure function of time, is gone at its end, and fits the picture budget from one end of the row to the other', () => {
    expect([...draw(300).v.subarray(0, 400)]).toEqual([...draw(300).v.subarray(0, 400)]);
    expect([draw(-1).n, draw(ECHO_AGAIN.end).n]).toEqual([0, 0]);
    for (let b = 0; b < ECHO_AGAIN.end; b += 10) for (const x of [300, 490, 1600]) expect(draw(b, x).n).toBeLessThan(MAX_PICTURES);
  });
  it('draws no dark picture at any moment (R-FX-NO-DARKEN-01)', () => {
    for (let b = 0; b < ECHO_AGAIN.end; b += 10) {
      const e = draw(b);
      for (let i = 0; i < e.n; i++) expect(e.v[i * (e.v.length / MAX_PICTURES) + 4]).not.toBe(K.DARK);
    }
  });
  it('the smoke goes round the middle of the table, for either side', () => {
    const p = new SmokePath(), C = { x: 900, y: 800 }, at = { x: 0, y: 0 };
    p.set(A, C, -1);
    expect(p.at(0.5, at).y).toBeLessThan(700);
    expect(Math.hypot(p.at(0, at).x - A.x, at.y - A.y)).toBeLessThan(1);
    expect(Math.hypot(p.at(1, at).x - C.x, at.y - C.y)).toBeLessThan(1);
    p.set(A, C, 1);
    expect(p.at(0.5, at).y).toBeGreaterThan(900);
  });
  it('the dead minion shows faintly until the ring closes, then goes; Sylus swells a little and settles', () => {
    expect(ghostPose(100)).toBeNull();
    expect(ghostPose(450)!.alpha).toBeGreaterThan(0.5);
    expect(ghostPose(450)!.alpha).toBeLessThan(0.7);
    expect(ghostPose(ECHO_AGAIN.payout + 200)).toBeNull();
    expect(sylusPose(240).s).toBeCloseTo(1.07, 2);
    expect(sylusPose(ECHO_AGAIN.payout).s).toBeCloseTo(1, 3);
  });
});

describe('playing it', () => {
  const S = { unit: null, slot: { cx: 300, cy: 800, w: 190 } }, C = { unit: null, slot: { cx: 900, cy: 800, w: 190 } }, picture = document.createElement('canvas');
  it('one repeat: one sound, the Echo skull once more, the ghost, and nothing left behind', () => {
    expect(playEchoAgain({ sylus: S, body: C, ghost: true, picture })).toBe(true);
    run(ECHO_AGAIN.skull - 20);
    expect([fx.sounds, fx.skulls]).toEqual([1, 0]);
    run(ECHO_AGAIN.end);
    expect(fx.skulls).toBe(1);
    expect(fx.ghosts).toBeGreaterThan(10);
    expect([echoesLive(), fx.layers]).toEqual([0, 0]);
  });
  it('a minion that is still alive gets no ghost', () => {
    playEchoAgain({ sylus: S, body: C, ghost: false });
    run(ECHO_AGAIN.end + 40);
    expect(fx.ghosts).toBe(0);
  });
  it('a Skip, or a Sylus with no place on screen, draws nothing; a reset ends it', () => {
    expect(playEchoAgain({ sylus: S, body: C, ghost: true, speed: 16 })).toBe(false);
    expect(playEchoAgain({ sylus: { unit: null }, body: C, ghost: true })).toBe(false);
    expect(fx.sounds).toBe(0);
    playEchoAgain({ sylus: S, body: C, ghost: false });
    clearEchoAgain();
    expect([echoesLive(), fx.layers]).toEqual([0, 0]);
  });
});

describe('in a fight', () => {
  const fight = (golden: boolean): ReturnType<typeof simulate> => {
    const mine: BoardMinion[] = [{ cardId: 'pack', attack: 1, health: 1 }, { cardId: 'sylus', attack: 0, health: 4000, golden }];
    return simulate(mine, [{ cardId: 'omen', attack: 50, health: 4000 }], makeRng(7), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
  };
  it('each repeat is its own moment, holds until the ring has closed, and comes before what that repeat does', () => {
    const { events } = fight(true), moments = compileMoments(events);
    const at = moments.flatMap((m, i) => (echoAgainOf(m) ? [i] : []));
    expect(at).toHaveLength(2);
    for (const i of at) {
      expect(moments[i]!.end - moments[i]!.start).toBe(1);
      expect(moments[i + 1]!.kind).toBe('summon');
      for (const speed of [1, 2, 4]) expect(holdMs(moments[i + 1]!, moments[i], speed)).toBeCloseTo(ECHO_AGAIN.payout / speed, 6);
    }
  });
  it('knows which repeat is next, which is last, and that the body is dead', () => {
    const { events } = fight(true), idx = events.flatMap((e, i) => (e.type === 'echoAgain' ? [i] : [])), uid = (events[idx[0]!] as { target: string }).target;
    expect(nextEchoAgain(events, 0, uid)).toBe(idx[0]);
    expect(nextEchoAgain(events, idx[0]!, uid)).toBe(idx[1]);
    expect(nextEchoAgain(events, idx[1]!, uid)).toBe(events.length);
    expect(lastEchoAgainOf(events).get(uid)).toBe(idx[1]);
    expect(fallenAt(events, idx[0]!, uid)).toBe(true);
    expect(fallenAt(events, 1, uid)).toBe(false);
  });
});

type Buff = RunState['recruitBuffFx'][number];
const buff = (targetUid: string, attack = 1): Buff => ({ targetUid, attack, health: 0, sourceCardId: 'spore', sourceTribe: 'neutral', kind: 'deathrattle' });
const repeat = (o: Partial<EchoRepeat>): EchoRepeat => ({ sourceUid: 's', targetUid: 'e', cardId: 'spore', fxStart: 0, fxEnd: 0, gains: [], arrivals: [], ...o });

describe('in the Shop', () => {
  const buffs = [buff('a'), buff('a'), buff('a'), buff('b', 5)];
  const repeats = [repeat({ fxStart: 1, fxEnd: 2, gains: [{ uid: 'a', attack: 1, health: 2 }], arrivals: ['n1'] }), repeat({ fxStart: 2, fxEnd: 3, gains: [{ uid: 'a', attack: 1, health: 0 }], arrivals: ['n2', 'gone'] })];
  const plan = planShopEchoes({ repeats, buffs, links: [], zoneOf: (u) => (u === 'n1' ? 'board' : u === 'n2' ? 'hand' : null), leadMs: 300 });
  const stirs = plan.cues.filter((c) => c.kind === 'stir').map((c) => c.at);

  it('the Echo itself plays at once; each repeat then has the stage to itself', () => {
    expect(plan.buffAt.has(buffs[0]!)).toBe(false);
    expect(stirs[0]).toBe(300 + ECHO_AGAIN_AFTER_MS);
    expect(plan.buffAt.get(buffs[1]!)).toBe(stirs[0]! + ECHO_AGAIN.payout);
    expect(stirs[1]).toBe(stirs[0]! + ECHO_AGAIN.payout + ECHO_AGAIN_AFTER_MS);
    expect(plan.arriveAt).toEqual(new Map([['n1', stirs[0]! + ECHO_AGAIN.payout], ['n2', stirs[1]! + ECHO_AGAIN.payout]]));
    expect(plan.buffAt.get(buffs[3]!)).toBe(plan.endMs); // what came after the repeats waits for them
  });
  it('holds exactly what the repeats gave, and lands all of it', () => {
    const held = holdShopEchoes(NO_SOT_HOLDS, plan);
    expect(held.stats).toEqual({ a: { attack: 2, health: 2 }, b: { attack: 5, health: 0 } });
    expect([[...held.board!], [...held.hand!]]).toEqual([['n1'], ['n2']]);
    const half = plan.cues.filter((c) => c.at <= stirs[1]!).reduce(releaseShopEcho, held);
    expect(half.stats!.a).toEqual({ attack: 1, health: 0 });
    expect(sotHolding(plan.cues.reduce(releaseShopEcho, held))).toBe(false);
  });
  it('never holds a number another effect already holds', () => {
    const p = planShopEchoes({ repeats, buffs, links: [], zoneOf: () => null, ownedElsewhere: (u) => u === 'a' });
    expect(holdShopEchoes(NO_SOT_HOLDS, p).stats).toEqual({ b: { attack: 5, health: 0 } });
  });
  it('Shouts a repeat sets off go one by one inside it', () => {
    const link = (fxStart: number): NonNullable<RunState['shoutLinkFx']>[number] => ({ fromUid: 'e', fromCardId: 'b2_dawnclaw', toUid: 'a', fxStart, fxEnd: fxStart + 1 }) as NonNullable<RunState['shoutLinkFx']>[number];
    const links = [link(0), link(1), link(2)];
    const p = planShopEchoes({ repeats: [repeat({ fxStart: 1, fxEnd: 3 })], buffs, links, zoneOf: () => null }), [at] = p.cues.filter((c) => c.kind === 'stir');
    expect(at!.at).toBeGreaterThanOrEqual(SHOP_CHAIN_SLOT_MS);
    expect(links.map((l) => p.linkAt.get(l))).toEqual([0, at!.at + ECHO_AGAIN.payout, at!.at + ECHO_AGAIN.payout + SHOP_CHAIN_SLOT_MS]);
  });
  it('the dead minion\'s place stays open until the last ring closes, or a summon is about to take one', () => {
    expect(shopSlotOpenMs(plan, 200)).toBe(stirs[0]! + ECHO_AGAIN.payout - 200);
    const bare = planShopEchoes({ repeats, buffs, links: [], zoneOf: () => null });
    expect(shopSlotOpenMs(bare, 200)).toBe(bare.cues.filter((c) => c.kind === 'pay')[1]!.at);
    // The Echo's own summon already stands there: the row moves up at once.
    const held = [...plan.arriveAt.keys()][0]!, uids = (...u: string[]) => u.map((uid) => ({ uid }));
    expect(shopSlotTakers(uids('a', 'dead'), uids('a', 'pup', held), plan)).toEqual(['pup']);
    expect(shopSlotOpenMs(plan, 200, true)).toBe(0);
  });
});

describe('at Start of Turn', () => {
  it('a repeat follows the beat\'s own payoff with its own, and the beat takes that much longer', () => {
    const beat = { source: { kind: 'rune' as const, id: 'r' }, gains: [{ uid: 'a', attack: 2, health: 2 }], summons: ['n1', 'n2'] } as unknown as Parameters<typeof planSotBeats>[0][number];
    const plain = planSotBeats([beat]), again = planSotBeats([{ ...beat, echoAgain: [repeat({ gains: [{ uid: 'a', attack: 1, health: 1 }], arrivals: ['n2'] })] }]);
    const stir = again.cues.find((c) => c.kind === 'echoAgain')!;
    expect(again.durationMs).toBeGreaterThan(plain.durationMs + ECHO_AGAIN.payout - 200);
    expect(again.cues.filter((c): c is Extract<SotCue, { kind: 'gain' }> => c.kind === 'gain').map((c) => [c.attack, c.at >= stir.at + ECHO_AGAIN.payout])).toEqual([[1, false], [1, true]]);
    expect(again.cues.filter((c): c is Extract<SotCue, { kind: 'arrive' }> => c.kind === 'arrive').map((c) => [c.uid, c.at >= stir.at + ECHO_AGAIN.payout])).toEqual([['n1', false], ['n2', true]]);
  });
});

describe('at End of Turn', () => {
  const mk = (id: string, uid: string, golden = false): BoardCard => { const d = CARD_INDEX[id]!; return { uid, cardId: id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden } as BoardCard; };
  const timelineOf = (...sylus: BoardCard[]): ReturnType<typeof compileTimeline> => {
    const s = { ...createRun(1, 'warden'), wave: 6, phase: 'recruit', questRecurringEndOfTurn: ['triggerLeftmostEcho'], board: [mk('pack', 'e1'), ...sylus] } as unknown as RunState;
    return compileTimeline(normalizePresentationBatch(reduceWithPresentation(s, { type: 'faceOmen' }, true).batch!));
  };
  it('the repeats play one after another, each paying as its ring closes, and the beat grows with every one', () => {
    const none = timelineOf(), one = timelineOf(mk('sylus', 's1')), two = timelineOf(mk('sylus', 's1', true));
    expect(one.durationMs).toBeGreaterThan(none.durationMs + ECHO_AGAIN.payout);
    expect(two.durationMs).toBeGreaterThan(one.durationMs + ECHO_AGAIN.payout);
    const beats = two.beats.filter((b) => b.trigger === 'echoAgain');
    expect(beats).toHaveLength(2);
    expect(beats[1]!.startMs).toBeGreaterThanOrEqual(beats[0]!.completionMs);
    for (const b of beats) {
      const mine = two.consequenceDeliveries.filter((d) => d.beatId === b.id);
      expect(mine.find((d) => d.consequence.kind === 'echoAgain')!.atMs).toBe(b.startMs);
      const rest = mine.filter((d) => d.consequence.kind !== 'echoAgain');
      expect(rest.length).toBeGreaterThan(0);
      for (const d of rest) expect(d.atMs).toBeGreaterThanOrEqual(b.startMs + ECHO_AGAIN.payout);
    }
    const base = two.consequenceDeliveries.filter((d) => d.beatId === beats[0]!.parentBeatId);
    for (const d of base) expect(d.atMs).toBeLessThan(beats[0]!.startMs);
    expect(two.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});

describe('the sound (R-SYLUS-ECHO-AGAIN-01)', () => {
  it('plays the Wraith pair at the level of the game\'s other special effects', async () => {
    const { ECHO_AGAIN_MIX } = await vi.importActual<typeof import('../sfx')>('../sfx');
    expect(ECHO_AGAIN_MIX).toEqual([[0, 'fx/rise-wraith', 0.28, 0.9], [235, 'undeadaurabuff', 0.553, 1.1]]);
  });
});
