import { describe, it, expect, vi } from 'vitest';
import { CARD_INDEX, SETS, poolFor } from '@game/content';
import type { ConsequenceEvent } from '@game/core';
import { CONFIG, createRun, reduce, reduceWithPresentation, type Action, type BoardCard, type RunState } from '@game/sim';
import { compileTimeline } from '../choreographer/compileTimeline';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import type { TimelinePlayer } from '../choreographer/livePlayer';
import { BREATH, breathEnd, breathLevel, breathOn, breathScale, lastHit } from './breathTiming';
import { feastEaters, feastMealOf, planFeasts, withDeepBreaths } from './eotFeast';

/**
 * HYDRASKUS, DEEP BREATHS (R-FX-HYDRA-BREATH-01, owner 2026-12-21: "G deep breaths"): his own effect for the whole feast, played
 * against the REAL compiled End of Turn, and his Demons' gains no longer playing the Demon tribe effect as if he had given them.
 */

const faceOmen = { type: 'faceOmen' } as Action;
const body = (uid: string, cardId: string, golden = false): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden };
};
function shop(board: BoardCard[], madness = false): RunState {
  let s = {
    ...createRun(11, 'runesmith', 'ascent', CONFIG.defaultLine, 'set2'),
    tribes: [...SETS.set2.tribes], wave: 7, tier: 3, phase: 'recruit', embers: 60, hand: [], board: [], recruitBuffFx: [],
    pool: Object.fromEntries(poolFor('set2').buyable.map((c) => [c.id, 5])),
  } as RunState;
  if (madness) s = { ...(reduce({ ...s, runeforgeOffer: ['rune_shop_madness'], runeforgeEpic: false }, { type: 'buyRune', index: 0 }) as RunState), embers: 60 };
  s = reduce(s, { type: 'roll' }) as RunState;
  return { ...s, board } as RunState;
}
const demons = (n: number): BoardCard[] => Array.from({ length: n }, (_, i) => body(`d${i}`, 'dm_hank'));
const compile = (s: RunState) => compileTimeline(normalizePresentationBatch(reduceWithPresentation(s, faceOmen, true).batch!));
const meals = (t: ReturnType<typeof compile>) => t.consequenceDeliveries.filter((d) => (d.consequence.payload as ConsequenceEvent).type === 'fodderEaten');

describe('Deep Breaths: its clock', () => {
  const plan = { bites: [0, 1100, 2200] };
  it('opens over 300 ms and lets go within 460 ms of the last number going up', () => {
    expect(breathOn(plan, 0)).toBe(0);
    expect(breathOn(plan, BREATH.open)).toBeCloseTo(1);
    expect(breathOn(plan, 1500)).toBeCloseTo(1);
    expect(lastHit(plan)).toBe(2200 + BREATH.hit);
    expect(breathOn(plan, lastHit(plan) + BREATH.letGoFrom)).toBeCloseTo(1);
    expect(breathOn(plan, breathEnd(plan))).toBe(0);
  });
  it('each bite: drawn in tight as the meal shatters, breathed out 300 ms later, back to breathing by 760', () => {
    for (const b of plan.bites) {
      expect(breathLevel(plan, b + BREATH.burst)).toBeCloseTo(0, 3);
      expect(breathLevel(plan, b + BREATH.out)).toBeCloseTo(1, 3);
      expect(breathLevel(plan, b + BREATH.burst + 100)).toBeGreaterThan(0.4);
    }
  });
  it('his card dips about 2.5% as he draws in and swells about 5% as he breathes out, and is its own size between bites', () => {
    const s = Array.from({ length: 800 }, (_, i) => breathScale({ bites: [0] }, i));
    expect(Math.min(...s)).toBeGreaterThan(0.97);
    expect(Math.min(...s)).toBeLessThan(0.99);
    expect(Math.max(...s)).toBeGreaterThan(1.04);
    expect(Math.max(...s)).toBeLessThanOrEqual(1.05);
    expect(breathScale({ bites: [0] }, 0)).toBe(1);
    expect(breathScale({ bites: [0] }, 700)).toBeCloseTo(1, 6);
  });
});

describe('Deep Breaths: the feasts in a real End of Turn', () => {
  it('a full row of 7 Demons is ONE feast, a bite per meal, the aura up from the first to the last', () => {
    const t = compile(shop([body('hy', 'dm_hydraskus'), ...demons(6)], true));
    const feasts = planFeasts(t);
    expect(feasts).toHaveLength(1);
    const [f] = feasts;
    expect(f!.uid).toBe('hy');
    expect(f!.bites).toHaveLength(7);
    expect(f!.bites[0]).toBe(0);
    expect(f!.startMs).toBe(Math.min(...meals(t).map((d) => d.atMs)));
    for (let k = 1; k < f!.bites.length; k++) expect(f!.bites[k]!).toBeGreaterThan(f!.bites[k - 1]!);
    // The aura never lets go between two bites.
    for (let k = 1; k < f!.bites.length; k++) expect(breathOn(f!, (f!.bites[k - 1]! + f!.bites[k]!) / 2)).toBeCloseTo(1);
  });

  it('Hydraskus alone eats once: one bite', () => {
    const f = planFeasts(compile(shop([body('hy', 'dm_hydraskus')])));
    expect(f).toHaveLength(1);
    expect(f[0]!.bites).toEqual([0]);
  });

  it('a Shop that runs dry ends the feast: one bite per meal actually eaten, and the aura lets go after the last of them', () => {
    const s = shop([body('hy', 'dm_hydraskus'), ...demons(6)]);
    const edible = s.shop.filter((o) => { const d = CARD_INDEX[o.cardId]; return !!d && !d.spell && !d.ruby; }).length;
    expect(edible, 'this Shop runs out before every Demon has eaten').toBeLessThan(7);
    const t = compile(s), f = planFeasts(t);
    expect(f).toHaveLength(1);
    expect(f[0]!.bites).toHaveLength(edible);
    expect(f[0]!.bites).toHaveLength(meals(t).length);
  });

  it('a Gilded Hydraskus plays the same', () => {
    const f = planFeasts(compile(shop([body('hy', 'dm_hydraskus', true), ...demons(2)])));
    expect(f).toHaveLength(1);
    expect(f[0]!.bites).toHaveLength(3);
  });

  it('two of him are two feasts, one after the other', () => {
    const f = planFeasts(compile(shop([body('hy', 'dm_hydraskus'), body('hz', 'dm_hydraskus')], true)));
    expect(f.map((x) => x.uid)).toEqual(['hy', 'hz']);
    expect(f[1]!.startMs).toBeGreaterThan(f[0]!.startMs + f[0]!.bites[f[0]!.bites.length - 1]!);
  });

  it('no Hydraskus, no feast (another End of Turn Consume keeps its own look)', () => {
    expect(planFeasts(compile(shop([body('b', 'dm_gourmand'), ...demons(2)])))).toEqual([]);
  });

  it('every Demon that eats on his beat is named, so its gain plays no buff effect of his', () => {
    const t = compile(shop([body('hy', 'dm_hydraskus'), ...demons(3)], true)), eaters = feastEaters(t);
    const gains = t.consequenceDeliveries.filter((d) => { const p = d.consequence.payload as ConsequenceEvent; return p.type === 'statsChanged' && p.target.uid !== 'hy'; });
    const fed = gains.filter((d) => t.beats.find((b) => b.id === d.beatId)?.source.id === 'dm_hydraskus');
    expect(fed.length).toBe(3);
    for (const d of fed) expect(eaters.get(d.beatId)?.has((d.consequence.payload as { target: { uid: string } }).target.uid)).toBe(true);
  });
});

describe('Deep Breaths: started on the End of Turn clock', () => {
  const fake = (): TimelinePlayer & { at: number[] } => {
    const at: number[] = [];
    return { at, advanceTo: (ms: number) => { at.push(ms); }, seek: vi.fn(), finish: vi.fn() } as unknown as TimelinePlayer & { at: number[] };
  };
  it('each feast starts once, when the clock reaches its first bite, told how late it is', () => {
    const p = fake(), play = vi.fn();
    const w = withDeepBreaths(p, [{ uid: 'a', startMs: 100, bites: [0] }, { uid: 'b', startMs: 900, bites: [0, 1000] }], play);
    w.advanceTo(50); w.advanceTo(116); w.advanceTo(400); w.advanceTo(920);
    expect(play.mock.calls.map((c) => [c[0].uid, c[1]])).toEqual([['a', 16], ['b', 20]]);
    expect(p.at).toEqual([50, 116, 400, 920]);
  });
  it('no feast: the player is untouched', () => {
    const p = fake();
    expect(withDeepBreaths(p, [], vi.fn())).toBe(p);
  });
});


describe('Deep Breaths: a feast played mid-Shop', () => {
  it("leaves each meal out of the Shop's buff wave, whoever the capture names as its giver", () => {
    const eaten = [
      { eaterUid: 'a', gainA: 2, gainH: 2, feast: 'hy' },
      { eaterUid: 'hy', gainA: 3, gainH: 3, feast: 'hy' },
      { eaterUid: 'b', gainA: 1, gainH: 1 }, // another consume card's meal (Bob Blart): not his
    ];
    const meal = feastMealOf(eaten);
    const fx = [
      { targetUid: 'a', attack: 2, health: 2 },
      { targetUid: 'hy', attack: 3, health: 3 }, // Roomworks named as the giver of his own meal
      { targetUid: 'a', attack: 2, health: 2 }, // a second, separate +2/+2 on the same eater: plays
      { targetUid: 'b', attack: 1, health: 1 },
      { targetUid: 'c', attack: 2, health: 2 },
    ];
    expect(fx.map(meal)).toEqual([true, true, false, false, false]);
    expect(feastMealOf(undefined)({ targetUid: 'a', attack: 2, health: 2 })).toBe(false);
  });
});
