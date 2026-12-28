import { afterEach, describe, expect, it } from 'vitest';
import { CARD_INDEX, QUEST_INDEX, RUNE_INDEX, SETS, poolFor, type SetId } from '@game/content';
import { inRunTribes } from '@game/core';
import { godPracticeConfig } from './godMode';
import { liveSetFor } from './runTribes';
import { createRun, DEFAULT_PRACTICE_CONFIG, runTribesForSeed, type RunState } from './state';
import { poolOf } from './cardPool';
import { playableHeroes, powerDiscoverPool } from './heroes';
import { generateQuestOffer } from './quests';
import { reduce, runeforgePool } from './reducer';
import { practicePlaceChoices, practiceSetOf, practiceSetOptions } from './practiceTribes';
import { createLobbyRun, resetLobbyDrivers } from './lobby/runLobby';
import { ancientsSetSupported } from './ancientsRelease';

const PLACES: SetId[] = ['set7', 'set8', 'set9'];
/** Launch day: the three places live and Season 0's Cascades off. It is what ships; `oneLive` is the day before. */
function goLive(): void { SETS.set5.enabled = false; for (const id of PLACES) SETS[id].enabled = true; }
function oneLive(): void { SETS.set5.enabled = true; for (const id of PLACES) SETS[id].enabled = false; }
afterEach(goLive);

describe('the place roll (R-SEASON-02)', () => {
  it('with one live set, every seed plays it', () => {
    oneLive();
    for (let s = 0; s < 500; s++) expect(liveSetFor(s * 7919)).toBe('set5');
    expect(createRun(5, 'warden').setId).toBe('set5');
    expect(practicePlaceChoices()).toEqual([]);
  });

  it('with three live, an even third each, the same every time for one seed', () => {
    goLive();
    const n: Record<string, number> = {};
    for (let i = 0; i < 30_000; i++) { const id = liveSetFor(Math.imul(i, 0x9e3779b1) & 0x7fffffff); n[id] = (n[id] ?? 0) + 1; }
    expect(Object.keys(n).sort()).toEqual([...PLACES].sort());
    for (const id of PLACES) expect(n[id]! / 30_000, id).toBeCloseTo(1 / 3, 1);
    for (const id of PLACES) expect(Math.abs(n[id]! - 10_000), `${id} ${n[id]}`).toBeLessThan(400);
    // Neighbouring seeds do not walk the places in order.
    const run = Array.from({ length: 60 }, (_, i) => liveSetFor(1000 + i));
    for (const id of PLACES) expect(run.filter((x) => x === id).length, id).toBeGreaterThan(8);
    for (let s = 0; s < 50; s++) expect(liveSetFor(s)).toBe(liveSetFor(s));
  });

  it('the hero offer, the tribes, the table and the run agree on it, and a save keeps it after the switch flips back', () => {
    goLive();
    const seen = new Set<string>();
    const runs: RunState[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const place = liveSetFor(seed);
      seen.add(place);
      const run = createLobbyRun(seed, 'warden', {}, 'lobby');
      try {
        expect(run.setId).toBe(place);
        expect(run.lobby!.setId).toBe(place);
        expect([...run.tribes].sort()).toEqual([...SETS[place].tribes].sort());
        expect([...runTribesForSeed(seed)].sort()).toEqual([...run.tribes].sort());
        // Generated seats are recordings of THIS place's pool.
        for (const s of run.lobby!.seats) if (s.kind === 'hybrid') expect(s.setId, s.id).toBe(place);
      } finally { resetLobbyDrivers(run.lobby!.seats); }
      runs.push(run);
    }
    expect(seen.size).toBe(3);
    oneLive();
    for (const r of runs) expect(poolOf(r).setId).toBe(r.setId);
  }, 120_000);

  it('Practice picks the place, and both Cascades can be told apart', () => {
    goLive();
    expect(practicePlaceChoices().map((p) => p.name)).toEqual(['Cascades', 'The Sunken Archive', 'The Emberforge']);
    expect(practiceSetOf({ setId: 'set9' })).toBe('set9');
    // God Mode keeps a live pick and drops any other (R-SEASON-03, owner 2026-12-28).
    expect(godPracticeConfig({ ...DEFAULT_PRACTICE_CONFIG, setId: 'set9' }).setId).toBe('set9');
    expect(godPracticeConfig({ ...DEFAULT_PRACTICE_CONFIG, setId: 'set3' }).setId).toBeUndefined();
    expect(practiceSetOptions().filter((o) => o.name.startsWith('Cascades')).map((o) => o.name)).toEqual(['Cascades', 'Cascades (Season 1)']);
    const run = createLobbyRun(3, 'warden', {}, 'practice', { health: 'normal', setId: 'set9' } as never);
    try { expect(run.setId).toBe('set9'); expect(run.practiceConfig?.setId, 'a live place is an ordinary Practice game').toBeUndefined(); } finally { resetLobbyDrivers(run.lobby!.seats); }
  }, 120_000);
});

describe.each(PLACES)('only its own tribes at %s (R-SEASON-01)', (place) => {
  const tribes = SETS[place].tribes;
  const start = (seed: number): RunState => createRun(seed, 'warden', 'ascent', undefined, place);
  const fits = (id: string): boolean => inRunTribes(CARD_INDEX[id]!, tribes);

  it('all five tribes are in every game', () => {
    for (let s = 1; s < 40; s++) expect([...start(s).tribes].sort()).toEqual([...tribes].sort());
  });

  it('two hundred Shops at every tier: no minion or spell of a missing tribe', () => {
    for (let seed = 1; seed <= 10; seed++) {
      let s: RunState = { ...start(seed), phase: 'recruit', tier: 1 + (seed % 6), embers: 999 } as RunState;
      for (let i = 0; i < 20; i++) {
        s = reduce(s, { type: 'roll' } as never);
        for (const c of [...s.shop, ...(s.spell ? [s.spell] : [])]) expect(fits(c.cardId), c.cardId).toBe(true);
        s = { ...s, embers: 999 };
      }
    }
  });

  it('the forges, a rune that hands over a rune, and the quest offers', () => {
    const okRune = (id: string): boolean => { const r = RUNE_INDEX[id]!; return !r.tribes || r.tribes.some((t) => tribes.includes(t)); };
    for (const epic of [false, true]) for (const id of runeforgePool({ ...start(4), runeforgeEpic: epic } as RunState)) expect(okRune(id), id).toBe(true);
    // The reward that hands over a random rune (Spare Forge, Runic Passage), worn by a bought rune so it resolves at once.
    const wearer = RUNE_INDEX.rune_red_storm!;
    const real = wearer.reward;
    let handed = 0;
    try {
      for (let seed = 1; seed <= 80; seed++) {
        (wearer as { reward: unknown }).reward = { kind: 'grantRune', rarity: seed % 2 ? 'epic' : 'basic' };
        const s = reduce({ ...start(seed), wave: 7, phase: 'recruit', embers: 60, rngCursor: seed * 7331, runeforgeOffer: ['rune_red_storm'] } as RunState, { type: 'buyRune', index: 0 }) as RunState;
        for (const id of s.ownedRunes ?? []) if (id !== 'rune_red_storm') { handed++; expect(okRune(id), id).toBe(true); }
      }
    } finally { (wearer as { reward: unknown }).reward = real; }
    expect(handed).toBeGreaterThan(40);
    const quests = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) for (const bucket of [5, 11] as const) for (const q of generateQuestOffer(start(seed), { bucket })) quests.add(q);
    for (const q of quests) { const t = QUEST_INDEX[q]!.tribe; expect(t === 'neutral' || tribes.includes(t), q).toBe(true); }
  });

  it('heroes: one whose power needs a missing tribe is not offered, at hero select or from a power Discover', () => {
    const offered = playableHeroes(tribes).map((h) => h.id);
    expect(offered.includes('flint')).toBe(tribes.includes('dwarf'));
    expect(powerDiscoverPool('mimic', [], tribes).includes('flint')).toBe(tribes.includes('dwarf') && powerDiscoverPool('mimic').includes('flint'));
  });

  it('Ancients follow the season (through its rules)', () => { expect(ancientsSetSupported(place)).toBe(true); });

  it('draws from the pool of that size', () => { expect(poolOf(start(1)).buyable).toEqual(poolFor(place).buyable); });
});
