import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { createRun, reduceWithPresentation, type BoardCard, type RunState } from '@game/sim';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { compileTimeline } from '../choreographer/compileTimeline';
import skewer from '../fx/defs/fel-skewer.json';
import { planShopStrikes, STRIKE, type StrikeHit } from './strikePlan';
import { strikeTravelMs } from './strikeTravel';

/** SHOP HITS, when each part shows (R-FX-SHOP-STRIKE-01, owner 2026-12-26). */
const hit = (volley: number, sourceUid: string, uid: string): StrikeHit => ({ volley, sourceUid, cardId: 'dm_felspikes', uid, damage: 4 });
const plan = (hits: StrikeHit[], deaths: string[], echoed: string[] = [], over = {}) => planShopStrikes({ hits, deaths, echoed: new Set(echoed), travelOf: () => 230, ...over })!;

describe('the plan of a Shop action', () => {
  it('nothing was hit: nothing to play', () => { expect(planShopStrikes({ hits: [], deaths: ['x'], echoed: new Set(), travelOf: () => 230 })).toBeNull(); });
  it('the source dies, its skull reads, the volley leaves, and every hit lands together', () => {
    const p = plan([hit(1, 'f', 'a'), hit(1, 'f', 'b')], ['f'], ['f']);
    expect(p.volleys.map((v) => [v.launchAt, v.contactAt, v.hits.length])).toEqual([[STRIKE.skull, STRIKE.skull + 230, 2]]);
    expect(p.struckAt.size).toBe(0);
  });
  it('a minion the volley kills stands until it is hit, and its own spray waits for that', () => {
    const p = plan([hit(1, 'f', 'g'), hit(1, 'f', 'a'), hit(2, 'g', 'a')], ['f', 'g'], ['f', 'g']);
    const [one, two] = p.volleys;
    expect(p.deathAt.get('g')).toBe(one!.contactAt);
    expect(two!.launchAt).toBe(one!.contactAt + STRIKE.skull);
    expect(p.landedAt).toBe(two!.contactAt);
  });
  it('a living source has no death to wait for, and two volleys are a pass apart', () => {
    const p = plan([hit(1, 'g', 'a'), hit(2, 'g', 'a')], []);
    expect(p.volleys.map((v) => v.launchAt)).toEqual([STRIKE.forced, STRIKE.forced + STRIKE.passGap]);
  });
  it('a hit that belongs to a repeat lands with it, never before', () => {
    expect(plan([{ ...hit(1, 'g', 'a'), notBefore: 2000 }], []).volleys[0]!.contactAt).toBe(2000);
  });
  it('rapid input keeps only the flight', () => {
    expect(plan([hit(1, 'f', 'a'), hit(2, 'f', 'a')], ['f'], ['f'], { rapid: true }).volleys.map((v) => v.contactAt)).toEqual([230, 230]);
  });
  it('the flight is the length of the source\'s own effect', () => {
    expect(strikeTravelMs('dm_felspikes')).toBe(Math.max(...skewer.layers.filter((l) => l.anchor === 'target').map((l) => l.at)));
    for (const id of ['dm_gasket', 'trainingdummy']) expect(strikeTravelMs(id)).toBeGreaterThan(200);
  });
});

describe('an End of Turn beat', () => {
  const card = (uid: string, cardId: string, health: number): BoardCard => ({ uid, cardId, tribe: CARD_INDEX[cardId]!.tribe, attack: 1, health, keywords: [], golden: false } as BoardCard);
  const s = { ...createRun(5, 'warden', 'ascent', undefined, 'set8'), phase: 'recruit', hand: [], questRecurringEndOfTurn: ['triggerLeftmostEcho'],
    board: [card('f', 'dm_felspikes', 4), card('a', 'trainingdummy', 20), card('x', 'trainingdummy', 1), card('r', 'dm_radrachel', 20)] } as unknown as RunState;
  const timeline = compileTimeline(normalizePresentationBatch(reduceWithPresentation(s, { type: 'faceOmen' } as never, true).batch!));
  const at = (kind: string, uid?: string): number[] => timeline.consequenceDeliveries.filter((d) => d.consequence.kind === kind && (!uid || d.consequence.targetRefs[0]?.uid === uid)).map((d) => d.atMs);
  it('the hits land one flight after the volley leaves, the killed minion dies on it, and Rad Rachel answers after', () => {
    const [left] = at('shopStrike'), landed = left! + strikeTravelMs('dm_felspikes');
    expect(left).toBeGreaterThanOrEqual(at('echoFired')[0]! + STRIKE.skull);
    expect(at('statsChanged', 'a')[0]).toBe(landed);
    expect(at('cardDestroyed', 'x')).toEqual([landed]);
    expect(Math.min(...at('statsChanged', 'r'))).toBeGreaterThan(landed);
    expect(timeline.durationMs).toBeGreaterThan(landed);
  });
});
