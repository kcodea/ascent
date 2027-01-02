// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: [] as { look: string; speed: number; hit: number }[], stops: 0, surfaces: [] as { holes: Float32Array }[] }));
vi.mock('../pixiFx', () => ({
  pixiFx: {
    renderer: {}, rendererFor: () => ({}), getTimeScale: () => 1, ensureUnderSlot: async () => null, ensureAboveSlot: async () => null, onRendererReady: () => {},
    mountLayer: () => { fx.layers++; return () => { fx.layers--; }; },
    addUpdater: (fn: (dt: number) => void) => { fx.ticks.add(fn); return () => { fx.ticks.delete(fn); }; },
  },
}));
vi.mock('../felFire/fireMesh', async (real) => {
  const m = await real<typeof import('../felFire/fireMesh')>();
  class FireLayer { buf: InstanceType<typeof m.FireBuf>; mesh = {}; holes = new Float32Array(128); constructor(_f: unknown, max?: number) { this.buf = new m.FireBuf(max); fx.surfaces.push(this); } commit(): void {} clear(): void { this.buf.reset(); } link(): void {} destroy(): void {} }
  return { ...m, FireLayer };
});
vi.mock('./tribeMesh', async (real) => {
  class CardLightMesh { mesh = { rotation: 0, visible: true }; setCard(): void {} setPicture(): void {} draw(): void {} clear(): void {} link(): void {} destroy(): void {} }
  return { ...(await real<typeof import('./tribeMesh')>()), CardLightMesh };
});
vi.mock('../sfx', () => ({ sfx: { tribeBuff: (look: string, speed: number, hit: number) => { fx.sounds.push({ look, speed, hit: Math.round(hit) }); return { stop: () => { fx.stops++; } }; }, warmTribeBuffs: () => {} } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import fs from 'node:fs';
import path from 'node:path';
import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';
import { fireBuffFx, tribeLookFor } from '../buffFxRender';
import { CARD_FX_CLIPS, CODE_FX_CLIPS } from '../audio/codeClips';
import { bindingFor } from '../choreo/bindings';
import { sourceBuffDefFor } from '../choreo/bindings';
import { groupBuffCasts } from '../choreo/channels/buffCast';
import type { Moment } from '../choreo/compile';
import { chainTickCount } from '../choreo/hitReactions';
import { boundlessCores } from '../fightRoster';
import { FireBuf, RAMP_STEP } from '../felFire/fireMesh';
import { heldFor, releaseStat } from '../fx/statHold';
import { drawCoreShell } from './coreShell';
import { TRIBE_ART } from './tribeDraw';
import { askTribe, clearTribeBuffs, FULL, lightGiver, MAX_OVER, MAX_PICTURES, MOST, type TribeEnd, tribeBuffsLive, tribeHold, tribeHoldOwn, tribeReach } from './tribeFx';
import type { Node, Row } from './tribeKit';
import { MOST_NUMBERS, noLight, Pen } from './tribeMesh';
import { PILE_MAX, SAME_MS, TRIBE_MIX, tribeLevel } from './tribeMix';
import { CARD_LOOK, CORE_LOOK, ROSE_SET, TRIBE_SETS, lookOf, TRIAL_LOOK, TRIBE_LATEST_MS, TRIBE_LOOK, tribeEndAt, tribeHitAt, type TribeLook } from './tribeTiming';

const LOOKS: TribeLook[] = ['dwarf', 'demon', 'spirit', 'mech', 'neutral', 'paragon', 'uncoil', 'softBreath', 'packRun', 'greenLights', 'soulDive', 'coreWave', 'coreRally', 'coreEcho', 'coreGlass', 'coreMirror', 'coreGiant', 'coreBorn'];
const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) { tick(16); vi.advanceTimersByTime(16); } };

/** Your board's row: card `i` places along, its frame 190 wide. */
function boardCard(i: number, uid: string, tribe = 'demon', top = 500): HTMLElement {
  let row = document.querySelector('[data-zone="warband"] .row');
  if (!row) {
    const zone = document.createElement('div');
    zone.className = 'zone';
    zone.dataset.zone = 'warband';
    row = document.createElement('div');
    row.className = 'row';
    zone.appendChild(row);
    document.body.appendChild(zone);
  }
  const c = document.createElement('div'), inner = document.createElement('div');
  c.className = 'card';
  c.dataset.uid = uid;
  c.dataset.tribe = tribe;
  inner.className = 'cinner';
  const left = 100 + i * 190;
  c.getBoundingClientRect = inner.getBoundingClientRect = () => ({ left, top, width: 190, height: 230, right: left + 190, bottom: top + 230, x: left, y: top, toJSON: () => ({}) });
  c.animate = vi.fn(() => ({ cancel(): void {} })) as unknown as HTMLElement['animate'];
  c.appendChild(inner);
  row.appendChild(c);
  return c;
}
const end = (el: HTMLElement): TribeEnd => { const r = el.getBoundingClientRect(); return { uid: el.dataset.uid!, el, x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); fx.sounds.length = 0; fx.stops = 0; });
afterEach(() => { clearTribeBuffs(); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('who plays which (R-TRIBE-BUFF-01)', () => {
  it('each by its tribe; the other tribes, spells and labels keep what they had', () => {
    expect([lookOf('dw_ironlung'), lookOf('dm_ruinouslord'), lookOf('sp3_forestcolossus'), lookOf('betterbot'), lookOf('n2_conductor')]).toEqual(['dwarf', 'demon', 'spirit', 'mech', 'neutral']);
    for (const def of Object.values(CARD_INDEX)) {
      const look = lookOf(def.id);
      if (def.spell || def.ruby) expect(look, def.id).toBeNull();
      else if (!def.universalTribe && ['kobold', 'celestial'].includes(def.tribe)) expect(look, def.id).toBeNull();
    }
    expect([lookOf(''), lookOf('Rune of the Wild Hunt'), lookOf(null)]).toEqual([null, null, null]);
  });
  it('a minion printed as every type is a Paragon, and Paragon and Standard Bearer no longer carry the bolt and the beam (their voices stay)', () => {
    for (const id of ['n2_paragon', 'n2_standardbearer']) {
      expect(lookOf(id)).toBe('paragon');
      expect(sourceBuffDefFor(id)).toBeNull();
      expect(bindingFor(id, 'minionPlayed')).not.toBeNull();
      expect(bindingFor(id, 'death')).not.toBeNull();
    }
  });
  it('Dragons uncoil, Beasts run as a pack, Armadiyo sends his lights: one table says so, and a card can be given any other look', () => {
    expect([lookOf('d2_broodwhelp'), lookOf('d2_scalechanter'), lookOf('b2_beev'), lookOf('b2_sunmane'), lookOf('b2_armadiyo')]).toEqual(['uncoil', 'uncoil', 'packRun', 'packRun', 'greenLights']);
    expect([TRIBE_LOOK.dragon, TRIBE_LOOK.beast, CARD_LOOK]).toEqual(['uncoil', 'packRun', { b2_armadiyo: 'greenLights' }]);
    expect(Object.keys(TRIAL_LOOK), 'the Dev switch is off until someone turns it on').toEqual([]);
    TRIAL_LOOK.dragon = 'softBreath'; TRIAL_LOOK.beast = 'greenLights';
    expect([lookOf('d2_broodwhelp'), lookOf('b2_beev'), lookOf('dw_ironlung')]).toEqual(['softBreath', 'greenLights', 'dwarf']);
    delete TRIAL_LOOK.dragon; delete TRIAL_LOOK.beast;
  });
  it('Undead dive: every Undead plays Soul Dive, and Squatimus, Bicycle Bob and the Undead Aura keep their own (owner 2026-12-22)', () => {
    expect(TRIBE_LOOK.undead).toBe('soulDive');
    for (const def of Object.values(CARD_INDEX)) if (def.tribe === 'undead' && !def.spell && !def.ruby && !def.universalTribe) expect(lookOf(def.id), def.id).toBe('soulDive');
    expect([tribeLookFor('sergeant'), tribeLookFor('karthus', { fight: true }), tribeLookFor('u3_noggin', { fight: true })]).toEqual(['soulDive', 'soulDive', 'soulDive']);
    const art = TRIBE_ART.soulDive;
    expect(art.over, 'all of it lies under the cards').toBeUndefined();
    expect(tribeHitAt('soulDive', 0)).toBe(390);
    expect(tribeHitAt('soulDive', 236)).toBeCloseTo(390 + 236 * 0.13, 5);
  });
  it('a Dragon or Beast with a buff effect of its own keeps it; one that has it in the Shop only uncoils in a fight', () => {
    for (const id of ['grim', 'kennel', 'b2_florida', 'b2_beardsley', 'd2_broodfire']) expect(tribeLookFor(id), id).toBeNull();
    expect(sourceBuffDefFor('d2_broodfire')).toBeNull();
    expect(tribeLookFor('d2_broodfire', { fight: true })).toBe('uncoil');
  });
  it('a Beast summoned after Armadiyo\'s Echo takes its share the way it always has; every other giver greets an arrival with its own', () => {
    const minion = (uid: string): never => ({ uid }) as never, buff = (target: string): CombatEvent => ({ type: 'buff', source: 'arma', target, attack: 2, health: 4 });
    const events: CombatEvent[] = [{ type: 'tribeAura', side: 'player', tribe: 'beast', attack: 2, health: 4 }, buff('a'), buff('b'), { type: 'summon', minion: minion('late'), side: 'player', index: 2 }, buff('late'), buff('a')];
    const casts = groupBuffCasts({ start: 0, end: events.length } as Moment, events);
    expect(casts.map((c) => [c.target, c.arrived === true])).toEqual([['a', false], ['b', false], ['late', true]]);
    expect(tribeLookFor('b2_armadiyo', { fight: true })).toBe('greenLights');
    expect(tribeLookFor('b2_armadiyo', { fight: true, arrived: true })).toBeNull();
    expect(tribeLookFor('b2_beev', { fight: true, arrived: true })).toBe('packRun');
  });
  it('the Core plays the look of the power that gave it, in the Shop and in a fight (R-FX-CORE-GIFTS-01)', () => {
    expect(Object.entries(CORE_LOOK).map(([core]) => tribeLookFor('nexuscore', { core: core as never }))).toEqual(['coreWave', 'coreRally', 'coreEcho', 'coreGlass', 'coreMirror', 'coreGiant']);
    expect(tribeLookFor('nexuscore', { fight: true })).toBe('coreWave');
    const buff = (key: string, target: string): CombatEvent => ({ type: 'buff', source: 'core', target, attack: 3, health: 3, srcCard: 'nexuscore', key }) as CombatEvent;
    const events = [buff('factory:deathrattleBuffAll:onDeath', 'a'), buff('factory:rallyBuffAll:onAttack', 'a'), buff('factory:scGiveStatsToAdjacent:startOfCombat', 'a'), buff('factory:corePulse:endOfTurn', 'a')];
    expect(groupBuffCasts({ start: 0, end: events.length } as Moment, events).map((c) => c.core), 'two gifts at once stay two').toEqual(['echo', 'rally', 'giant', undefined]);
  });
  it('a minion summoned after the Boundless Core gave its Echo or Rally arrives in a crystal, all of it in one hit (R-FX-CORE-BORN-01)', () => {
    const buff = (target: string, srcCard: string): CombatEvent => ({ type: 'buff', source: 'core', target, attack: 4, health: 4, srcCard, key: srcCard === 'pack' ? 'factory:deathrattleSummon:onDeath' : 'factory:rallyBuffAll:onAttack' }) as CombatEvent;
    const came = { type: 'summon', minion: { uid: 'pup' }, side: 'player', index: 0 } as never as CombatEvent;
    const events = [buff('a', 'nexuscore'), buff('a', 'nexuscore'), came, buff('pup', 'pack'), buff('pup', 'pack'), buff('pup', 'pack')];
    expect(chainTickCount(events, 3, 6), 'two Rallies and the Echo: one hit').toBe(1);
    expect(chainTickCount(events, 0, 2), 'not for a minion that was there').toBe(2);
    expect(chainTickCount(events.slice(2), 1, 4), 'not for another giver').toBe(3);
    const [c] = groupBuffCasts({ start: 3, end: 6 } as Moment, events);
    expect(c).toMatchObject({ target: 'pup', attack: 12, health: 12, arrived: true });
    expect(tribeLookFor('nexuscore', { fight: true, arrived: c!.arrived, core: c!.core })).toBe('coreBorn');
    expect(tribeLookFor('nexuscore', { fight: true, arrived: true, core: 'rally' }), 'a Rally now keeps its own').toBe('coreRally');
    const seen = (b: number): number => { let n = 0; const g = { addColorStop: () => {} }, pen = new Proxy({}, { get: (_, k) => (k === 'createLinearGradient' ? () => g : () => { if (k === 'fill') n += 1; }), set: () => true }); drawCoreShell(pen as never, b, 380); return n; };
    expect([seen(200) > 0, seen(500) > 0, seen(620)]).toEqual([true, true, 0]);
  });
  it('everything the Boundless Core gives is pink, whatever colours the look has; another Core keeps its own (R-FX-CORE-BORN-01)', () => {
    const body = (uid: string, awake?: string[]): never => ({ uid, ...(awake ? { core: { awake } } : {}) }) as never;
    expect([...boundlessCores({ initial: { player: [body('a', ['boundless']), body('b')], enemy: [body('c', ['mirror']), body('d', ['boundless'])] }, events: [] } as never)]).toEqual(['a', 'd']);
    const row: Row = { S: { x: 400, y: 500, k: 1, i: 9, hit: 0, d: 1, gap: 0, set: 0 }, T: [200, 600].map((x, i) => ({ x, y: 500, k: 1, i, hit: 300, d: i ? 1 : -1, gap: 200, set: 0 })), ln: -1, lite: false, key: 0 };
    const sets = (look: TribeLook, tint: number | null): Set<string> => {
      const p = new Pen(), q = vi.spyOn(FireBuf.prototype, 'q'), rib = vi.spyOn(FireBuf.prototype, 'ribbon');
      p.buf = new FireBuf(MAX_PICTURES); p.set = TRIBE_ART[look].set; p.tint = tint;
      for (const t of [200, 350, 500]) { TRIBE_ART[look].draw(p, t, row); TRIBE_ART[look].over?.(p, t, row); }
      const out = new Set([...q.mock.calls.map((c) => c[9] as number), ...rib.mock.calls.map((c) => c[6] as number)].map((v) => TRIBE_SETS[Math.floor(v / RAMP_STEP)]!));
      q.mockRestore(); rib.mockRestore();
      return out;
    };
    for (const look of ['coreWave', 'coreRally', 'coreEcho', 'coreBorn'] as const) expect([...sets(look, ROSE_SET)], look).toEqual(['rose']);
    expect([...sets('coreWave', null)].sort()).toEqual(['crimson', 'gold']);
  });
  it('End of Turn is amber to the left and red to the right', () => {
    expect([-1, 1].map((d) => TRIBE_SETS[TRIBE_ART.coreWave.side!(d)])).toEqual(['gold', 'crimson']);
  });
  it('a minion with an effect of its own keeps it, and so does an Ancient\'s grant', () => {
    for (const id of ['dw_thane', 'dm_radrachel']) expect(tribeLookFor(id)).toBeNull();
    expect(tribeLookFor('dm_ruinouslord')).toBe('demon');
    expect(tribeLookFor('dm_ruinouslord', { ancient: 'time' as never })).toBeNull();
  });
});

describe('the picture', () => {
  const row = (n: number, at: number, look: TribeLook, ln = -1): Row => {
    const node = (i: number): Node => { const gap = Math.abs(i - at) * 175; return { x: 200 + i * 175, y: 500, k: 1, i, hit: tribeHitAt(look, gap), d: i >= at ? 1 : -1, gap, set: 1 }; };
    return { S: node(at), T: Array.from({ length: n }, (_, i) => i).filter((i) => i !== at).map(node), ln, lite: false, key: 0 };
  };
  const over = (look: TribeLook, r: Row, t: number): number => { const p = new Pen(); p.buf = new FireBuf(MAX_OVER); p.set = TRIBE_ART[look].set; TRIBE_ART[look].over?.(p, t, r); return p.buf.n; };
  const drawn = (look: TribeLook, r: Row, t: number): FireBuf => { const p = new Pen(); p.buf = new FireBuf(MAX_PICTURES); p.set = TRIBE_ART[look].set; TRIBE_ART[look].draw(p, t, r); return p.buf; };
  it.each(LOOKS)('%s: nearest first, a full row of seven reached inside a second, gone at its end, and a pile of them fits one surface', (look) => {
    const r = row(7, 0, look), last = Math.max(...r.T.map((n) => n.hit));
    expect(tribeHitAt(look, 0)).toBeLessThanOrEqual(tribeHitAt(look, 400));
    expect(tribeHitAt(look, -400)).toBe(tribeHitAt(look, 400));
    expect(last).toBeLessThan(TRIBE_LATEST_MS);
    let peak = 0, lite = 0, own = 0; // `own`: the giver lit too
    for (let b = 0; b < 700; b += 24) { const p = new Pen(); p.buf = new FireBuf(MAX_PICTURES); p.set = 0; TRIBE_ART[look].land?.(p, b, r.S, false); own = Math.max(own, p.buf.n); }
    for (let t = 0; t < tribeEndAt(look, last); t += 24) { peak = Math.max(peak, drawn(look, r, t).n); lite = Math.max(lite, drawn(look, { ...r, lite: true }, t).n); }
    expect(peak).toBeGreaterThan(0);
    expect((peak + own) * FULL + (lite + own) * (MOST - FULL)).toBeLessThan(MAX_PICTURES);
    let high = 0, thin = 0;
    for (let t = 0; t < tribeEndAt(look, last); t += 24) { high = Math.max(high, over(look, r, t)); thin = Math.max(thin, over(look, { ...r, lite: true }, t)); }
    expect(high * FULL + thin * (MOST - FULL), 'over the cards').toBeLessThan(MAX_OVER);
    expect(over(look, r, tribeEndAt(look, last) + 1)).toBe(0);
    expect(drawn(look, r, tribeEndAt(look, last) + 1).n, 'only a last speck or two, long faded').toBeLessThan(5);
  });
  it.each(LOOKS)('%s: draws for a giver in the middle, at an end, with one ally, and on the enemy side', (look) => {
    for (const r of [row(5, 2, look), row(4, 3, look), row(2, 0, look), row(5, 2, look, 1)]) expect(drawn(look, r, look === 'coreBorn' ? 400 : 200).n + over(look, r, 200)).toBeGreaterThan(0);
  });
  it.each(LOOKS)('%s: an ally is unlit until it is reached, and home at the end', (look) => {
    const art = TRIBE_ART[look], lit = noLight();
    art.ally(lit, -400);
    expect(lit.flash).toBeLessThan(0.01);
    expect(Math.abs(art.pose.at(art.pose.to).s - 1)).toBeLessThan(0.02);
  });
});

describe('in play', () => {
  it('one giver, one moment: one play and one sound for the whole row, each ally answered when it is reached', () => {
    const [a, g, b, c] = ['a', 'g', 'b', 'c'].map((u, i) => boardCard(i, u));
    const at = [a!, b!, c!].map((e) => askTribe({ look: 'dwarf', from: end(g!), to: end(e) }));
    expect(at.map((x) => Math.round(x!))).toEqual([190, 190, 380].map((gap) => Math.round(tribeHitAt('dwarf', gap))));
    expect(tribeBuffsLive()).toBe(1);
    run(60);
    expect(fx.sounds).toEqual([{ look: 'dwarf', speed: 1, hit: Math.round(tribeHitAt('dwarf', 190)) }]);
    run(1800);
    expect(tribeBuffsLive()).toBe(0);
    expect(fx.layers).toBe(0);
  });
  it('a second gift to the same ally, or a later one, plays over the first; it never waits', () => {
    const [g, a] = ['g', 'a'].map((u, i) => boardCard(i, u)), ask = (): number | null => askTribe({ look: 'spirit', from: end(g!), to: end(a!) });
    const first = ask(), again = ask();
    expect(again).toBe(first);
    expect(tribeBuffsLive()).toBe(2);
    run(120);
    expect(ask()).toBe(first);
    expect(tribeBuffsLive()).toBe(3);
  });
  it('a pile answers every number and stops drawing past six', () => {
    const [g, a] = ['g', 'a'].map((u, i) => boardCard(i, u));
    for (let i = 0; i < 12; i++) expect(askTribe({ look: 'mech', from: end(g!), to: end(a!) })).toBe(tribeHitAt('mech', 190));
    expect(tribeBuffsLive()).toBe(6);
  });
  it('a fallen giver gives from its last place; an ally in another row is left to the ribbon', () => {
    const a = boardCard(1, 'a'), up = boardCard(2, 'up', 'demon', 100);
    const from: TribeEnd = { uid: 'dead', el: null, x: 195, y: 615 };
    expect(askTribe({ look: 'demon', from, to: end(a) })).toBe(400);
    run(500);
    expect(tribeBuffsLive()).toBe(1);
    expect(askTribe({ look: 'demon', from, to: end(up) })).toBeNull();
    expect(tribeReach({ look: 'demon', from, to: end(a) })).toBe(400);
  });
  it('a Skip draws nothing and still answers; the hard stop clears the picture and the sound', () => {
    const [g, a] = ['g', 'a'].map((u, i) => boardCard(i, u));
    expect(askTribe({ look: 'neutral', from: end(g!), to: end(a!), speed: 16 })).toBe(tribeHitAt('neutral', 190));
    expect(tribeBuffsLive()).toBe(0);
    askTribe({ look: 'neutral', from: end(g!), to: end(a!) });
    run(40);
    clearTribeBuffs();
    expect([tribeBuffsLive(), fx.layers, fx.stops]).toEqual([0, 0, 1]);
  });
  it('light that crosses over the cards leaves out every Attack and Health of the row, wherever its card is', () => {
    const cards = ['g', 'a', 'by'].map((u, i) => boardCard(i, u, 'beast'));
    cards.forEach((c, i) => ['atk', 'hp'].forEach((k, j) => {
      const b = document.createElement('div'), left = 100 + i * 190 + j * 140;
      b.className = `badge ${k}`;
      b.getBoundingClientRect = () => ({ left, top: 680, width: 50, height: 50, right: left + 50, bottom: 730, x: left, y: 680, toJSON: () => ({}) });
      c.firstElementChild!.appendChild(b);
    }));
    askTribe({ look: 'greenLights', from: end(cards[0]!), to: end(cards[1]!) });
    run(140);
    const holes = fx.surfaces.map((s) => s.holes).find((h) => h[2]! > 0)!, at = Array.from({ length: MOST_NUMBERS }, (_, i) => [...holes.slice(i * 4, i * 4 + 3)].map(Math.round));
    expect(at.filter((h) => h[2]! > 0).slice(0, 6).sort((a, b) => a[0]! - b[0]!), 'the one that gets nothing too').toEqual([125, 265, 315, 455, 505, 645].map((x) => [x, 705, 28]));
    expect(at[6]![2]).toBe(0);
  });
  it('the Shop: a Dwarf\'s gift plays it through the shared buff path; a Shout-chain link and a Kobold keep the ribbon', () => {
    ['g', 'a'].forEach((u, i) => boardCard(i, u));
    const o = { source: { x: 195, y: 615 }, target: { x: 385, y: 615 }, tribe: 'dwarf' as const, sourceless: false, uids: { source: 'g', target: 'a' } };
    expect(fireBuffFx({ ...o, cardId: 'dw_ironlung' })).toBeCloseTo(tribeHitAt('dwarf', 190), 5);
    expect(tribeBuffsLive()).toBe(1);
    clearTribeBuffs();
    fireBuffFx({ ...o, cardId: 'dw_ironlung', link: true });
    fireBuffFx({ ...o, cardId: Object.values(CARD_INDEX).find((d) => d.tribe === 'kobold' && !d.spell)!.id, tribe: 'kobold' });
    expect(tribeBuffsLive()).toBe(0);
  });
  it('a Dragon or an Undead that raises itself with its allies is lit like them, in the same play (R-FX-SALE-GIVER-01)', () => {
    expect(LOOKS.filter((l) => TRIBE_ART[l].land), 'the looks that show nothing on their giver otherwise').toEqual(expect.arrayContaining(['uncoil', 'soulDive']));
    const [g, a] = ['g', 'a'].map((u, i) => boardCard(i, u)), G = end(g!), swells = (): number => vi.mocked(g!.animate).mock.calls.length, layers = fx.layers;
    for (const look of ['uncoil', 'soulDive'] as const) {
      expect(lightGiver({ from: G, to: G }), 'it gives nothing right now').toBeNull();
      askTribe({ look, from: G, to: end(a!) });
      expect(lightGiver({ from: G, to: G })).toBeCloseTo(tribeHitAt(look, 0), 5);
      expect(lightGiver({ from: G, to: G }), 'once').toBeNull();
      expect(tribeBuffsLive()).toBe(1);
      const was = swells();
      run(tribeHitAt(look, 0) + 60);
      expect(swells() - was, 'its own swell as it gives, and the one they all have as it lands').toBe(2);
      run(2400);
      expect([tribeBuffsLive(), fx.layers]).toEqual([0, layers]);
    }
    askTribe({ look: 'dwarf', from: G, to: end(a!) });
    expect(lightGiver({ from: G, to: G }), 'a Dwarf already gleams as it gives').toBeNull();
  });
  it('at End of Turn its number waits for that light, whether it or its ally is told first', () => {
    ['g', 'a'].forEach((u, i) => boardCard(i, u));
    const S = { x: 195, y: 615 }, T = { x: 385, y: 615 };
    expect(tribeHoldOwn({ cardId: 'karwind', uid: 'g' }, S, 2, 1)).toBe(true);
    expect(heldFor('g')).not.toBeNull();
    expect(tribeHold({ cardId: 'karwind', uid: 'g' }, S, T, 'a', 2, 1)).toBe(true);
    expect(tribeBuffsLive()).toBe(1);
    expect(tribeHoldOwn({ cardId: 'dw_foreman', uid: 'g' }, S, 1, 2)).toBe(false);
    releaseStat('g'); releaseStat('a');
  });
  it('Start and End of Turn: the number is withheld until the ally is reached, and a self-gift is not one', () => {
    ['g', 'a'].forEach((u, i) => boardCard(i, u));
    const S = { x: 195, y: 615 }, T = { x: 385, y: 615 };
    expect(tribeHold({ cardId: 'dw_foreman', uid: 'g' }, S, S, 'g', 1, 2)).toBe(false);
    expect(tribeHold({ cardId: 'dw_foreman', uid: 'g' }, S, T, 'a', 0, 0)).toBe(false);
    expect(heldFor('a')).toBeNull();
    expect(tribeHold({ cardId: 'dw_foreman', uid: 'g' }, S, T, 'a', 1, 2)).toBe(true);
    expect(heldFor('a')).not.toBeNull();
    expect(tribeBuffsLive()).toBe(1);
    releaseStat('a');
  });
});

describe('the sound', () => {
  it('every clip exists, is loaded with the shared set, and nothing starts before its play', () => {
    const dir = path.join(__dirname, '../audio/fx');
    for (const look of LOOKS) for (const [from, at, clip, level] of TRIBE_MIX[look]) {
      expect(level).toBeGreaterThan(0);
      expect(at + (from === 'hit' ? tribeHitAt(look, 0) : 0), `${look} ${clip}`).toBeGreaterThanOrEqual(-250);
      if (!clip.startsWith('fx/')) continue;
      expect(fs.readdirSync(dir).some((f) => f.replace(/\.\w+$/, '') === clip.slice(3)), clip).toBe(true);
      expect([...CODE_FX_CLIPS, ...(look.startsWith('core') ? CARD_FX_CLIPS.nexuscore! : [])]).toContain(clip); // the Core's are its own
    }
  });
  it('never stacks: two at once are heard once, and a pile is softened and capped', () => {
    expect(tribeLevel([], 1000)).toBe(1);
    expect(tribeLevel([1000 - SAME_MS + 5], 1000)).toBe(0);
    expect(tribeLevel([700], 1000)).toBeLessThan(1);
    expect(tribeLevel(Array.from({ length: PILE_MAX }, (_, i) => 500 + i * 100), 1000)).toBe(0);
  });
});
