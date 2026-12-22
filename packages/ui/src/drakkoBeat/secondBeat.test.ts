// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: 0, aura: [] as number[][] }));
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
vi.mock('./auraMesh', () => ({ AuraMesh: class { mesh = { rotation: 0 }; setCard(): void {} draw(x: number, y: number, k: number): void { fx.aura.push([x, y, k]); } clear(): void {} link(): void {} destroy(): void {} } }));
vi.mock('../shardStream/cardCut', async (real) => ({
  ...(await real<typeof import('../shardStream/cardCut')>()), cardReady: () => false, levelBox: () => null, frameBox: () => ({ w: 190 }), cardCentre: () => ({ x: 300, y: 800 }),
}));
vi.mock('../sfx', () => ({ sfx: { drakkoBeat: () => { fx.sounds++; return { stop(): void {} }; }, warmDrakkoBeat: () => {} } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import gsap from 'gsap';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion } from '@game/core';
import { createRun, reduceWithPresentation, type BoardCard, type RunState } from '@game/sim';
import { drakkoBeatLead, drakkoRepeatOf } from '../choreo/channels/drakkoRepeat';
import { holdMs } from '../choreo/clock';
import { compileMoments } from '../choreo/compile';
import { holdShopBeats, offerBeat, ownedByBeats, planShopBeats, releaseShopBeat, type ShoutRepeat } from '../choreo/drakkoBeatShop';
import { holdShopEchoes, planShopEchoes, releaseShopEcho } from '../choreo/echoAgainShop';
import { SHOP_CHAIN_SLOT_MS } from '../choreo/shoutChain';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { compileTimeline } from '../choreographer/compileTimeline';
import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { NO_SOT_HOLDS, planSotBeats, sotHolding, type SotCue } from '../sotBeats';
import { ECHO_AGAIN } from '../sylusEcho/echoTiming';
import { auraAt, drakkoScale, drawBeat, newAura } from './beatDraw';
import { beatsLive, clearSecondBeats, playSecondBeat } from './beatFx';
import { BEAT, BEAT_AFTER_MS, BEATS_MAX_MS } from './beatTiming';

const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) for (const fn of [...fx.ticks]) fn(16); };
beforeEach(() => { vi.useFakeTimers(); fx.sounds = 0; fx.aura = []; });
afterEach(() => { clearSecondBeats(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('the picture (R-DRAKKO-BEAT-01)', () => {
  const S = { x: 300, y: 800, k: 1 };
  const draw = (b: number, cx = 900, moving = false): FireBuf => {
    const e = new FireBuf();
    drawBeat(e, b, S, auraAt(b, newAura()), { x: cx, y: 800, k: 1 }, moving);
    return e;
  };
  it('two thumps, the second bigger, and he is back to his own size before the next', () => {
    const peak = (from: number, to: number): number => Math.max(...Array.from({ length: to - from }, (_, i) => drakkoScale(from + i)));
    expect(peak(0, 100)).toBeGreaterThan(1.02);
    expect(peak(BEAT.second, 300)).toBeGreaterThan(peak(0, 100));
    expect(drakkoScale(560)).toBeCloseTo(1, 2);
  });
  it('each thump sends its own ring out, and both are gone within half a second', () => {
    const at = (b: number): number[] => { const a = auraAt(b, newAura()); return [a.a.alpha, a.b.alpha]; };
    expect(at(60)[0]).toBeGreaterThan(0.3);
    expect(at(60)[1]).toBe(0);
    expect(at(BEAT.second + 60)[1]).toBeGreaterThan(0.3);
    expect(at(480)).toEqual([0, 0]);
    expect(auraAt(200, newAura()).b.r).toBeGreaterThan(auraAt(140, newAura()).b.r);
  });
  it('fits the picture budget and never reaches across the table to the other minion', () => {
    for (let b = 0; b < BEAT.end; b += 10) {
      const e = draw(b, 1500), stride = e.v.length / MAX_PICTURES;
      expect(e.n).toBeLessThan(MAX_PICTURES);
      for (let i = 0; i < e.n; i++) { const x = e.v[i * stride]!; expect(x < 650 || x > 1150, `a piece at ${x}, ${b} ms`).toBe(true); }
    }
  });
  it('the ring goes wherever the minion is, and stays a little longer on one that is moving', () => {
    expect(draw(300, 900).v.slice(0, 2000)).not.toEqual(draw(300, 1000).v.slice(0, 2000));
    const later = BEAT.payout + 170;
    expect(draw(later, 900, true).n).toBeGreaterThan(draw(later, 900, false).n);
    expect(draw(BEAT.payout + 331, 900, true).n).toBe(draw(BEAT.payout + 331, 900, false).n);
  });
});

describe('playing it', () => {
  const card = (): HTMLElement => { const el = document.createElement('div'); el.className = 'card'; el.getBoundingClientRect = () => ({ left: 205, top: 685, width: 190, height: 230 }) as DOMRect; document.body.append(el); return el; };
  const slot = { cx: 300, cy: 800, w: 190 };
  it('one repeat: one sound, his card and the minion\'s, and nothing left behind', () => {
    expect(playSecondBeat({ drakko: { unit: card(), slot }, minion: { unit: null, slot } })).toBe(true);
    expect([fx.sounds, beatsLive()]).toEqual([1, 1]);
    run(BEAT.end + 40);
    expect([beatsLive(), fx.layers]).toEqual([0, 0]);
  });
  it('it travels with a card that moves, without measuring it again', () => {
    const el = card();
    playSecondBeat({ drakko: { unit: el, slot }, minion: { unit: null, slot } });
    run(16);
    gsap.set(el, { x: 200, y: -50, scale: 1.1 });
    const read = vi.spyOn(el, 'getBoundingClientRect');
    run(16);
    const [from, to] = [fx.aura[0]!, fx.aura.at(-1)!];
    expect(to[0]! - from[0]!).toBeCloseTo(200, 0);
    expect(to[1]! - from[1]!).toBeCloseTo(-50, 0);
    expect(to[2]).toBeGreaterThan(from[2]!);
    expect(read).not.toHaveBeenCalled();
  });
  it('a Skip, or no Drakko on screen, draws nothing; a reset ends it', () => {
    expect(playSecondBeat({ drakko: { unit: card(), slot }, minion: { unit: null, slot }, speed: 16 })).toBe(false);
    expect(playSecondBeat({ drakko: { unit: null, slot }, minion: { unit: null, slot } })).toBe(false);
    expect(fx.sounds).toBe(0);
    playSecondBeat({ drakko: { unit: card(), slot }, minion: { unit: null, slot } });
    clearSecondBeats();
    expect([beatsLive(), fx.layers]).toEqual([0, 0]);
  });
});

describe('in a fight', () => {
  const bm = (cardId: string, attack: number, health: number, golden = false): BoardMinion => ({ cardId, attack, health, golden, keywords: [...CARD_INDEX[cardId]!.keywords] }) as BoardMinion;
  const fight = (golden: boolean): ReturnType<typeof simulate> => simulate(
    [bm('d2_cinderchef', 1, 3), bm('b2_dawnclaw', 5, 3), bm('dw_wardkeeper', 12, 8), bm('drummer', 4, 8, golden), bm('b2_hawkus', 6, 9)],
    [bm('k_candleback', 1, 30), bm('k_candleback', 1, 30)], makeRng(1), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
  it('each repeat is its own moment, and his beat fits inside the wait it already had, at every speed', () => {
    for (const golden of [false, true]) {
      const r = fight(golden), moments = compileMoments(r.events), drakko = r.initial.player[3]!.uid, ward = r.initial.player[2]!.uid;
      const at = moments.flatMap((x, i) => (drakkoRepeatOf(x) ? [i] : []));
      expect(at.length).toBe(moments.filter((x) => x.kind === 'shout').length * (golden ? 2 / 3 : 1 / 2));
      for (const i of at) {
        expect(drakkoRepeatOf(moments[i])).toEqual({ drakko, target: ward });
        for (const speed of [1, 2, 4]) {
          const hold = holdMs(moments[i]!, moments[i - 1], speed), lead = drakkoBeatLead(hold, speed);
          expect(lead.hold).toBe(hold); // no time added
          expect(lead.at + BEAT.payout / speed).toBeCloseTo(hold, 6); // the Shout goes off as the ring closes
        }
      }
    }
  });
  it('a wait too short for the beat is made just long enough', () => {
    expect(drakkoBeatLead(100, 1)).toEqual({ at: 0, hold: BEAT.payout });
    expect(drakkoBeatLead(100, 4)).toEqual({ at: 100 - BEAT.payout / 4, hold: 100 });
  });
  it('a Parting Cry he repeats is one too; a Shout from anything else is not', () => {
    const of = (e: unknown): ReturnType<typeof drakkoRepeatOf> => drakkoRepeatOf({ primary: e } as Parameters<typeof drakkoRepeatOf>[0]);
    expect(of({ type: 'sc', source: 'a', text: '', cast: true, drakko: 'd' })).toEqual({ drakko: 'd', target: 'a' });
    expect(of({ type: 'shout', source: 'a', target: 'b' })).toBeNull();
    expect(drakkoRepeatOf(undefined)).toBeNull();
  });
});

type Buff = RunState['recruitBuffFx'][number];
type Link = NonNullable<RunState['shoutLinkFx']>[number];
const buff = (targetUid: string, attack = 1, health = 0): Buff => ({ targetUid, attack, health, sourceCardId: 'd2_broodfire', sourceTribe: 'dragon', kind: 'minion' }) as Buff;
const repeat = (o: Partial<ShoutRepeat>): ShoutRepeat => ({ sourceUid: 'd', targetUid: 's', cardId: 'd2_broodfire', fx: [], gains: [], arrivals: [], link: 0, discovers: 0, ...o });

describe('his drum', () => {
  it('is no louder than the game\'s other special effects: the two hits stay at the measured gains (owner 2026-12-19)', () => {
    const src = readFileSync(join(__dirname, '../sfx.ts'), 'utf8');
    expect(src).toContain("const DRAKKO_BEAT = { clip: 'fx/warhost-drum', hits: [[0, 0.134, 1.1], [115, 0.223, 0.9]] as const } as const;");
  });
});

describe('in the Shop', () => {
  const buffs = [buff('a'), buff('a'), buff('a')];
  const repeats = [repeat({ fx: [[1, 2]], gains: [{ uid: 'a', attack: 1, health: 2 }], arrivals: ['n1'] }), repeat({ fx: [[2, 3]], gains: [{ uid: 'a', attack: 1, health: 0 }], arrivals: ['n2', 'gone'] })];
  const plan = planShopBeats({ repeats, buffs, links: [], zoneOf: (u) => (u === 'n1' ? 'board' : u === 'n2' ? 'hand' : null) });
  const stirs = plan.cues.filter((c) => c.kind === 'stir').map((c) => c.at);
  it('the Shout itself plays at once, then each repeat after its own beat', () => {
    expect([...plan.owned]).toEqual([buffs[1], buffs[2]]);
    expect(stirs).toEqual([BEAT_AFTER_MS, 2 * BEAT_AFTER_MS + BEAT.payout]);
    expect(plan.arriveAt).toEqual(new Map([['n1', stirs[0]! + BEAT.payout], ['n2', stirs[1]! + BEAT.payout]]));
    expect(plan.cues.flatMap((c) => (c.kind === 'buffs' ? [c.at] : []))).toEqual(stirs.map((t) => t + BEAT.payout));
  });
  it('holds exactly what the repeats gave, and lands all of it', () => {
    const held = holdShopBeats(NO_SOT_HOLDS, plan.cues);
    expect(held.stats).toEqual({ a: { attack: 2, health: 2 } });
    expect([[...held.board!], [...held.hand!]]).toEqual([['n1'], ['n2']]);
    const half = plan.cues.filter((c) => c.at <= stirs[1]!).reduce(releaseShopBeat, held);
    expect(half.stats).toEqual({ a: { attack: 1, health: 0 } });
    expect(sotHolding(plan.cues.reduce(releaseShopBeat, held))).toBe(false);
  });
  it('never holds a number another effect already holds', () => {
    const p = planShopBeats({ repeats, buffs, links: [], zoneOf: () => null, ownedElsewhere: () => true });
    expect(holdShopBeats(NO_SOT_HOLDS, p.cues).stats).toBeNull();
  });
  it('a chain of Shouts: each repeat follows the Shout it repeats, and the next Shout waits for it', () => {
    const links = ['x', 'y'].map((toUid, i) => ({ fromUid: 'dc', fromCardId: 'b2_dawnclaw', toUid, fxStart: i, fxEnd: i + 1 }) as Link);
    const p = planShopBeats({ repeats: [repeat({ targetUid: 'x', link: 0 }), repeat({ targetUid: 'y', link: 1 })], buffs: [], links, zoneOf: () => null });
    const [x, y] = links.map((l) => p.linkAt.get(l)!), [first, second] = p.cues.filter((c) => c.kind === 'stir').map((c) => c.at);
    expect(x).toBe(0);
    expect(first).toBeGreaterThan(x!);
    expect(y).toBeGreaterThanOrEqual(Math.max(SHOP_CHAIN_SLOT_MS, first! + BEAT.payout));
    expect(second).toBeGreaterThan(y!);
  });
  it('his heart beats while the fire before still plays, so a repeat goes off no later than a fight always left for it; a great many stay within the limit', () => {
    const p = planShopBeats({ repeats: ['x', 'y'].map((targetUid) => repeat({ targetUid })), buffs: [], links: [], zoneOf: () => null });
    const [a, b] = p.cues.filter((c) => c.kind === 'stir').map((c) => c.at);
    expect(a).toBe(BEAT_AFTER_MS);
    expect(b! - a!).toBe(BEAT_AFTER_MS + BEAT.payout);
    expect(BEAT_AFTER_MS + BEAT.payout).toBeLessThanOrEqual(450); // what two fires in a fight were apart before he had an effect (owner 2026-12-19)
    // A Shout whose numbers land late (Warhorn Captain's horn): his heart beats under it, and the repeat goes off as they land.
    const late = [buff('a'), buff('a')], q = planShopBeats({ repeats: [repeat({ fx: [[1, 2]], gains: [{ uid: 'a', attack: 1, health: 0 }] })], buffs: late, links: [], zoneOf: () => null, landsAfter: () => 350 });
    expect(q.cues.map((c) => [c.kind, c.at])).toEqual([['stir', BEAT_AFTER_MS], ['pay', 400], ['buffs', 400], ['gain', 750]]);
    const many = planShopBeats({ repeats: Array.from({ length: 14 }, () => repeat({})), buffs: [], links: [], zoneOf: () => null });
    expect(many.speed).toBeGreaterThan(1);
    expect(many.cues.at(-1)!.at).toBeLessThanOrEqual(BEATS_MAX_MS + 1);
  });
  it('a Discover Shout: his beat comes as the offer he added comes up', () => {
    const [a, b] = [repeat({ sourceUid: 'd1' }), repeat({ sourceUid: 'd2' })];
    expect(offerBeat([a, b], 2, 1)).toBe(a);
    expect(offerBeat([a, b], 1, 0)).toBe(b);
    expect(offerBeat([a, b], 3, 2)).toBeNull(); // another source's offer
    expect(offerBeat([a, b], 1, 1)).toBeNull(); // not picked yet
  });
});

describe('at Start of Turn', () => {
  it('a repeat lands what it gave after its own beat', () => {
    const beat = { source: { kind: 'rune' as const, id: 'r' }, gains: [{ uid: 'a', attack: 2, health: 2 }], summons: ['n1', 'n2'] } as unknown as Parameters<typeof planSotBeats>[0][number];
    const { cues } = planSotBeats([{ ...beat, shoutAgain: [repeat({ gains: [{ uid: 'a', attack: 1, health: 1 }], arrivals: ['n2'] })] }]);
    const stir = cues.find((c) => c.kind === 'shoutAgain')!, late = (c: SotCue): boolean => c.at >= stir.at + BEAT.payout;
    expect(cues.flatMap((c) => (c.kind === 'gain' ? [[c.attack, late(c)]] : []))).toEqual([[1, false], [1, true]]);
    expect(cues.flatMap((c) => (c.kind === 'arrive' ? [[c.uid, late(c)]] : []))).toEqual([['n1', false], ['n2', true]]);
  });
});

describe('at End of Turn', () => {
  const mk = (id: string, uid: string, golden = false): BoardCard => { const d = CARD_INDEX[id]!; return { uid, cardId: id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden } as BoardCard; };
  const timelineOf = (...drakko: BoardCard[]): ReturnType<typeof compileTimeline> => {
    const s = { ...createRun(1, 'warden'), wave: 6, phase: 'recruit', questRecurringEndOfTurn: ['triggerLeftmostShout'], board: [mk('d2_broodfire', 'e1'), mk('d2_broodfire', 'e2'), ...drakko] } as unknown as RunState;
    return compileTimeline(normalizePresentationBatch(reduceWithPresentation(s, { type: 'faceOmen' }, true).batch!));
  };
  it('each repeat pays as its ring closes, one after another, and the turn grows with every one', () => {
    const none = timelineOf(), one = timelineOf(mk('drummer', 'd')), two = timelineOf(mk('drummer', 'd', true));
    expect(one.durationMs).toBeGreaterThan(none.durationMs);
    expect(two.durationMs).toBeGreaterThan(one.durationMs);
    const beats = two.beats.filter((b) => b.trigger === 'shoutAgain').sort((a, b) => a.startMs - b.startMs);
    expect(beats.length).toBeGreaterThanOrEqual(2);
    const opens = beats.filter((b) => two.consequenceDeliveries.some((d) => d.beatId === b.id && d.consequence.kind === 'shoutAgain'));
    expect(opens).toHaveLength(2);
    expect(opens[1]!.startMs).toBeGreaterThanOrEqual(opens[0]!.startMs + BEAT.payout);
    for (const b of opens) {
      const mine = two.consequenceDeliveries.filter((d) => d.beatId === b.id);
      expect(mine.find((d) => d.consequence.kind === 'shoutAgain')!.atMs).toBe(b.startMs);
      expect(b.source.uid).toBe('e1'); // what the repeat gives comes from the minion whose Shout it is, never from Drakko
      expect(mine.find((d) => d.consequence.kind === 'shoutAgain')!.consequence.payload).toMatchObject({ drakkoUid: 'd', target: { uid: 'e1' } });
      for (const d of mine.filter((x) => x.consequence.kind !== 'shoutAgain')) expect(d.atMs).toBeGreaterThanOrEqual(b.startMs + BEAT.payout);
    }
    expect(two.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});

describe('with Sylus on the board too (R-SYLUS-ECHO-AGAIN-01): an Echo that sets off Shouts holds both kinds of repeat', () => {
  const mk = (id: string, uid: string): BoardCard => { const d = CARD_INDEX[id]!; return { uid, cardId: id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false } as BoardCard; };
  const board = (): BoardCard[] => [mk('d2_broodfire', 'e1'), mk('b2_dawnclaw', 'dawn'), mk('d2_broodfire', 'e2'), mk('drummer', 'd'), mk('sylus', 's')];
  it('in the Shop, every number is held once, and no Shout goes off again before it went off', () => {
    let run = { ...createRun(1, 'warden'), wave: 6, phase: 'recruit', tier: 6, embers: 40, board: board(), hand: [mk('graverobber', 'gr')] } as unknown as RunState;
    for (const a of [{ type: 'play', uid: 'gr' }, { type: 'battlecryTarget', targetUid: 'dawn' }, { type: 'resolveShopDeath' }]) run = reduceWithPresentation(run, a as never, false).state;
    const shouts = run.shoutAgainFx!, buffs = run.recruitBuffFx, links = run.shoutLinkFx!, zoneOf = (): null => null;
    expect([shouts.length, run.echoAgainFx!.length]).toEqual([4, 1]);
    const echo = planShopEchoes({ repeats: run.echoAgainFx!, buffs, links, zoneOf, taken: ownedByBeats(shouts, buffs) });
    const beats = planShopBeats({ repeats: shouts, buffs, links, zoneOf, linkFrom: (l) => echo.linkAt.get(l) ?? 0 });
    expect(buffs.filter((b) => echo.buffAt.has(b) && beats.owned.has(b))).toEqual([]);
    const held = holdShopBeats(holdShopEchoes(NO_SOT_HOLDS, echo), beats.cues), given = [...shouts, ...run.echoAgainFx!].flatMap((r) => r.gains);
    for (const uid of ['e1', 'e2']) {
      const was = CARD_INDEX['d2_broodfire']!, now = run.board.find((c) => c.uid === uid)!, sum = given.filter((g) => g.uid === uid).reduce((n, g) => n + g.attack, 0);
      expect(held.stats![uid]!.attack).toBe(sum);
      expect(sum).toBeLessThanOrEqual(now.attack - was.attack); // never shown below what it was
    }
    for (const r of shouts) {
      const link = links.find((l) => r.fx.some(([a, b]) => l.fxStart <= a && b <= l.fxEnd))!, stir = beats.cues.find((c) => c.kind === 'stir' && c.repeat === r)!;
      expect(stir.at).toBeGreaterThan(echo.linkAt.get(link) ?? 0);
    }
    expect(echo.cues.reduce(releaseShopEcho, beats.cues.reduce(releaseShopBeat, held)).stats ?? null).toBeNull(); // and all of it lands
  });
  it('at End of Turn, each repeat opens inside its own Echo and every consequence is delivered', () => {
    const s = { ...createRun(1, 'warden'), wave: 6, phase: 'recruit', questRecurringEndOfTurn: ['triggerLeftmostEcho'], board: board() } as unknown as RunState;
    const t = compileTimeline(normalizePresentationBatch(reduceWithPresentation(s, { type: 'faceOmen' }, true).batch!));
    const of = (trigger: string): typeof t.beats => t.beats.filter((b) => b.trigger === trigger).sort((a, b) => a.startMs - b.startMs);
    const opens = t.consequenceDeliveries.filter((d) => d.consequence.kind === 'shoutAgain'), smoke = of('echoAgain');
    expect([opens.length, smoke.length]).toEqual([4, 1]);
    expect(opens.filter((d) => d.atMs < smoke[0]!.startMs)).toHaveLength(2); // the Echo's own two first, then his repeat's
    expect(opens.filter((d) => d.atMs >= smoke[0]!.startMs + ECHO_AGAIN.payout)).toHaveLength(2);
    expect(t.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});
