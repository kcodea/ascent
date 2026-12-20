import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CONFIG, createRun, reduceWithPresentation, type Action, type BoardCard, type RunState } from '@game/sim';
import { describe, expect, it } from 'vitest';
import { groupBuffCasts } from '../choreo/channels/buffCast';
import { hornFires, hornsBySource } from '../choreo/captainHorn';
import { compileMoments } from '../choreo/compile';
import { compileTimeline } from '../choreographer/compileTimeline';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { BEAT, BEAT_AFTER_MS } from '../drakkoBeat/beatTiming';
import { planShopBeats } from '../choreo/drakkoBeatShop';
import { isHornFx } from '../choreo/captainHorn';
import { planSotBeats, sotHornsOn } from '../sotBeats';
import { CAPTAIN_ID, HORN, hornHitAt, hornReadMs } from './hornTiming';

/** The real engine's output, through the real timeline: every Shout of Warhorn Captain gets a beat long enough to be seen. */
const bc = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const run = (board: BoardCard[], hand: BoardCard[]): RunState => ({
  ...createRun(3, 'runesmith', 'ascent', CONFIG.defaultLine, 'set2'),
  tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], wave: 7, tier: 6, phase: 'recruit', embers: 40, hand, board,
} as RunState);

describe('Warhorn Captain set off by another minion (R-CAPTAIN-HORN-01)', () => {
  const beats = (...extra: BoardCard[]) => {
    const s = run([bc('c', CAPTAIN_ID), bc('dc', 'b2_dawnclaw'), bc('d', 'dw_brunni'), ...extra], [bc('o', 'ossuaryrite')]);
    const t = compileTimeline(normalizePresentationBatch(reduceWithPresentation(s, { type: 'play', uid: 'o', targetUid: 'dc' } as Action, true).batch!));
    return { t, horns: t.consequenceDeliveries.filter((d) => (d.consequence.runtimeRef as { shouts?: { cardId: string }[] }).shouts?.some((x) => x.cardId === CAPTAIN_ID)) };
  };
  it('the gain names the Captain and how often he fired, and the beat waits for every horn', () => {
    const { t, horns } = beats();
    expect(horns.length).toBeGreaterThan(0);
    for (const h of horns) {
      expect((h.consequence.runtimeRef as { shouts: object[] }).shouts).toContainEqual({ uid: 'c', cardId: CAPTAIN_ID, fires: 1 });
      const b = t.beats.find((x) => x.id === h.beatId)!;
      expect(b.completionMs - h.atMs).toBeGreaterThanOrEqual(hornReadMs(1) - 1);
    }
  });
  it('beside Drakko each Shout sounds its own horn, as his ring closes, and neither waits for the other', () => {
    const { t, horns } = beats(bc('k', 'drummer')), stirs = t.consequenceDeliveries.filter((d) => d.consequence.kind === 'shoutAgain');
    const at = [...new Set(horns.map((h) => h.atMs))].sort((a, b) => a - b);
    for (const h of horns) expect((h.consequence.runtimeRef as { shouts: object[] }).shouts).toEqual([{ uid: 'c', cardId: CAPTAIN_ID, fires: 1 }]);
    expect(stirs.length).toBeGreaterThan(0);
    for (const s of stirs) {
      const before = at.filter((x) => x <= s.atMs).pop()!, after = at.find((x) => x > s.atMs)!;
      expect(s.atMs - before).toBe(BEAT_AFTER_MS); // his heart starts while the light of the horn before is still on its way
      expect(s.atMs).toBeLessThan(before + HORN.hit);
      expect(after).toBe(s.atMs + BEAT.payout);
      expect(after - before).toBe(HORN.gap);
    }
  });
  it('in a fight each fire is its own moment, on both sides', () => {
    const bm = (cardId: string, attack: number, health: number): BoardMinion => ({ cardId, attack, health, keywords: [], golden: false }) as unknown as BoardMinion;
    const dwarves = [bm(CAPTAIN_ID, 1, 9999), bm('b2_dawnclaw', 1, 1), bm('dw_brunni', 1, 9999)], wall = [bm('sandbag', 50, 9999)];
    for (const flip of [false, true]) {
      const r = simulate(flip ? wall : dwarves, flip ? dwarves : wall, makeRng(4), CARD_INDEX, combatSide({ tier: 4 }), combatSide({ tier: 4 }));
      const cards = new Map<string, string>([...r.initial.player, ...r.initial.enemy].map((u) => [u.uid, u.cardId]));
      const events: CombatEvent[] = r.events, seen = compileMoments(events).map((m) => ({ fires: hornFires(events, m, cards), casts: hornsBySource(groupBuffCasts(m, events), cards) })).filter((m) => m.fires.size > 0);
      expect(seen.length).toBeGreaterThan(0);
      for (const m of seen) {
        expect([...m.fires.values()]).toEqual([1]);
        expect([...m.casts.values()][0]).toEqual([expect.objectContaining({ count: 1, gain: 5 })]);
      }
    }
  });
});

describe('Drakko repeats his Shout (R-CAPTAIN-HORN-01, R-DRAKKO-BEAT-01)', () => {
  const gave = (attack = 3, health = 2) => ({ sourceUid: 'c', sourceCardId: CAPTAIN_ID, sourceTribe: 'dwarf', targetUid: 'd', attack, health, kind: 'minion', shoutFires: 1 });
  const repeat = (k: number) => ({ sourceUid: 'k', targetUid: 'c', cardId: CAPTAIN_ID, fx: [[k, k + 1]] as [number, number][], gains: [{ uid: 'd', attack: 3, health: 2 }], arrivals: [], link: 0, discovers: 0 });
  it('in the Shop the repeat\'s horn starts as the ring closes, takes its number over then, and lands after the one before', () => {
    const buffs = [gave(), gave(), gave()] as never as RunState['recruitBuffFx'], hit = hornHitAt(210);
    const { cues } = planShopBeats({ repeats: [repeat(1), repeat(2)], buffs, links: [], zoneOf: () => null, landsAfter: () => hit, carried: isHornFx });
    const of = (kind: string) => cues.filter((c) => c.kind === kind).map((c) => c.at);
    expect(of('stir')[0]).toBeLessThan(hit); // his heart beats while the first light is still on its way
    expect(of('gain')).toEqual(of('buffs'));
    expect(cues.filter((c) => c.kind === 'gain').every((c) => c.kind === 'gain' && c.carried)).toBe(true);
    const horns = [0, ...of('buffs')];
    for (let i = 1; i < horns.length; i++) {
      expect(horns[i]! - horns[i - 1]!).toBeGreaterThanOrEqual(HORN.gap);
      expect(horns[i]! - horns[i - 1]!).toBeLessThan(HORN.gap + 50);
    }
  });
  it('at the Start of Turn each gain sounds only its own horn', () => {
    const b = { source: { kind: 'hero', label: 'x' }, gains: [{ uid: 'd', attack: 6, health: 4 }], buffFx: [gave(), gave()], buffFxAt: 7, shoutAgain: [repeat(8)] } as never;
    const gains = planSotBeats([b]).cues.filter((c) => c.kind === 'gain');
    expect(gains.map((c) => (c.kind === 'gain' ? sotHornsOn(b, 'd', c.repeat) : []))).toEqual([[{ uid: 'c', fires: 1 }], [{ uid: 'c', fires: 1 }]]);
  });
});
