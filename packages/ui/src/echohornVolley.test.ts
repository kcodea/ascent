import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { replayBeats, replayOrder } from './choreo/replayOrder';
import { refreshDefs } from './fx/fxDefs';
import './fx/primitives';
import { spawnFloats } from './choreo/channels/float';
import { ralliesFiredIn, rallyLeadMs } from './choreo/channels/rallyFired';
import { bindingFor } from './choreo/bindings';
import { RALLY_PAUSE_MS } from './choreo/engine';
import sparkle from './fx/defs/echohorn-target-sparkle.json';
import { echoWaves, parkedVolleys, projectileImpactMs, rallyLaunchDelayMs, ralliedVolleys, midSwingRally, echoDeliveryLead } from './useCombatReplay';

/**
 * R-ECHO-LAUNCH-02 (owner report 2026-12-17, Echohorn beside two Fel Spikes: "like 2 animations fire at once", "the
 * damage instance seems to come after with a second shake"). Echohorn's swing parks for its Rally, and the park moved the
 * clock straight on to the damage: the numbers and the hit shake played, and the volley reached the cards 327 ms later.
 */
const LAUNCH_MS = 120;
const bm = (cardId: string, attack: number, health: number, extra: Partial<BoardMinion> = {}): BoardMinion => ({ cardId, attack, health, keywords: [], ...extra });
const owners = (golden: boolean, sylus = false): BoardMinion[] => [
  bm('b2_echohorn', 4, 3, { keywords: ['RL'], golden }), bm('dm_felspikes', 4, 2, { keywords: ['T'] }), bm('dm_felspikes', 4, 2, { keywords: ['T'] }),
  bm('n2_stopwatch_done', 1, 2), bm('manasaber', 4, 1), sylus ? bm('sylus', 1, 70) : bm('beetle', 2, 3), bm('beetle', 1, 3),
];
const foes = (): BoardMinion[] => Array.from({ length: 5 }, () => bm('trainingdummy', 0, 60));

function rally(golden: boolean, side: 'player' | 'enemy', sylus = false) {
  refreshDefs();
  for (let seed = 1; seed < 60; seed++) {
    const ours = owners(golden, sylus);
    const r = side === 'player'
      ? simulate(ours, foes(), makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }))
      : simulate(foes(), ours, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
    const events = replayOrder(r.events) as CombatEvent[];
    const beats = replayBeats(r.events);
    const ids = new Map([...r.initial.player, ...r.initial.enemy].map((m) => [m.uid, m.cardId] as const));
    const k = beats.findIndex((b) => b.primary.type === 'attack' && events.slice(b.start, b.end).some((e) => e.type === 'rally'));
    const spikes = r.initial[side].filter((m) => m.cardId === 'dm_felspikes');
    if (k >= 0 && ids.get((beats[k]!.primary as { attacker: string }).attacker) === 'b2_echohorn') return { events, beats, ids, k, spikes };
  }
  throw new Error('Echohorn never swung');
}

describe.each([['player', false], ['player', true], ['enemy', false], ['enemy', true]] as const)('Echohorn beside two Fel Spikes (%s, gilded %s)', (side, golden) => {
  it('one volley leaves the left-most Fel Spikes, and the damage beat waits for exactly its hit', () => {
    const { events, beats, ids, k, spikes } = rally(golden, side);
    const { volleys, lead } = parkedVolleys(beats[k]!, beats[k + 1], events, ids);
    expect(volleys.map((v) => v.src)).toEqual([spikes[0]!.uid]);
    expect(volleys[0]!.def).toBe('fel-skewer');
    expect(echoWaves(events, volleys[0]!.src, volleys[0]!.at, volleys[0]!.endIdx)).toHaveLength(1);
    expect(beats[k + 1]!.primary.wave, 'the next beat is the damage').toBeDefined();
    expect(lead).toBe(LAUNCH_MS + projectileImpactMs('fel-skewer'));
  });

  it('one Echo per Rally: one wave plain, two gilded', () => {
    const { events, spikes } = rally(golden, side);
    const firstSwing = events.findIndex((e, i) => e.type === 'attack' && events.slice(0, i).some((p) => p.type === 'rally'));
    const upTo = events.slice(0, firstSwing < 0 ? events.length : firstSwing);
    expect(upTo.filter((e) => e.type === 'rally')).toHaveLength(golden ? 2 : 1);
    expect(new Set(upTo.filter((e) => e.type === 'dmg' && e.wave !== undefined && e.source === spikes[0]!.uid).map((e) => e.wave)).size).toBe(golden ? 2 : 1);
  });
});

describe.each([
  ['plain', false, false, 1], ['Sylus', false, true, 2], ['Gilded', true, false, 2], ['Gilded + Sylus', true, true, 4],
] as const)('one announcement and one volley per Echo trigger (%s)', (_name, golden, sylus, least) => {
  it.each(['player', 'enemy'] as const)('%s side: the last trigger looks exactly like the first', (side) => {
    const { events, beats, ids, k, spikes } = rally(golden, side, sylus);
    const nextSwing = beats.findIndex((b, i) => i > k && b.primary.type === 'attack');
    const swing = beats.slice(k, nextSwing < 0 ? beats.length : nextSwing);
    const triggers = swing.filter((b) => events.slice(b.start, b.end).some((e) => e.type === 'rally'));
    const logged = swing.flatMap((b) => events.slice(b.start, b.end)).filter((e) => e.type === 'rally');
    expect(logged.length).toBeGreaterThanOrEqual(least);
    expect(triggers, 'every trigger is its own beat').toHaveLength(logged.length);
    const box = () => ({ cx: 0, cy: 0, w: 1, h: 1 });
    const own = (uid: string): boolean => bindingFor(ids.get(uid) ?? null, 'rally') !== null;
    const spacing = triggers.map((b) => {
      expect(ralliesFiredIn(b, events).filter((r) => own(r.source)).map((r) => r.count), 'one effect').toEqual([1]);
      expect(spawnFloats(b, events, box, null, own).floats.filter((f) => f.kind === 'rally'), 'no skull as well').toHaveLength(0);
      const [v, ...more] = ralliedVolleys(b, events, ids);
      expect(more).toHaveLength(0);
      expect(v!.src).toBe(spikes[0]!.uid);
      expect(echoWaves(events, v!.src, v!.at, v!.endIdx), 'one volley').toHaveLength(1);
      // The attacker pulses once, as its swing opens: no cast flash on a later trigger.
      const at = events.findIndex((e, i) => i >= b.start && e.type === 'rally');
      expect(midSwingRally(b, events, at)).toBe(b !== triggers[0]);
      // The damage beat is held for exactly this volley.
      const hit = beats[beats.indexOf(b) + 1]!;
      expect(echoDeliveryLead(b, hit, events, ids)).toBe(rallyLaunchDelayMs(b) + projectileImpactMs('fel-skewer'));
      // Signal to launch. The swing's own signal plays inside the wind-up; a later one starts with its beat.
      const windup = 0.54;
      return b.primary.type === 'attack' ? windup * 1000 + RALLY_PAUSE_MS + rallyLaunchDelayMs(b) - rallyLeadMs(windup) : rallyLaunchDelayMs(b);
    });
    expect(new Set(spacing)).toEqual(new Set([360]));
  });
});

/** How many times each damage wave is launched over the whole fight, by whichever path claims it. */
function launches(events: CombatEvent[], beats: ReturnType<typeof replayBeats>, ids: Map<string, string>): Map<number, string[]> {
  const by = new Map<number, string[]>();
  const add = (src: string, at: number, endIdx: number | undefined, how: string): void => {
    for (const w of echoWaves(events, src, at, endIdx)) by.set(w.wave, [...(by.get(w.wave) ?? []), how]);
  };
  beats.forEach((b, n) => {
    for (const v of parkedVolleys(b, beats[n + 1], events, ids).volleys) add(v.src, v.at, v.endIdx, `trigger@${v.at}`);
    for (let i = b.start; i < b.end; i++) {
      const e = events[i]!;
      if (e.type === 'death' && ids.get(e.target) === 'dm_felspikes') add(e.target, i, undefined, `death@${i}`);
    }
  });
  return by;
}

it.each([['plain', false, false], ['Sylus', false, true], ['Gilded', true, false], ['Gilded + Sylus', true, true]] as const)('every volley of a whole fight is thrown exactly once, also when Fel Spikes dies later (%s)', (_name, golden, sylus) => {
  refreshDefs();
  let laterDeaths = 0;
  for (const hp of [3, 90]) for (const spikeGold of [false, true]) for (let seed = 1; seed < 25; seed++) {
    const ours = owners(golden, sylus).map((m) => (m.cardId === 'b2_echohorn' ? { ...m, health: hp } : m.cardId === 'dm_felspikes' ? { ...m, golden: spikeGold } : m));
    const enemy = Array.from({ length: 5 }, () => bm('trainingdummy', 3, 60));
    const r = seed % 2 ? simulate(ours, enemy, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 })) : simulate(enemy, ours, makeRng(seed), CARD_INDEX, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
    const events = replayOrder(r.events) as CombatEvent[];
    const ids = new Map([...r.initial.player, ...r.initial.enemy].map((m) => [m.uid, m.cardId] as const));
    const by = launches(events, replayBeats(r.events), ids);
    const thrown = new Set(events.filter((e) => e.type === 'dmg' && e.wave !== undefined && ids.get(e.source ?? '') === 'dm_felspikes').map((e) => (e as { wave: number }).wave));
    for (const w of thrown) expect(by.get(w) ?? [], `seed ${seed}, wave ${w}`).toHaveLength(1);
    if (events.some((e) => e.type === 'rally') && events.some((e) => e.type === 'death' && ids.get(e.target) === 'dm_felspikes')) laterDeaths++;
  }
  expect(laterDeaths, 'the case is covered').toBeGreaterThan(5);
});

it('the signal is one ring, and a rallier with no effect of its own keeps the skull', () => {
  expect(sparkle.layers.filter((l) => l.primitive === 'shockwave').map((l) => l.params.rings)).toEqual([1]);
  const { events, beats, k } = rally(false, 'player');
  expect(spawnFloats(beats[k]!, events, () => ({ cx: 0, cy: 0, w: 1, h: 1 }), null).floats.filter((f) => f.kind === 'rally')).toHaveLength(1);
});

it('a rally outside its own swing keeps its flash', () => {
  const events = [{ type: 'attack', attacker: 'x', defender: 'y', swing: 1 }, { type: 'rally', source: 'h', target: 'f' }] as unknown as CombatEvent[];
  const beat = { start: 1, end: 2, primary: events[1]! } as unknown as Parameters<typeof midSwingRally>[0];
  expect(midSwingRally(beat, events, 1)).toBe(false);
});

it('the park launches the volley and waits for it, and the beat cue does not throw it again', () => {
  const src = readFileSync(new URL('./useCombatReplay.ts', import.meta.url), 'utf8');
  const park = src.slice(src.indexOf('onWindupHeld: heldWindup ? () => {'), src.indexOf('onParkedContact: heldWindup'));
  expect(park).toContain('parkedVolleys(cur, next, events, cardIds)');
  expect(park).toContain('window.setTimeout(advance, lead / combatSpeedRef.current)');
  expect(src).toContain("if (cls === 'sccast' && midSwingRally(currentBeat, events, i)) continue;");
  expect(src).toContain('if (!parked) {\n        for (const v of ralliedVolleys(');
});
