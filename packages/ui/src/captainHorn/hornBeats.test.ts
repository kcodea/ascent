import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CONFIG, createRun, reduceWithPresentation, type Action, type BoardCard, type RunState } from '@game/sim';
import { describe, expect, it } from 'vitest';
import { groupBuffCasts } from '../choreo/channels/buffCast';
import { hornFires, hornsBySource } from '../choreo/captainHorn';
import { compileMoments } from '../choreo/compile';
import { compileTimeline } from '../choreographer/compileTimeline';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { CAPTAIN_ID, hornReadMs } from './hornTiming';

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
