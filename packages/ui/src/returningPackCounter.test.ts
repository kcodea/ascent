import { describe, it, expect } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type QuestCombatMods } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, reduce, runeLiveStateInCombat, runeLiveStateOfRun, runeLiveStateOfSnapshot, type RunState } from '@game/sim';
import { runeProgress, runeProgressKey } from './choreo/triggerCounts';
import { runeLiveTally, runeTally } from './runeTally';
import { liveRuneText } from './runeText';
import { runeTipLines } from './runeTipBody';

/**
 * RUNE OF THE RETURNING PACK'S COUNTER (owner ask 2026-12-03): "does it have a counter on it? if not make sure it does".
 *
 * The rack badge's x/5 pill and the tooltip's "(x/5)" both read the replay's `runeMeter` ticks, beat by beat: a tick shows
 * the moment its summon is on screen, the payout beat reads 0, Skip lands on the fight's final count, and outside a
 * fight it reads 0/5 (the count resets each combat).
 */

const mamas = (n: number): BoardMinion[] =>
  Array.from({ length: n }, (_, i) => ({ cardId: 'pack', attack: 3, health: 2, sourceUid: `p${i}`, keywords: [], golden: true }));
const wall = (): BoardMinion[] =>
  Array.from({ length: 7 }, (_, i) => ({ cardId: 'sandbag', attack: 50, health: 4000, sourceUid: `e${i}`, keywords: [] }));
const PACK: QuestCombatMods = { runeReturningPack: 5, runeMirrorMarch: true };
const TEXT = 'Whenever you summon **5 Beasts** in combat, get a random **Beast**.';

const ownedRun = (): RunState => reduce(
  { ...createRun(3, 'runesmith'), wave: 7, tier: 6, phase: 'recruit', embers: 40, runeforgeOffer: ['rune_returning_pack'] } as RunState,
  { type: 'buyRune', index: 0 },
) as RunState;

describe('Returning Pack counter: the Shop', () => {
  it('reads 0/5 on the badge and in the tooltip outside combat', () => {
    const run = ownedRun();
    const live = runeLiveStateOfRun(run);
    expect(runeLiveTally('rune_returning_pack', live)).toBe('0/5');
    expect(runeTally(run, 'rune_returning_pack')).toBe('0/5');
    expect(liveRuneText('rune_returning_pack', TEXT, live)).toBe(`${TEXT} (0/5)`);
    expect(runeTipLines('rune_returning_pack', { run })!.state).toBe('Rune · active · 0/5');
  });
  it('an unowned offer prints its plain text and no meter', () => {
    expect(liveRuneText('rune_returning_pack', TEXT, runeLiveStateOfRun(createRun(3, 'runesmith')))).toBe(TEXT);
  });
});

describe('Returning Pack counter: beat by beat in combat', () => {
  const r = simulate(mamas(4), wall(), makeRng(7), CARD_INDEX, combatSide({ tier: 6, questMods: PACK }), combatSide({ tier: 1 }));
  const ticks = r.events.map((e, i) => ({ e, i })).filter(({ e }) => e.type === 'runeMeter' && e.side === 'player');

  it('the badge and tooltip show each tick the moment its beat is on screen, and 0 on each payout', () => {
    expect(ticks.length).toBe(15);
    const base = runeLiveStateOfRun(ownedRun());
    let prev = '0/5';
    for (const { e, i } of ticks) {
      const count = (e as { count: number }).count;
      // Just BEFORE the tick is on screen the previous value stands; once it is, the new one.
      const before = runeLiveStateInCombat(base, runeProgress(r.events, i, false, 'player', undefined));
      const after = runeLiveStateInCombat(base, runeProgress(r.events, i + 1, false, 'player', undefined));
      expect(runeLiveTally('rune_returning_pack', before)).toBe(prev);
      expect(runeLiveTally('rune_returning_pack', after)).toBe(`${count}/5`);
      expect(liveRuneText('rune_returning_pack', TEXT, after)).toBe(`${TEXT} (${count}/5)`);
      prev = `${count}/5`;
    }
  });

  it('Skip lands on the fight\'s final count', () => {
    const last = (ticks.at(-1)!.e as { count: number }).count;
    const skipped = runeLiveStateInCombat(runeLiveStateOfRun(ownedRun()), runeProgress(r.events, r.events.length, false, 'player', undefined));
    expect(runeLiveTally('rune_returning_pack', skipped)).toBe(`${last}/5`);
  });

  it('a stale render (a new log under an old beat index) shows no fight progress', () => {
    expect(runeProgress(r.events, r.events.length, true, 'player', undefined)).toBeNull();
  });

  it('the per-beat memo key moves whenever the meter does', () => {
    const { i } = ticks[2]!;
    expect(runeProgressKey(runeProgress(r.events, i, false, 'player', undefined)))
      .not.toBe(runeProgressKey(runeProgress(r.events, i + 1, false, 'player', undefined)));
  });

  it('the foe\'s rune (a spectated or opposing seat) reads the same ticks off its own side', () => {
    const e = simulate(wall(), mamas(4), makeRng(7), CARD_INDEX, combatSide({ tier: 1 }), combatSide({ tier: 6, questMods: PACK }));
    const enemyTicks = e.events.map((ev, i) => ({ ev, i })).filter(({ ev }) => ev.type === 'runeMeter' && ev.side === 'enemy');
    expect(enemyTicks.length).toBeGreaterThanOrEqual(10);
    const snapLive = runeLiveStateOfSnapshot({ questMods: PACK });
    const { ev, i } = enemyTicks[6]!;
    const mid = runeLiveStateInCombat(snapLive, runeProgress(e.events, i + 1, false, 'enemy', undefined));
    expect(liveRuneText('rune_returning_pack', TEXT, mid)).toBe(`${TEXT} (${(ev as { count: number }).count}/5)`);
  });
});

describe('Returning Pack text prints the threshold the run ACTUALLY holds (live card-text rule)', () => {
  // A run that armed the rune before 2026-12-03 holds 6: its text must say 6 everywhere, never the content default.
  const legacy = (): RunState => ({ ...ownedRun(), questFlags: { ...ownedRun().questFlags, runeReturningPack: 6 } } as RunState);
  const SIX = 'Whenever you summon **6 Beasts** in combat, get a random **Beast**.';

  it('own rack, tooltip and every run-fed surface (Shop, end screen, spectated seat)', () => {
    const run = legacy();
    const live = runeLiveStateOfRun(run);
    expect(liveRuneText('rune_returning_pack', TEXT, live)).toBe(`${SIX} (0/6)`);
    expect(runeTipLines('rune_returning_pack', { run })!.text).toBe(`${SIX} (0/6)`);
    expect(runeTipLines('rune_returning_pack', { run })!.state).toBe('Rune · active · 0/6');
  });

  it('a captured board (opponent, scout card, match details, Career) reads its own stored threshold', () => {
    const live = runeLiveStateOfSnapshot({ questMods: { runeReturningPack: 6 } });
    expect(liveRuneText('rune_returning_pack', TEXT, live)).toBe(`${SIX} (0/6)`);
    expect(runeTipLines('rune_returning_pack', { live })!.text).toBe(`${SIX} (0/6)`);
  });

  it('mid-fight: the engine\'s own per rides every tick', () => {
    const r6 = simulate(mamas(4), wall(), makeRng(7), CARD_INDEX, combatSide({ tier: 6, questMods: { ...PACK, runeReturningPack: 6 } }), combatSide({ tier: 1 }));
    const i = r6.events.findIndex((e) => e.type === 'runeMeter' && e.side === 'player');
    const mid = runeLiveStateInCombat(runeLiveStateOfRun(legacy()), runeProgress(r6.events, i + 1, false, 'player', undefined));
    expect(runeLiveTally('rune_returning_pack', mid)).toBe('1/6');
    expect(liveRuneText('rune_returning_pack', TEXT, mid)).toBe(`${SIX} (1/6)`);
  });

  it('a current run prints 5', () => {
    expect(liveRuneText('rune_returning_pack', TEXT, runeLiveStateOfRun(ownedRun()))).toBe(`${TEXT} (0/5)`);
  });
});

describe('Grave Refreshment counter (2026-12-03, the same runeMeter pattern)', () => {
  const GTEXT = 'For every **2** friendly **Echoes** triggered in combat, gain a **free refresh** next turn.';
  const graveRun = (): RunState => reduce(
    { ...createRun(3, 'runesmith'), wave: 7, tier: 6, phase: 'recruit', embers: 40, runeforgeOffer: ['rune_grave_refreshment'] } as RunState,
    { type: 'buyRune', index: 0 },
  ) as RunState;

  it('reads 0/2 in the Shop, on the badge and in the tooltip', () => {
    const run = graveRun();
    expect(runeLiveTally('rune_grave_refreshment', runeLiveStateOfRun(run))).toBe('0/2');
    expect(runeTally(run, 'rune_grave_refreshment')).toBe('0/2');
    expect(runeTipLines('rune_grave_refreshment', { run })!.text).toBe(`${GTEXT} (0/2)`);
  });

  it('ticks per Echo beat by beat, 0 on each payout, and Skip lands on the final count', () => {
    const r = simulate(mamas(4), wall(), makeRng(7), CARD_INDEX, combatSide({ tier: 6, questMods: { runeGraveRefreshment: 2, runeMirrorMarch: true } }), combatSide({ tier: 1 }));
    const ticks = r.events.map((e, i) => ({ e, i })).filter(({ e }) => e.type === 'runeMeter' && e.side === 'player' && e.flag === 'runeGraveRefreshment');
    expect(ticks.length).toBe(5);
    const base = runeLiveStateOfRun(graveRun());
    let prev = '0/2';
    for (const { e, i } of ticks) {
      const count = (e as { count: number }).count;
      const before = runeLiveStateInCombat(base, runeProgress(r.events, i, false, 'player', undefined));
      const after = runeLiveStateInCombat(base, runeProgress(r.events, i + 1, false, 'player', undefined));
      expect(runeLiveTally('rune_grave_refreshment', before)).toBe(prev);
      expect(runeLiveTally('rune_grave_refreshment', after)).toBe(`${count}/2`);
      expect(liveRuneText('rune_grave_refreshment', GTEXT, after)).toBe(`${GTEXT} (${count}/2)`);
      prev = `${count}/2`;
    }
    const skipped = runeLiveStateInCombat(base, runeProgress(r.events, r.events.length, false, 'player', undefined));
    expect(runeLiveTally('rune_grave_refreshment', skipped)).toBe('1/2');
  });
});
