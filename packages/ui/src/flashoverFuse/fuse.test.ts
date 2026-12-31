// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: 0 }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, ensureUnderSlot: async () => null, ensureAboveSlot: async () => null, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf = new m.FireBuf(); mesh = {}; commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} destroy(): void {} } }));
vi.mock('../sfx', () => ({ sfx: { flashoverFuse: () => { fx.sounds++; return null; }, warmFlashoverFuse: () => {} } }));

import type { CardDef, CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { CONFIG, createRun, reduce, type Action, type BoardCard, type BoardSnapshot, type RunState } from '@game/sim';
import { FireBuf, MAX_PICTURES } from '../felFire/fireMesh';
import { heldFor, holdStat, releaseAllStats } from '../fx/statHold';
import { buffOriginOf, groupBuffCasts, type BuffCast } from '../choreo/channels/buffCast';
import { groupSelfBuffs } from '../choreo/channels/buffSelf';
import type { Moment } from '../choreo/compile';
import { drawFlare, drawFuse, flarePose, FUSE, type Fused } from './fuseDraw';
import { claimFuseNumber, clearFuses, flashoverFuse, fuseLater, fuseOwnsRoll, fusesLive, showAllButAttack } from './fuseFx';
import { FLASHOVER_ID, fuseGiversOf, hasFuseGiver, isFuseCast, shopFuseShare } from './fuseShare';

// ───────────────────────────────────────────── fixtures ─────────────────────────────────────────────
const FIXTURES: CardDef[] = [
  { id: 'fz_wall', name: 'fz_wall', tribe: 'neutral', tier: 1, attack: 0, health: 400, keywords: [], effects: [], text: '', token: true },
  { id: 'fz_drake', name: 'fz_drake', tribe: 'dragon', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
  { id: 'fz_plain', name: 'fz_plain', tribe: 'neutral', tier: 1, attack: 1, health: 30, keywords: [], effects: [], text: '', token: true },
] as CardDef[];
for (const c of FIXTURES) CARD_INDEX[c.id] = c;
const bc = (uid: string, cardId: string, over: Partial<BoardCard> = {}): BoardCard => {
  const d = CARD_INDEX[cardId]!;
  return { uid, cardId, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...over } as BoardCard;
};
const act = (s: RunState, a: Action): RunState => reduce(s, a) as RunState;
const run = (over: Partial<RunState> = {}): RunState => ({
  ...createRun(11, 'warden', 'ascent', CONFIG.defaultLine, 'set5'),
  tribes: ['kobold', 'dragon', 'beast', 'demon', 'dwarf'], wave: 7, tier: 4, phase: 'recruit', embers: 40,
  hand: [], board: [], shop: [], discover: undefined, discoverQueue: undefined, ...over,
} as RunState);
type Foe = { cardId: string; attack: number; health: number; golden?: boolean };
const fight = (s: RunState, minions: Foe[]): RunState => act({
  ...s,
  servedBoards: { [s.wave]: {
    v: 1, wave: s.wave, heroId: 'indy', resolve: 30, tier: 1, triples: 0, tribes: [], threat: 'glass', power: 1,
    minions: minions.map((m) => ({ keywords: [], ...m })), seed: 1, origin: 'self',
  } as unknown as BoardSnapshot },
}, { type: 'faceOmen' });

/** Every buff event of a fight read as the replay reads it (one per event), with the uid → card map the replay keeps. */
function casts(s: RunState): { all: Array<BuffCast & { i: number }>; cardOf: Map<string, string>; events: CombatEvent[]; side: (uid: string) => 'player' | 'enemy' } {
  const c = s.lastCombat!, events = c.events as CombatEvent[];
  const cardOf = new Map<string, string>([...c.initial.player, ...c.initial.enemy].map((m) => [m.uid, m.cardId]));
  for (const e of events) if (e.type === 'summon') cardOf.set(e.minion.uid, e.minion.cardId);
  const players = new Set(c.initial.player.map((m) => m.uid));
  const all = events.flatMap((e, i) => (e.type === 'buff'
    ? [{ i, source: buffOriginOf(e), target: e.target, attack: e.attack, health: e.health, ...(e.from !== undefined ? { label: e.source } : {}) }]
    : []));
  return { all, cardOf, events, side: (uid) => (players.has(uid) ? 'player' : 'enemy') };
}

// ───────────────────────────────────────────── the picture ─────────────────────────────────────────────
const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const runFor = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
const at = (i = 0, from = 0, giver: [number, number] | null = [200, 300]): Fused => ({ x: 200 + i * 210, y: 700, from, seed: i, giver });
const drawn = (t: number, cards: Fused[]): [number, number] => {
  const o = new FireBuf(), u = new FireBuf();
  for (const c of cards) drawFuse(o, u, t, c);
  return [o.n, u.n];
};
function unit(i: number, y = 500): HTMLElement {
  const u = document.createElement('div'), c = document.createElement('div');
  c.className = 'card';
  c.getBoundingClientRect = () => ({ left: 100 + i * 200, top: y, width: 190, height: 230, right: 290 + i * 200, bottom: y + 230, x: 100 + i * 200, y, toJSON: () => ({}) });
  c.animate = vi.fn() as unknown as HTMLElement['animate'];
  u.appendChild(c); document.body.appendChild(u);
  return u;
}

beforeEach(() => { vi.useFakeTimers(); fx.sounds = 0; });
afterEach(() => { clearFuses(); releaseAllStats(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('the Fuse picture (R-FX-FLASHOVER-FUSE-01)', () => {
  it('draws nothing before it starts or after it ends', () => {
    expect(drawn(-1, [at()])).toEqual([0, 0]);
    expect(drawn(FUSE.end + 1, [at()])).toEqual([0, 0]);
    expect(drawn(100, [at(0, 300)])).toEqual([0, 0]);
  });
  it('is a pure function of time', () => {
    const a = new FireBuf(), b = new FireBuf(), ua = new FireBuf(), ub = new FireBuf();
    drawFuse(a, ua, 330, at(1)); drawFuse(b, ub, 330, at(1));
    expect(a.n).toBeGreaterThan(0);
    expect(a.n).toBe(b.n);
    expect([...a.v.subarray(0, 80)]).toEqual([...b.v.subarray(0, 80)]);
  });
  it('the spark flies before the fuse lights; with no Flashover to come from (it lit itself) there is no spark', () => {
    expect(drawn(FUSE.flare + 80, [at()])[0]).toBeGreaterThan(0);
    expect(drawn(FUSE.flare + 80, [at(0, 0, null)])[0]).toBe(0);
    expect(drawn(FUSE.light + 100, [at(0, 0, null)])[0]).toBeGreaterThan(0); // the fuse still burns
  });
  it('the Attack number ignites at `ignite` (light under the card only then)', () => {
    expect(drawn(FUSE.ignite - 10, [at()])[1]).toBe(0);
    expect(drawn(FUSE.ignite + 40, [at()])[1]).toBeGreaterThan(0);
  });
  it('fourteen fuses (both boards full of Dragons) and their flares fit the picture budget at every moment', () => {
    const cards = Array.from({ length: 14 }, (_, i) => at(i % 7, 0));
    for (let t = 0; t <= FUSE.end; t += 10) {
      const o = new FireBuf(), u = new FireBuf();
      for (const c of cards) drawFuse(o, u, t, c);
      drawFlare(o, t, { x: 200, y: 300, from: FUSE.flare });
      drawFlare(o, t, { x: 200, y: 100, from: FUSE.flare });
      expect(o.n).toBeLessThan(MAX_PICTURES);
      expect(u.n).toBeLessThan(MAX_PICTURES);
    }
  });
  it("Flashover's card swells as it flares and settles", () => {
    expect(flarePose(-1)).toBe(1);
    expect(flarePose(0)).toBeGreaterThan(1.05);
    expect(Math.abs(flarePose(600) - 1)).toBeLessThan(0.005);
  });
});

// ───────────────────────────────────────────── which gains ─────────────────────────────────────────────
describe('which gains are the fuse', () => {
  const growthThenFuse = (s: RunState, side: 'player' | 'enemy'): Array<{ health: number; fuses: Array<BuffCast & { i: number }> }> => {
    const { all, cardOf, events, side: sideOf } = casts(s), givers = fuseGiversOf(s.lastCombat!);
    // Read the gains made while every body still stands: a Flashover that has died no longer counts (the engine's rate).
    const firstDeath = events.findIndex((e) => e.type === 'death');
    const out: Array<{ health: number; fuses: Array<BuffCast & { i: number }> }> = [];
    for (const c of all) {
      if ((firstDeath >= 0 && c.i > firstDeath) || sideOf(c.target) !== side || cardOf.get(c.target) !== 'd2_sparkscale' || !(c.health > 0) || isFuseCast(c, givers)) continue;
      // Every Flashover buff answering THIS Health gain: the ones before the next Health gain on the same Dragon.
      const next = all.find((x) => x.i > c.i && x.target === c.target && x.health > 0)?.i ?? Infinity;
      out.push({ health: c.health, fuses: all.filter((x) => x.i > c.i && x.i < next && x.target === c.target && isFuseCast(x, givers)) });
    }
    return out;
  };

  for (const [name, flashovers, rate] of [['one Flashover', [false], 1], ['a Gilded Flashover', [true], 2], ['two Flashovers (one Gilded)', [false, true], 3]] as const) {
    it(`combat, ${name}: ONE fuse per Health gain, carrying the full Attack (owner 2026-12-19), on both sides alike`, () => {
      const mine = [bc('k', 'd2_sparkscale', { attack: 1, health: 900 }), ...flashovers.map((golden, n) => bc(`f${n}`, FLASHOVER_ID, { attack: 0, health: 900, golden }))];
      const foe: Foe[] = [{ cardId: 'd2_sparkscale', attack: 1, health: 900 }, ...flashovers.map((golden) => ({ cardId: FLASHOVER_ID, attack: 0, health: 900, golden }))];
      const s = fight(run({ tier: 3, board: mine }), foe);
      for (const side of ['player', 'enemy'] as const) {
        const gains = growthThenFuse(s, side);
        expect(gains.length, `${side}: a Health gain to read`).toBeGreaterThan(0);
        for (const g of gains) {
          expect(g.fuses.length, `${side}: one fuse, not one per Flashover`).toBe(1);
          expect(g.fuses[0]!.attack, `${side}: the full amount`).toBe(g.health * rate);
        }
      }
    });
  }

  it("a Health gain itself, another minion's buff or a label grant is never the fuse", () => {
    const givers = new Set(['f']);
    expect(isFuseCast({ source: 'f', target: 'k', attack: 3, health: 0 }, givers)).toBe(true);
    expect(isFuseCast({ source: 'f', target: 'k', attack: 3, health: 0, spellId: 'growth' }, givers), 'a spell gave the Health').toBe(true);
    expect(isFuseCast({ source: 'f', target: 'k', attack: 0, health: 3 }, givers)).toBe(false);
    expect(isFuseCast({ source: 'p', target: 'k', attack: 3, health: 0 }, givers)).toBe(false);
    expect(isFuseCast({ source: 'f', target: 'k', attack: 3, health: 0, label: 'Aegis' }, givers)).toBe(false);
    expect(isFuseCast({ source: 'f', target: 'k', attack: 3, health: 2 }, givers)).toBe(false);
  });

  it("the Shop: Flashover's share is read out of the Health gain's record, one fuse with the full amount", () => {
    const s0 = run({ tier: 4, embers: 40, board: [bc('f', FLASHOVER_ID), bc('dr', 'fz_drake'), bc('n', 'fz_plain')], hand: [bc('l1', 'lanternlight'), bc('l2', 'lanternlight')] });
    const one = act(s0, { type: 'play', uid: 'l1', targetUid: 'dr' });
    const rec = one.recruitBuffFx.filter((r) => r.targetUid === 'dr' && !r.damage);
    const sum = { attack: rec.reduce((n, r) => n + r.attack, 0), health: rec.reduce((n, r) => n + r.health, 0) };
    expect(sum, 'Lantern Light +4/+4, Flashover +4 Attack, all in the record').toEqual({ attack: 8, health: 4 });
    expect(shopFuseShare(one.board, 'dr', sum)).toEqual({ giverUid: 'f', attack: 4 });
    const two = act({ ...s0, board: [...s0.board, bc('f2', FLASHOVER_ID, { golden: true })] }, { type: 'play', uid: 'l1', targetUid: 'dr' });
    expect(shopFuseShare(two.board, 'dr', { attack: 16, health: 4 }), 'a plain and a Gilded: one fuse, from the first, with all of it').toEqual({ giverUid: 'f', attack: 12 });
    expect(shopFuseShare(one.board, 'n', { attack: 4, health: 4 }), 'not a Dragon').toBeNull();
    expect(shopFuseShare(one.board, 'dr', { attack: 0, health: 4 }), 'no Attack gained').toBeNull();
    expect(shopFuseShare(one.board, 'hand-uid', { attack: 8, health: 4 }), 'not on the board').toBeNull();
    expect(shopFuseShare([bc('dr', 'fz_drake')], 'dr', { attack: 8, health: 4 }), 'no Flashover').toBeNull();
    expect(hasFuseGiver(one.board)).toBe(true);
    expect(hasFuseGiver([bc('f', 'd2_flashover')]), 'the unlit Suulo is not Flashover').toBe(false);
  });
});

describe('a Flashover that lights mid-fight, and its own gains (R-FX-FLASHOVER-FUSE-03)', () => {
  const wall: Foe[] = [{ cardId: 'fz_wall', attack: 1, health: 400 }, { cardId: 'fz_wall', attack: 1, health: 400 }];
  const smolder = (uid: string): BoardCard => bc(uid, 'd2_flashover', { attack: 7, health: 300, minionQuestOwner: uid, minionQuestProgress: 11 } as Partial<BoardCard>);

  it('Smolder that evolves during the fight lights a fuse for every Dragon it gives Attack to, exactly like one that started as Flashover', () => {
    const s = fight(run({ tier: 3, board: [bc('k', 'd2_sparkscale', { health: 300 }), smolder('f'), bc('k2', 'd2_sparkscale', { health: 300 })] }), wall);
    const events = s.lastCombat!.events as CombatEvent[], evolved = events.findIndex((e) => e.type === 'ascend' && e.into === FLASHOVER_ID);
    expect(evolved, 'it evolves in the fight').toBeGreaterThan(0);
    const uid = (events[evolved] as { target: string }).target;
    expect(s.lastCombat!.initial.player.find((m) => m.uid === uid)?.cardId, 'and started it as Smolder').toBe('d2_flashover');
    const givers = fuseGiversOf(s.lastCombat!);
    expect([...givers]).toEqual([uid]);
    const { all } = casts(s), given = all.filter((c) => c.source === uid && c.target !== uid);
    expect(given.length).toBeGreaterThan(0);
    for (const c of given) { expect(c.i).toBeGreaterThan(evolved); expect(isFuseCast(c, givers)).toBe(true); }
  });

  it("Flashover's answer to its own Health gain is lit with the other Dragons', once, and never also pulsed as a self-buff", () => {
    const s = fight(run({ tier: 3, board: [bc('k', 'd2_sparkscale', { health: 300 }), bc('f', FLASHOVER_ID, { health: 300 })] }), wall);
    const events = s.lastCombat!.events as CombatEvent[], givers = fuseGiversOf(s.lastCombat!), uid = [...givers][0]!;
    const at = events.findIndex((e) => e.type === 'buff' && e.source === uid && e.target === uid);
    expect(at).toBeGreaterThan(0);
    let end = at; while (events[end]?.type === 'buff') end++;
    let start = at; while (events[start - 1]?.type === 'buff') start--;
    const m = { start, end } as Moment, own = groupBuffCasts(m, events, undefined, givers).filter((c) => c.source === uid && c.target === uid);
    expect(own).toHaveLength(1);
    expect(isFuseCast(own[0]!, givers)).toBe(true);
    expect(groupSelfBuffs(m, events, undefined, givers).some((b) => b.uid === uid)).toBe(false);
    expect(groupSelfBuffs(m, events, undefined, givers).some((b) => b.uid !== uid), "Sparkscale's own Growth stays a self-buff").toBe(true);
    expect(groupBuffCasts(m, events).some((c) => c.source === c.target), 'without the set nothing changes').toBe(false);
  });

  it('a Flashover given Health by itself lights with no spark and no flare', () => {
    const f = unit(0, 500);
    expect(flashoverFuse(f, f)).toBe(FUSE.ignite);
    runFor(FUSE.flare + 40);
    expect((f.querySelector('.card') as HTMLElement).animate).not.toHaveBeenCalled();
  });
});

describe('a Dragon that buffs itself (R-FX-FLASHOVER-FUSE-02)', () => {
  it("Matriarch's own Health has no record, so the Shop reads her fuse off the board diff", () => {
    const s0 = run({ tier: 6, embers: 40, board: [bc('f', FLASHOVER_ID), bc('m', 'd3_matriarch'), bc('dr', 'fz_drake')], hand: [bc('l1', 'lanternlight')] });
    const s1 = act(s0, { type: 'play', uid: 'l1', targetUid: 'dr' });
    const before = s0.board.find((c) => c.uid === 'm')!, after = s1.board.find((c) => c.uid === 'm')!;
    expect(s1.recruitBuffFx.some((r) => r.targetUid === 'm'), 'a self-buff is the pulse channel, never a record').toBe(false);
    const diff = { attack: after.attack - before.attack, health: after.health - before.health };
    expect(diff, 'Matriarch +4 Health, Flashover +4 Attack').toEqual({ attack: 4, health: 4 });
    expect(shopFuseShare(s1.board, 'm', diff)).toEqual({ giverUid: 'f', attack: 4 });
  });
});

// ───────────────────────────────────────────── playing it ─────────────────────────────────────────────
describe('playing the Fuse', () => {
  it('Matriarch lighting six Dragons at once is ONE play, ONE flare on Flashover and ONE sound, and it ends clean', () => {
    const giver = unit(0, 100), dragons = Array.from({ length: 6 }, (_, i) => unit(i, 500));
    const times = dragons.map((d) => flashoverFuse(giver, d));
    expect(times).toEqual(dragons.map(() => FUSE.ignite));
    expect(fusesLive()).toBe(1);
    expect(fx.sounds).toBe(1);
    expect(fx.layers).toBeGreaterThan(0);
    runFor(FUSE.flare + 20);
    expect((giver.querySelector('.card') as HTMLElement).animate, 'the flare swells Flashover once').toHaveBeenCalledTimes(1);
    runFor(FUSE.end + 60);
    expect(fusesLive()).toBe(0);
    expect(fx.layers, 'every layer given back').toBe(0);
    expect(fx.ticks.size, 'no updater left').toBe(0);
  });

  it('a fast repeat on a burning Dragon rides its fuse; once it has ignited, the next gain lights a new one', () => {
    const giver = unit(0, 100), d = unit(1, 500);
    expect(flashoverFuse(giver, d)).toBe(FUSE.ignite);
    runFor(160);
    const again = flashoverFuse(giver, d)!;
    expect(again).toBeLessThan(FUSE.ignite);
    expect(again).toBeGreaterThan(0);
    runFor(FUSE.ignite);
    expect(flashoverFuse(giver, d)).toBe(FUSE.ignite);
  });

  it('player and enemy sides play alike, at the fight speed', () => {
    const top = unit(0, 100), bottom = unit(0, 600);
    expect(flashoverFuse(top, unit(1, 100), 2)).toBe(FUSE.ignite);
    expect(flashoverFuse(bottom, unit(1, 600), 2)).toBe(FUSE.ignite);
    runFor((FUSE.end + 60) / 2);
    expect(fusesLive()).toBe(0);
  });

  it('a Skip draws nothing (the caller keeps the number on its own clock); a clear ends everything, timers included', () => {
    expect(flashoverFuse(unit(0, 100), unit(1, 500), 20)).toBeNull();
    expect(fusesLive()).toBe(0);
    flashoverFuse(unit(0, 100), unit(1, 500));
    const fn = vi.fn();
    fuseLater(fn, 200);
    clearFuses();
    vi.advanceTimersByTime(400);
    expect(fn).not.toHaveBeenCalled();
    expect(fusesLive()).toBe(0);
    expect(fx.layers).toBe(0);
  });

  it('the Health lands as the spark hits it and only the fuse\'s Attack stays held', () => {
    holdStat('dr', { attack: 6, health: 3 }, { origin: 'effect', ttlMs: 2000 });
    showAllButAttack('dr', 4, 2000);
    expect(heldFor('dr')).toEqual({ attack: 4, health: 0 });
    showAllButAttack('gone', 4, 2000); // nothing held: nothing happens
    expect(heldFor('gone')).toBeNull();
  });

  it('a self-buff roll in the same moment leaves the number to the fuse, the fuse\'s own roll and later ones go ahead', () => {
    claimFuseNumber('dr', 1000 + FUSE.ignite);
    expect(fuseOwnsRoll('dr', 300, 1000), 'a Growth self-roll at 300 ms would show the Attack early').toBe(true);
    expect(fuseOwnsRoll('dr', FUSE.ignite, 1000), 'the ignite itself').toBe(false);
    expect(fuseOwnsRoll('other', 10, 1000)).toBe(false);
    expect(fuseOwnsRoll('dr', 10, 1000 + FUSE.ignite + 1), 'after the ignite the claim is gone').toBe(false);
    claimFuseNumber('dr', 5000);
    clearFuses();
    expect(fuseOwnsRoll('dr', 10, 1000), 'a seek clears it').toBe(false);
  });
});
