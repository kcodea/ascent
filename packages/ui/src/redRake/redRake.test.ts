import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CONFIG, createRun, reduce, type Action, type BoardCard, type RunState } from '@game/sim';
import { bindingFor } from '../choreo/bindings';
import { replayBeats, replayOrder } from '../choreo/replayOrder';
import { isRedRake, rakeCasts, RED_RAKE_CARDS, shopRakeCasts } from './rakeCasts';
import { flinchAt, flushAt, planRake, RAKE, rakeCues, rakeHits, swellAt } from './rakeTiming';

/**
 * RED RAKE (R-FX-RED-RAKE-01, owner 2026-12-22: "Red Rake: Savage"): the one effect for damage dealt to your OWN minions by a source
 * with no effect of its own. Its clock, its one set of sounds per cast, and who plays it, against the REAL fight log and Shop records.
 */

/** A row of minions 170 apart (the game's spacing, in the picture's units), the first at x = 0. */
const row = (n: number, from = 0): { x: number; y: number }[] => Array.from({ length: n }, (_, i) => ({ x: (from + i) * 170, y: 0 }));

describe('Red Rake: its clock', () => {
  it('the streaks are timed to arrive together: nearest first, each cut 18 ms after the one before, the far ones leaving first', () => {
    const p = planRake({ x: -300, y: -40, point: true }, row(7));
    expect(p.cuts.map((c) => c.i)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    for (let k = 1; k < p.cuts.length; k++) {
      expect(p.cuts[k]!.hit - p.cuts[k - 1]!.hit).toBeCloseTo(RAKE.snap, 6);
      expect(p.cuts[k]!.land - p.cuts[k - 1]!.land).toBeCloseTo(RAKE.snap, 6);
    }
    // the farthest streak leaves the moment the source has flared; every nearer one leaves later
    const far = p.cuts[p.cuts.length - 1]!;
    expect(far.t0 - (p.cuts.length - 1) * RAKE.snap).toBeCloseTo(RAKE.go, 6);
    for (const c of p.cuts) expect(c.t0).toBeGreaterThanOrEqual(RAKE.go);
    expect(p.cuts[0]!.t0).toBeGreaterThan(far.t0 - (p.cuts.length - 1) * RAKE.snap);
  });
  it('a streak flies at 4.2 units a ms, and the hit lands as the blade finishes slicing in, 125 ms after it arrives', () => {
    const p = planRake({ x: 0, y: -400, point: true }, [{ x: 0, y: 0 }]);
    const c = p.cuts[0]!;
    expect(c.t0).toBe(RAKE.go);
    expect(c.land - c.t0).toBeCloseTo(400 / 4.2, 6);
    expect(c.hit - c.land).toBe(RAKE.slice);
    expect(rakeHits(p)).toEqual([c.hit]);
  });
  it('the hits are answered in the CALLER\'s order, whatever order the cuts land in', () => {
    const targets = [{ x: 680, y: 0 }, { x: 0, y: 0 }, { x: 340, y: 0 }];
    const p = planRake({ x: -200, y: 0, point: true }, targets), hits = rakeHits(p);
    expect(p.cuts.map((c) => c.i)).toEqual([1, 2, 0]);
    expect(hits[1]!).toBeLessThan(hits[2]!);
    expect(hits[2]!).toBeLessThan(hits[0]!);
  });
  it('a minion source throws from its rim; a source at the end of the row reaches the whole row; one that cuts ITSELF has no streak', () => {
    const p = planRake({ x: 0, y: 0, point: false }, row(7));
    expect(p.cuts[0]!.from).toBeNull(); // itself: the blade starts on it
    expect(p.cuts[0]!.land).toBeCloseTo(RAKE.go + (p.cuts[6]!.land - 6 * RAKE.snap - RAKE.go), 6);
    expect(p.cuts[1]!.from![0]).toBeGreaterThan(80); // its right rim
    expect(p.cuts[6]!.x).toBe(6 * 170);
    // a source in the middle: its cuts lean away from it on both sides
    const mid = planRake({ x: 510, y: 0, point: false }, row(7));
    for (const c of mid.cuts) if (c.x !== 510) expect(Math.cos(c.ang) > 0).toBe(c.x > 510);
  });
  it('one target, a full row and no targets: nothing plays for none, and a full row is gone within about a second', () => {
    const none = planRake({ x: 0, y: 0, point: true }, []);
    expect(none.cuts).toEqual([]);
    expect(none.end).toBe(0);
    const one = planRake({ x: 0, y: -200, point: true }, [{ x: 0, y: 0 }]);
    expect(one.first).toBe(one.last);
    const full = planRake({ x: -110, y: -60, point: true }, row(7));
    expect(full.last - full.first).toBeCloseTo(6 * RAKE.snap, 6);
    expect(full.end).toBe(full.last + RAKE.tail);
    expect(full.end).toBeLessThan(1150);
  });
  it('a struck card is knocked back along its cut and is home again by the end of its flinch; the red fades; the source swells once', () => {
    const ang = -0.82, k = flinchAt(0, ang);
    expect(Math.hypot(k.x, k.y)).toBeCloseTo(RAKE.kick, 6);
    expect(k.x).toBeGreaterThan(0);
    expect(k.y).toBeLessThan(0);
    expect(flinchAt(RAKE.flinch, ang)).toEqual({ x: 0, y: 0, rot: 0 });
    expect(flinchAt(-1, ang)).toEqual({ x: 0, y: 0, rot: 0 });
    expect(Math.hypot(flinchAt(300, ang).x, flinchAt(300, ang).y)).toBeLessThan(0.5);
    expect(flushAt(-1)).toBe(0);
    expect(flushAt(0)).toBeCloseTo(0.55);
    expect(flushAt(300)).toBeLessThan(0.01);
    expect(swellAt(0)).toBe(1);
    expect(swellAt(RAKE.go + 130)).toBe(1);
    expect(Math.max(...Array.from({ length: 300 }, (_, i) => swellAt(i)))).toBeCloseTo(1 + RAKE.swell, 3);
  });
});

describe('Red Rake: one set of sounds for the whole cast', () => {
  it('three clips however many minions are cut: a whoosh as the source flares, one slice, one axe thud on the first hit', () => {
    for (const n of [1, 4, 7]) {
      const p = planRake({ x: -110, y: -60, point: true }, row(n)), cues = rakeCues(p.first);
      expect(cues.map((c) => c[1])).toEqual(['fx/flurry-whoosh', 'fx/execute-slice', 'fx/axe-thud-b']);
    }
  });
  it('each is HEARD where the concept has it: the thud on the first hit, the slice loudest 30 ms before it', () => {
    const first = 420, [whoosh, slice, thud] = rakeCues(first);
    expect(thud![0]).toBe(first); // its first sound is at its very start
    expect(slice![0] + 280).toBe(first - 30); // loudest 280 ms into the clip
    expect(whoosh![0] + 120 / 1.15).toBeCloseTo(RAKE.go, 6);
    // the thud leads, the whoosh is quiet
    expect(thud![2]).toBeGreaterThan(slice![2]);
    expect(whoosh![2]).toBeLessThan(slice![2] / 2);
  });
  it('a slice that would have to start before the cast is entered part way in, so it is still heard on time', () => {
    const [, slice] = rakeCues(270);
    expect(slice![0]).toBe(0);
    expect(slice![4]).toBeCloseTo(0.04, 6); // 40 ms in: its loudest moment is still 30 ms before the hit
  });
});

// ───────────────────────────────────────────── who plays it ─────────────────────────────────────────────
const bm = (cardId: string, attack: number, health: number, keywords: string[] = [], golden = false): BoardMinion =>
  ({ cardId, attack, health, keywords, golden } as unknown as BoardMinion);
/** Eatah with no Rise here, so its Echo goes off once in the fight. */
function eatahFight(golden = false, ward = false) {
  const p = [bm('b4_hawg', 1, 3), bm('b4_eatah', golden ? 8 : 4, 1, ['T'], golden), bm('b4_apua', 0, 3, ward ? ['DS'] : []), bm('b4_alan', 0, 6)];
  const r = simulate(p, [bm('sandbag', 1, 200)], makeRng(5), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
  const events = replayOrder(r.events as CombatEvent[]), moments = replayBeats(r.events as CombatEvent[]);
  const cardIds = new Map([...r.initial.player, ...r.initial.enemy].map((u) => [u.uid, u.cardId]));
  return { r, events, moments, cardIds, eatah: r.initial.player[1]!.uid };
}

describe('Red Rake: who plays it', () => {
  it('only cards whose damage to their own side has no effect of its own: none of them has a bound damage effect, and Spinetail is not one', () => {
    expect([...RED_RAKE_CARDS].sort()).toEqual(['b4_eatah', 'b4_hawg']);
    for (const id of RED_RAKE_CARDS) {
      expect(CARD_INDEX[id], id).toBeDefined();
      expect(bindingFor(id, 'damage'), `${id} would play two hit effects`).toBeNull();
    }
    for (const id of ['s6_b_spinetail', 'dm_felspikes', 'dm_gasket', 'blaster', 'b4_apua', 'b4_alan', null, undefined]) expect(isRedRake(id)).toBe(false);
  });

  it('a fight: Eatah\'s Echo is ONE cast on its own beat, every friendly Beast it hit, and nothing of the enemy\'s', () => {
    const { events, moments, cardIds, eatah, r } = eatahFight();
    const mine = new Set(r.initial.player.map((u) => u.uid));
    const beats = moments.map((m) => rakeCasts(events, m.start, m.end, cardIds)).filter((c) => c.length > 0);
    expect(beats.length).toBe(1);
    expect(beats[0]!.length).toBe(1);
    const cast = beats[0]![0]!;
    expect(cast.source).toBe(eatah);
    expect(cast.targets.length).toBe(3); // Hawg, Apua, Alan (Eatah itself is dead)
    for (const t of cast.targets) { expect(mine.has(t.uid)).toBe(true); expect(t.amount).toBe(1); }
    // the hit beat holds only hits: what answers them (Apua, Alan) and the +Health are later beats, with their own effects
    const beat = moments.find((m) => rakeCasts(events, m.start, m.end, cardIds).length > 0)!;
    expect(events.slice(beat.start, beat.end).every((e) => e.type !== 'buff')).toBe(true);
  });

  it('a source that fires twice is two casts, each on its own beat (a gilded Eatah)', () => {
    const { events, moments, cardIds, eatah } = eatahFight(true);
    const beats = moments.flatMap((m, i) => rakeCasts(events, m.start, m.end, cardIds).map((c) => ({ i, c })));
    expect(beats.length).toBe(2);
    expect(beats[0]!.i).not.toBe(beats[1]!.i);
    expect(beats[0]!.c.wave).not.toBe(beats[1]!.c.wave);
    for (const b of beats) expect(b.c.source).toBe(eatah);
    // the whole log read at once keeps them apart too
    expect(rakeCasts(events, 0, events.length, cardIds).length).toBe(2);
  });

  it('Rune of Aggressive: each of its hits is one cast from its badge, on its own beat, on either side (R-RUNE-RED-RAKE-01)', () => {
    const beast = [bm('b4_alan', 3, 90)], bag = [bm('sandbag', 1, 40)], held = combatSide({ tier: 6, questMods: { runeAggressive: true } } as never), none = combatSide({ tier: 6 });
    for (const side of ['player', 'enemy'] as const) {
      const mine = side === 'player', r = simulate(mine ? beast : bag, mine ? bag : beast, makeRng(5), CARD_INDEX, mine ? held : none, mine ? none : held);
      const raw = r.events as CombatEvent[], events = replayOrder(raw), cardIds = new Map([...r.initial.player, ...r.initial.enemy].map((u) => [u.uid, u.cardId]));
      const uid = r.initial[side][0]!.uid, fires = events.filter((e) => e.type === 'questTrigger' && e.flag === 'runeAggressive').length;
      const beats = replayBeats(raw).map((m) => rakeCasts(events, m.start, m.end, cardIds)).filter((c) => c.length);
      expect(fires).toBeGreaterThan(1);
      expect(beats).toHaveLength(fires);
      for (const casts of beats) expect(casts).toMatchObject([{ rune: { flag: 'runeAggressive', side }, source: uid, targets: [{ uid, amount: 1 }] }]);
    }
  });
  it('a hit a Ward took is not cut (the Ward plays its own break), and an empty stretch has no cast', () => {
    const { events, moments, cardIds, r } = eatahFight(false, true);
    const warded = r.initial.player[2]!.uid; // Apua never swings, so its Ward is still up when the Echo goes off
    const casts = moments.flatMap((m) => rakeCasts(events, m.start, m.end, cardIds));
    expect(casts.length).toBe(1);
    expect(casts[0]!.targets.map((t) => t.uid)).not.toContain(warded);
    expect(casts[0]!.targets.length).toBe(2);
    expect(rakeCasts(events, 0, 0, cardIds)).toEqual([]);
  });

  it('other damage is left alone: an attack, and a card with its own effect (Fel Spikes)', () => {
    const p = [bm('dm_felspikes', 1, 1), bm('b4_apua', 0, 9)];
    const r = simulate(p, [bm('sandbag', 5, 200)], makeRng(3), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
    const events = r.events as CombatEvent[], cardIds = new Map([...r.initial.player, ...r.initial.enemy].map((u) => [u.uid, u.cardId]));
    expect(events.some((e) => e.type === 'dmg')).toBe(true);
    expect(rakeCasts(events, 0, events.length, cardIds)).toEqual([]);
  });
});

// ───────────────────────────────────────────── the Shop ─────────────────────────────────────────────
const bc = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const shop = (over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(7, undefined, 'ascent', CONFIG.defaultLine, 'set4'), phase: 'recruit', embers: 40, tier: 6, hand: [], board: [], recruitBuffFx: [], ...over } as RunState);
const play = (s: RunState, uid: string): RunState => reduce(s, { type: 'play', uid, toIndex: 0 } as Action) as RunState;

describe('Red Rake: the Shop', () => {
  it('Hawg played: one cast, Hawg cutting itself; the +Health it gives is not a hit', () => {
    const s = play(shop({ board: [bc('a', 'b4_apua'), bc('e', 'b4_eatah')], hand: [bc('h', 'b4_hawg')] }), 'h');
    const hits = s.recruitBuffFx.filter((r) => r.damage);
    expect(hits.length).toBe(1);
    const casts = shopRakeCasts(s.recruitBuffFx);
    expect(casts.length).toBe(1);
    expect(casts[0]!.source).toBe('h');
    expect(casts[0]!.hits.map((h) => h.targetUid)).toEqual(['h']);
    expect(shopRakeCasts(s.recruitBuffFx.filter((r) => !r.damage))).toEqual([]);
  });
  it('a gilded Hawg fires twice: two hit records on two waves, so two casts one after the other', () => {
    const s = play(shop({ board: [bc('a', 'b4_apua')], hand: [bc('h', 'b4_hawg', { golden: true, attack: 2, health: 4 })] }), 'h');
    const hits = s.recruitBuffFx.filter((r) => r.damage);
    expect(hits.length).toBe(2);
    expect(hits[0]!.fxWave).not.toBe(hits[1]!.fxWave);
    // the replay lands each wave on its own moment; the records of ONE moment are one cast
    for (const h of hits) expect(shopRakeCasts([h]).length).toBe(1);
  });
  it('a record with no damage, or from a card that is not listed, is never a cast', () => {
    expect(shopRakeCasts([{ sourceUid: 'x', sourceCardId: 'b4_hawg', targetUid: 'y' }])).toEqual([]);
    expect(shopRakeCasts([{ sourceUid: 'x', sourceCardId: 'dm_felspikes', targetUid: 'y', damage: 4 }])).toEqual([]);
    expect(shopRakeCasts([{ sourceUid: 'x', sourceCardId: 'b4_eatah', targetUid: 'y', damage: 1 }, { sourceUid: 'x', sourceCardId: 'b4_eatah', targetUid: 'z', damage: 1 }])[0]!.hits.length).toBe(2);
  });
});
