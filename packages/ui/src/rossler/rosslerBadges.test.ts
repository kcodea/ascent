import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';
import { createRun, heroPowerTurnCountdown, reduce, type BoardCard, type BoardSnapshot, type RunState } from '@game/sim';
import { questEventDeltaAt } from '../useCombatReplay';
import { rosslerBadges } from './rosslerBadges';

/**
 * ROSSLER's live badges (owner 2026-12-03: "make sure the 2 left counts work correctly in real time"). Walks a REAL
 * Handsome fight's event log through the replay's own per-beat fold (`questEventDeltaAt`, the channel every Avenge power's
 * live counter reads) and checks both badges after every friendly death and every fire: the Avenge disc 3, 2, 1, fire,
 * back to 3; the pill counts the fires left (4 a combat since owner 2026-12-06); then a fresh 4 / 3 at the next combat and in
 * the Shop. Charming wears the same pill for its Wards left (2 a combat).
 */
const plain = (c: (typeof CARD_INDEX)[string]) => !!c && !c.spell && !c.ruby && !c.token && c.effects.length === 0 && c.keywords.length === 0 && !c.universalTribe;
const NEUTRALS = Object.values(CARD_INDEX).filter((c) => plain(c) && c.tribe === 'neutral' && !c.tribe2 && !c.henchman).map((c) => c.id);
const body = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over };
};
const foe = (wave: number): BoardSnapshot => ({
  v: 1, wave, heroId: 'indy', resolve: 30, tier: 7, triples: 0, tribes: [], threat: 'glass', power: 1,
  minions: [0, 1, 2].map(() => ({ cardId: 'sandbag', attack: 2, health: 1000, keywords: [] })), seed: 1, origin: 'self',
} as unknown as BoardSnapshot);

function handsomeFight(seed: number): { run: RunState; events: CombatEvent[]; board: NonNullable<RunState['lastCombat']>['initial']['player'] } {
  const s = {
    ...createRun(seed, 'rossler'), phase: 'recruit', wave: 5, rosslerFace: 'handsome', hand: [], discover: undefined, discoverQueue: [], powerOffer: undefined, pendingPowerOffer: undefined,
    board: [body('t1', NEUTRALS[0]!, { attack: 1, health: 60 }), body('t2', NEUTRALS[1]!, { attack: 1, health: 60 }), ...[0, 1, 2, 3, 4].map((i) => body(`f${i}`, NEUTRALS[(i + 2) % NEUTRALS.length]!, { attack: 1, health: 1 }))],
  } as RunState;
  const run = reduce({ ...s, servedBoards: { ...(s.servedBoards ?? {}), [s.wave]: foe(s.wave) } }, { type: 'faceOmen' });
  return { run, events: (run.lastCombat?.events ?? []) as CombatEvent[], board: run.lastCombat!.initial.player };
}

const badgesAt = (events: CombatEvent[], board: Parameters<typeof questEventDeltaAt>[2], upto: number) => {
  const d = questEventDeltaAt(events, upto, board);
  return rosslerBadges({ face: 'handsome', picked: true, wave: 5 }, { friendlyDeaths: d.avengeDeaths, handsomeFires: d.handsomeFires });
};

describe("Rossler's Handsome badges, live", () => {
  it('in the Shop (no fight on screen): 4 left, Avenge 3', () => {
    expect(rosslerBadges({ face: 'handsome', picked: true, wave: 5 })).toEqual({ pill: '4 left', avenge: 3, spent: false });
  });

  it('a fight, beat by beat: the disc counts each death down and resets on each fire; the pill drops on each fire', () => {
    const { events, board } = handsomeFight(7);
    expect(badgesAt(events, board, 0)).toEqual({ pill: '4 left', avenge: 3, spent: false });
    let deaths = 0, fires = 0;
    const seen: string[] = [];
    events.forEach((e, i) => {
      const isDeath = e.type === 'death' && e.side === 'player';
      const isFire = e.type === 'questTrigger' && e.side === 'player' && e.flag === 'rosslerHandsome';
      if (!isDeath && !isFire) return;
      if (isDeath) deaths += 1;
      if (isFire) fires += 1;
      const b = badgesAt(events, board, i + 1);
      const left = Math.max(0, 4 - fires);
      expect(b.pill, `after event ${i}`).toBe(`${left} left`);
      expect(b.spent).toBe(left === 0);
      // deaths since the last fire: 3, 2, 1, then 0 on the paying death, back to 3 on the fire beat
      expect(b.avenge).toBe(left > 0 ? 3 - Math.min(3, deaths - fires * 3) : null);
      seen.push(`${isFire ? 'F' : 'D'}${b.avenge ?? '-'}/${b.pill}`);
    });
    expect(fires, seen.join(' ')).toBe(2);
    // every fire lands right after the third, then the sixth, death (the disc reads 3 again, the pill one lower)
    expect(seen.filter((x) => x.startsWith('F'))).toEqual(['F3/3 left', 'F3/2 left']);
    // the paying deaths read 0 ("fire") for their beat
    expect(seen.filter((x) => x.startsWith('D0')).length).toBeGreaterThanOrEqual(1);
    // a heal event follows each fire that found someone hurt, on the same beat
    expect(events.filter((e) => e.type === 'heal').length).toBeGreaterThan(0);
  });

  it('the next combat starts fresh at 4 left / 3, and the whole-log fold (a Skip) lands on the final numbers', () => {
    const a = handsomeFight(7);
    const end = badgesAt(a.events, a.board, a.events.length);
    expect(end).toMatchObject({ pill: '2 left', spent: false });
    expect(end).toEqual(badgesAt(a.events, a.board, a.events.length)); // the Skip fold is the same read
    const b = handsomeFight(8);
    expect(badgesAt(b.events, b.board, 0)).toEqual({ pill: '4 left', avenge: 3, spent: false });
  });

  it('before the pick there is no pill (the turn-4 countdown is the power turn pips); another face shows no Avenge badge', () => {
    expect(rosslerBadges({ face: undefined, picked: false, wave: 2 })).toEqual({ pill: null, avenge: null, spent: false });
    const run = { ...createRun(7, 'rossler'), wave: 2 } as RunState;
    expect(heroPowerTurnCountdown(run, 'rosslerCharm')).toEqual({ period: 4, turnsLeft: 2 });
    expect(heroPowerTurnCountdown({ ...run, wave: 4 } as RunState, 'rosslerCharm')).toBeNull();
    expect(heroPowerTurnCountdown({ ...run, rosslerFace: 'handsome' } as RunState, 'rosslerCharm')).toBeNull();
    expect(rosslerBadges({ face: 'intelligent', picked: true, wave: 6 })).toEqual({ pill: null, avenge: null, spent: false });
  });

  it('Charming: a Wards-left pill and no Avenge, counting down live and spent at 0', () => {
    expect(rosslerBadges({ face: 'charming', picked: true, wave: 6 })).toEqual({ pill: '2 left', avenge: null, spent: false });
    expect(rosslerBadges({ face: 'charming', picked: true, wave: 6 }, { charmingFires: 1 })).toEqual({ pill: '1 left', avenge: null, spent: false });
    expect(rosslerBadges({ face: 'charming', picked: true, wave: 6 }, { charmingFires: 2 })).toEqual({ pill: '0 left', avenge: null, spent: true });
  });

  it("Charming's flags reach the replay's fold (the live channel the pill reads)", () => {
    const events = [{ type: 'questTrigger', flag: 'rosslerCharming', side: 'player' }, { type: 'questTrigger', flag: 'rosslerCharming', side: 'enemy' }] as unknown as CombatEvent[];
    expect(questEventDeltaAt(events, 2, []).charmingFires).toBe(1);
  });
});
