// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fx = vi.hoisted(() => ({ ticks: new Set<(dt: number) => void>(), layers: 0, sounds: [] as boolean[], rapid: false, rolls: [] as [string, number, number][] }));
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
vi.mock('../shardStream/cardCut', async (real) => {
  class CutCard { mesh = { position: { set(): void {} }, rotation: 0 }; setCard(): void {} drawLit(): void {} drawBurn(): void {} clear(): void {} link(): void {} destroy(): void {} }
  return { ...(await real<typeof import('../shardStream/cardCut')>()), CutCard, cardReady: () => false };
});
vi.mock('./maskMesh', async (real) => ({
  ...(await real<typeof import('./maskMesh')>()), loadMask: async () => null, uploadMask: () => {},
  MaskMesh: class { mesh = {}; reset(): void {} whole(): void {} piece(): void {} commit(): void {} clear(): void {} link(): void {} destroy(): void {} },
}));
vi.mock('../sfx', () => ({ sfx: { grimSkull: (_speed: number, lands: boolean) => { fx.sounds.push(lands); return null; } } }));
vi.mock('../fx/actionPressure', async (real) => ({ ...(await real<typeof import('../fx/actionPressure')>()), shopInputRapid: () => fx.rapid }));
vi.mock('../fx/combatBuffRoll', async (real) => ({ ...(await real<typeof import('../fx/combatBuffRoll')>()), driveRollSegment: (uid: string, from: number, to: number) => { fx.rolls.push([uid, from, to]); return () => {}; } }));
vi.mock('pixi.js', async (real) => ({ ...(await real<typeof import('pixi.js')>()), Container: class { scale = { set() {} }; addChild(): void {} addChildAt(): void {} destroy(): void {} } }));

import { combatSide, makeRng, simulate, type BoardMinion, type CombatEvent } from '@game/core';
import { CARD_INDEX } from '@game/content';
import { createRun, reduceWithPresentation, type BoardCard, type RunState } from '@game/sim';
import { fireBuffFx } from '../buffFxRender';
import { compileMoments } from '../choreo/compile';
import { holdMs } from '../choreo/clock';
import { planShopBeats, type ShoutRepeat } from '../choreo/drakkoBeatShop';
import { planShopEchoes } from '../choreo/echoAgainShop';
import { normalizePresentationBatch } from '../choreographer/adapters/presentationBatchAdapter';
import { compileTimeline } from '../choreographer/compileTimeline';
import { CONSEQUENCE_PRESENTERS, type PresenterContext } from '../choreographer/consequencePresenters';
import { ECHO_AGAIN } from '../sylusEcho/echoTiming';
import { echoOfDeath, firesIn, grimBuffsIn, grimHold, grimWindupExtraMs, planGrimFires, type GrimFire } from '../choreo/grimSkull';
import { heldFor, holdStat, releaseStat, scheduleFor } from '../fx/statHold';
import { slideHome } from '../rowSlide';
import { isGrimGift, planShopFires, playShopSkulls, splitShopGifts, type ShopGift } from './shopSkulls';
import { GRIM_SKULL_MIX } from './skullMix';
import { askSkull, breakSkull, burnGrim, clearGrimSkulls, echoSkull, echoSkullAgain, noteEchoSkull, skullsLive } from './skullFx';
import { ECHO_BURST_MS, GRIM_ID, SKULL, SKULL_AGAIN_MS, SKULL_EMPTY_MS, SKULL_READ_MS } from './skullTiming';

const tick = (dt: number): void => { for (const fn of [...fx.ticks]) fn(dt); };
const run = (ms: number): void => { for (let t = 0; t < ms; t += 16) tick(16); };
/** A board card `i` places along. */
function card(i: number, uid = `u${i}`): HTMLElement {
  const unit = document.createElement('div'), c = document.createElement('div');
  unit.dataset.uid = uid;
  c.className = 'card';
  c.getBoundingClientRect = () => ({ left: 100 + i * 210, top: 500, width: 190, height: 230, right: 290 + i * 210, bottom: 730, x: 100 + i * 210, y: 500, toJSON: () => ({}) });
  c.animate = vi.fn(() => ({ cancel(): void {} })) as unknown as HTMLElement['animate'];
  unit.appendChild(c);
  (document.querySelector('[data-zone="warband"]') ?? document.body).appendChild(unit);
  return unit;
}
const inner = (u: HTMLElement): HTMLElement => u.querySelector('.card') as HTMLElement;
const at = { x: 195, y: 615, w: 190 };
beforeEach(() => {
  vi.useFakeTimers();
  fx.sounds.length = 0; fx.rolls.length = 0; fx.rapid = false;
  const z = document.createElement('div'); z.dataset.zone = 'warband'; document.body.appendChild(z);
});
afterEach(() => { clearGrimSkulls(); for (const u of ['u0', 'u1', 'u2', 'u3']) releaseStat(u); fx.ticks.clear(); document.body.innerHTML = ''; vi.useRealTimers(); });

describe('every Echo of his in a fight (R-GRIM-SKULL-01)', () => {
  const b = (cardId: string, attack: number, health: number, x: object = {}): BoardMinion => ({ cardId, attack, health, ...x }) as BoardMinion;
  const foe = (a = 5, h = 60, x: object = {}): BoardMinion => b('trainingdummy', a, h, x), beast = (): BoardMinion => b('shaper', 2, 60);
  const fight = (mine: BoardMinion[], foes: BoardMinion[] = [foe()], seed = 1, mods: object = {}): { events: CombatEvent[]; fires: GrimFire[]; cards: Map<string, string> } => {
    const r = simulate(mine, foes, makeRng(seed), CARD_INDEX, combatSide({ tier: 6, tribes: ['beast'], ...mods } as never));
    const cards = new Map<string, string>(), sides = new Map<string, string>();
    for (const side of ['player', 'enemy'] as const) for (const m of r.initial[side]) { cards.set(m.uid, m.cardId); sides.set(m.uid, side); }
    for (const e of r.events) if (e.type === 'summon') { cards.set(e.minion.uid, e.minion.cardId); sides.set(e.minion.uid, e.side); }
    return { events: r.events, fires: planGrimFires(r.events, cards, sides), cards };
  };
  it('he dies: one Echo, answered by every Beast', () => {
    const { fires, events } = fight([b(GRIM_ID, 7, 1), beast(), beast(), beast()]);
    expect(fires).toHaveLength(1);
    expect(fires[0]!.gains.map((g) => g.gain)).toEqual([11, 11, 11]);
    expect(events[fires[0]!.died!]!.type).toBe('death');
    expect(echoOfDeath(fires, fires[0]!.died!)).toBe(true);
  });
  it('with no Beast to give to it still goes off, for the right Grim', () => {
    const { fires } = fight([b(GRIM_ID, 7, 1), foe(2)]);
    expect(fires).toHaveLength(1);
    expect(fires[0]!.gains).toEqual([]);
    expect(fires[0]!.died).toBeDefined();
  });
  it('a Sylus makes it go off again: one play each', () => {
    const { fires } = fight([b(GRIM_ID, 7, 1), beast(), b('sylus', 2, 60)]);
    expect(fires).toHaveLength(2);
    expect(new Set(fires.map((f) => f.uid)).size).toBe(1);
    expect(fires.map((f) => f.gains.length)).toEqual([1, 1]);
  });
  it('two Grims each have their own', () => {
    const { fires } = fight([beast(), b(GRIM_ID, 7, 1, { keywords: ['T'] }), b(GRIM_ID, 7, 1, { keywords: ['T'] })], [foe(5, 90), foe(1)], 4);
    expect(new Set(fires.map((f) => f.uid)).size).toBe(2);
  });
  it('set off while he lives, he is one of the Beasts it gives to', () => {
    const { fires } = fight([b(GRIM_ID, 7, 30), beast()], [foe()], 1, { questMods: { runeHerald: true } });
    expect(fires[0]!.died).toBeUndefined();
    expect(fires[0]!.gains.map((g) => g.target)).toContain(fires[0]!.uid);
  });
  it('a Beast that arrives later is not another Echo, and Armadiyo\'s the same gift is not his', () => {
    const { fires, events } = fight([b(GRIM_ID, 7, 1), b('pack', 2, 1), beast()], [foe()], 3);
    const aura = events.filter((e) => e.type === 'tribeAura' && e.tribe === 'beast');
    expect(fires).toHaveLength(aura.length);
    const claimed = grimBuffsIn(fires, { start: 0, end: events.length }), late = events.findIndex((e) => e.type === 'summon');
    expect(late).toBeGreaterThan(-1);
    expect([...claimed].every((i) => i < late || fires.some((f) => f.at > late))).toBe(true);
    expect(fight([b('b2_armadiyo', 2, 1), beast()]).fires).toEqual([]);
  });
  it('the clock waits for the purple skull, the break, and the numbers to be read', () => {
    const { fires } = fight([b(GRIM_ID, 7, 1), beast()]), f = fires[0]!;
    const span = (start: number, end = start + 1): { start: number; end: number } => ({ start, end });
    const death = span(f.died!), aura = span(f.at), gains = span(f.gains[0]!.i, f.last + 1), next = span(f.last + 1);
    expect(grimHold(fires, death, aura, null)).toEqual({ exact: ECHO_BURST_MS });
    expect(grimHold(fires, death, aura, f.uid).exact).toBeGreaterThan(ECHO_BURST_MS); // pulled home first
    expect(grimHold(fires, aura, gains, null)).toEqual({ exact: SKULL.shatter });
    expect(grimHold(fires, gains, next, null)).toEqual({ floor: SKULL_READ_MS - SKULL.shatter });
    expect(grimHold(fires, next, span(f.last + 2), null)).toEqual({});
    const none = fight([b(GRIM_ID, 7, 1), foe(2)]).fires;
    expect(grimHold(none, span(none[0]!.at), span(none[0]!.at + 1), null)).toEqual({ floor: SKULL_EMPTY_MS });
    expect(firesIn(fires, aura)).toEqual([f]);
  });
  it('a wind-up that sets him off strikes after the numbers', () => {
    expect(grimWindupExtraMs(0, 540)).toBe(0);
    expect(grimWindupExtraMs(1, 540) + 540).toBeGreaterThan(SKULL.hit);
    expect(grimWindupExtraMs(2, 540) - grimWindupExtraMs(1, 540)).toBe(SKULL.gap);
  });
  it('the card it is bound to is still Grim, and his Echo is still the Beasts\'', () => {
    expect(CARD_INDEX[GRIM_ID]).toMatchObject({ name: 'Grim', tribe: 'beast' });
    expect(JSON.stringify(CARD_INDEX[GRIM_ID]!.effects)).toContain('beast');
  });
});

describe('playing it', () => {
  it('his card burns, the Echo joins it, each Beast is moved once as its shard lands, and all of it is cleaned up', () => {
    const grim = card(0), a = card(1), c = card(2);
    burnGrim('u0', grim);
    expect(skullsLive()).toBe(1);
    run(ECHO_BURST_MS - 16);
    const h = breakSkull('u0', at, [{ uid: 'u1', el: a }, { uid: 'u2', el: c }]);
    expect(skullsLive()).toBe(1);
    expect(h.hitIn() - h.breakIn()).toBeCloseTo(SKULL.hit - SKULL.shatter, 6);
    run(SKULL.hit - 60);
    expect(inner(a).animate).not.toHaveBeenCalled();
    run(120);
    expect([inner(a), inner(c)].map((x) => vi.mocked(x.animate).mock.calls.length)).toEqual([1, 1]);
    run(SKULL.end);
    expect(fx.sounds).toEqual([true]);
    expect([skullsLive(), fx.layers]).toEqual([0, 0]);
  });
  it('cut in two by Brakka, his card never comes back whole to burn; the mask still rises (R-BRAKKA-CUT-01)', () => {
    const grim = card(0), whole = card(1);
    grim.setAttribute('data-cut', '');
    burnGrim('u0', grim); burnGrim('u1', whole);
    expect([inner(grim), inner(whole)].map((x) => vi.mocked(x.animate).mock.calls.length)).toEqual([0, 1]);
    run(ECHO_BURST_MS - 16);
    breakSkull('u0', at, []);
    run(100);
    expect(fx.sounds).toEqual([false]);
  });
  it('Bone and Bell sits at the level of the other special effects: the four gains are pinned', () => {
    // Owner 2026-12-19: "a bit loud". 0.46 of the first build, all four together, so the picked balance holds.
    expect(GRIM_SKULL_MIX.map(([at, clip, gain, rate]) => [at, clip, gain, rate])).toEqual([
      [20, 'fx/rise-low-bell', 0.196, 0.8],
      [250, 'fx/grim-eyes-ignite', 0.17, 1.3],
      [380, 'skullburst', 0.159, 1],
      [520, 'fx/ancient-tendril-death-hit', 0.241, 1],
    ]);
  });
  it('with nobody to give to the mask still breaks, without the hit sound', () => {
    breakSkull('u0', at, []);
    run(SKULL.end + 60);
    expect(fx.sounds).toEqual([false]);
    expect(skullsLive()).toBe(0);
  });
  it('a Skip draws nothing and the numbers land on the same moment', () => {
    const el = card(1);
    expect(breakSkull('u0', at, [{ uid: 'u1', el }], { speed: 16 }).hitIn()).toBeCloseTo(SKULL.hit / 16, 1);
    expect(skullsLive()).toBe(0);
  });
  it('a reset ends everything', () => {
    burnGrim('u0', card(0)); breakSkull('u3', at, []);
    clearGrimSkulls();
    expect([skullsLive(), fx.layers]).toEqual([0, 0]);
  });
});

describe('in the Shop and at End of Turn', () => {
  const gift = (targetUid: string, sourceUid = 'u0', o: Partial<ShopGift> = {}): ShopGift => ({ sourceUid, targetUid, attack: 6, health: 5, sourceCardId: GRIM_ID, kind: 'deathrattle', ...o });
  it('only his own Echo\'s gifts count', () => {
    expect(isGrimGift(gift('a'))).toBe(true);
    for (const o of [{ kind: 'minion' }, { sourceCardId: 'b2_armadiyo' }, { spellId: 'growth' }, { ancient: 'x' }, { damage: 2 }]) expect(isGrimGift(gift('a', 'u0', o))).toBe(false);
  });
  it('a Beast given to twice is a second Echo, after the first', () => {
    const f = planShopFires([gift('a'), gift('b'), gift('a'), gift('b')], ['u0'], () => 300);
    expect(f.map((x) => [x.at, x.gains.map((g) => g.uid).join()])).toEqual([[300, 'a,b'], [300 + SKULL.gap, 'a,b']]);
  });
  it('an Echo with nobody to give to still raises its mask', () => {
    expect(planShopFires([], ['u0'], () => 300)).toEqual([{ uid: 'u0', at: 300, gains: [] }]);
  });
  it('a Grim who still stands takes his own share, split over his Echoes', () => {
    const f = planShopFires([gift('a'), gift('a')], [], () => 0, () => ({ attack: 13, health: 10 }));
    expect(f.map((x) => x.gains[1])).toEqual([{ uid: 'u0', attack: 7, health: 5 }, { uid: 'u0', attack: 6, health: 5 }]);
  });
  it('every number waits for its shard, and both Echoes of a repeat are stepped in', () => {
    card(0); card(1); card(2);
    noteEchoSkull('u0');
    playShopSkulls([gift('u1'), gift('u2'), gift('u1')], () => undefined, () => null);
    expect(skullsLive()).toBe(2);
    expect([heldFor('u1'), heldFor('u2')]).toEqual([{ attack: 12, health: 10 }, { attack: 6, health: 5 }]);
    run(ECHO_BURST_MS + SKULL.hit - 40);
    expect(fx.rolls).toEqual([]);
    run(60);
    expect(fx.rolls.map((r) => r[0]).sort()).toEqual(['u1', 'u2']);
    expect(fx.rolls.find((r) => r[0] === 'u2')!.slice(1)).toEqual([0, 1]);
    expect(fx.rolls.find((r) => r[0] === 'u1')![2]).toBeLessThan(1);
    run(SKULL.gap + SKULL.end);
    expect(fx.rolls).toHaveLength(3);
    expect(fx.rolls[2]![2]).toBe(1);
    expect(fx.sounds).toEqual([true, true]);
    expect(skullsLive()).toBe(0);
  });
  it('destroyed, his gap stays open until the shards have landed, and the struck cards keep their place in it', () => {
    const a = inner(card(1)), timing = vi.fn();
    a.dataset.uid = 'u1';
    const row = document.createElement('div'); row.className = 'row';
    a.parentElement!.replaceWith(row); row.appendChild(a);
    a.animate = vi.fn(() => ({ cancel(): void {}, addEventListener(): void {}, effect: { updateTiming: timing } })) as unknown as HTMLElement['animate'];
    slideHome([a], [-105], 200, 105);
    playShopSkulls([gift('u1')], () => at, () => null);
    expect(timing.mock.calls[0]![0].delay).toBeGreaterThan(SKULL.hit);
    run(SKULL.hit + 40);
    const jolt = vi.mocked(a.animate).mock.calls.at(-1)![0] as Keyframe[];
    expect(jolt[0]).toHaveProperty('scale');
    expect(jolt[0]).not.toHaveProperty('translate');
  });
  it('a Grim who has left the board breaks over the slot he left; rapid play clears the one before', () => {
    card(1);
    playShopSkulls([gift('u1')], () => at, () => null);
    fx.rapid = true;
    playShopSkulls([gift('u1')], () => at, () => null);
    expect(skullsLive()).toBe(1);
  });
  it('at End of Turn the gains arrive one at a time and join the mask that is up', () => {
    card(0); card(1); card(2);
    echoSkull('u0');
    const a = askSkull('u0', null, 'u1')!;
    run(48);
    const b = askSkull('u0', null, 'u2')!;
    expect(skullsLive()).toBe(1);
    expect(a).toBeCloseTo(ECHO_BURST_MS + SKULL.hit, 0);
    expect(b).toBeLessThan(a);
    expect(askSkull('u0', null, 'u1')! - b).toBeCloseTo(SKULL.gap, 0); // again: the next mask
    expect(askSkull('u0', null, 'u9')).toBeNull();
  });
  it('replaces the Beast ribbon in fireBuffFx, and the withheld number waits for the shard', () => {
    card(0); card(1);
    holdStat('u1', { attack: 6, health: 5 }, { origin: 'cue', startAt: 0 });
    const land = fireBuffFx({ source: { x: 1, y: 1 }, target: { x: 2, y: 2 }, cardId: GRIM_ID, tribe: 'beast', sourceless: false, uids: { source: 'u0', target: 'u1' } });
    expect(land).toBe(SKULL.hit);
    expect(scheduleFor('u1')?.startAt).toBe(land);
    expect(heldFor('u1')).toEqual({ attack: 6, health: 5 });
  });
});

describe('made to go off again by a Sylus or a Drakko: one mask for each time, and each number once', () => {
  const mk = (id: string, uid: string, o: Partial<BoardCard> = {}): BoardCard => { const d = CARD_INDEX[id]!; return { uid, cardId: id, tribe: d.tribe, attack: d.attack, health: d.health, keywords: [...d.keywords], golden: false, ...o } as BoardCard; };
  const shop = (board: BoardCard[], o: Partial<RunState> = {}): RunState => ({ ...createRun(1, 'warden'), wave: 6, tier: 6, phase: 'recruit', embers: 20, board, ...o }) as RunState;
  /** Ossuary Rite on the Grim (`u0`): his Echo goes off while he stands. */
  const rite = (board: BoardCard[]): { before: RunState; after: RunState } => {
    const before = shop(board, { hand: [mk('ossuaryrite', 'h')] });
    return { before, after: reduceWithPresentation(before, { type: 'play', uid: 'h', targetUid: 'u0' } as never).state };
  };
  const echoes = (run: RunState): ReturnType<typeof planShopEchoes> => planShopEchoes({
    repeats: run.echoAgainFx ?? [], buffs: run.recruitBuffFx, links: [], zoneOf: () => null, readMs: SKULL_AGAIN_MS, landsAfter: (b) => (isGrimGift(b) ? SKULL.hit : 0), ownShareAfter: (u) => (u === 'u0' ? SKULL.hit : undefined),
  });
  const gain = (r: { before: RunState; after: RunState }, uid: string): { attack: number; health: number } => {
    const a = r.before.board.find((c) => c.uid === uid)!, b = r.after.board.find((c) => c.uid === uid)!;
    return { attack: b.attack - a.attack, health: b.health - a.health };
  };

  it('in a fight the Echo and its repeat are beats of their own, and the mask rises as the ring closes', () => {
    const r = simulate([{ cardId: GRIM_ID, attack: 7, health: 1 }, { cardId: 'shaper', attack: 2, health: 60 }, { cardId: 'sylus', attack: 2, health: 60, golden: true }] as BoardMinion[], [{ cardId: 'trainingdummy', attack: 5, health: 60 }] as BoardMinion[], makeRng(1), CARD_INDEX, combatSide({ tier: 6, tribes: ['beast'] } as never));
    const cards = new Map(r.initial.player.map((m) => [m.uid, m.cardId])), fires = planGrimFires(r.events, cards);
    expect(fires.map((f) => r.events[f.at - 1]!.type === 'echoAgain')).toEqual([false, true, true]);
    const moments = compileMoments(r.events);
    for (const f of fires.slice(1)) {
      const i = moments.findIndex((m) => m.start <= f.at && f.at < m.end), ring = moments[i - 1]!;
      expect(firesIn(fires, moments[i]!)).toEqual([f]);
      expect(ring.kind).toBe('echoAgain');
      expect([holdMs(moments[i]!, ring, 1), grimHold(fires, ring, moments[i]!, null)]).toEqual([ECHO_AGAIN.payout, {}]);
    }
  });
  it('set off by an Echohorn, the Rally told again with the repeat adds no wait between the ring and the mask', () => {
    const r = simulate([{ cardId: GRIM_ID, attack: 7, health: 60 }, { cardId: 'b2_echohorn', attack: 3, health: 400 }, { cardId: 'shaper', attack: 3, health: 300 }, { cardId: 'sylus', attack: 1, health: 400 }] as BoardMinion[], [{ cardId: 'trainingdummy', attack: 1, health: 900 }] as BoardMinion[], makeRng(3), CARD_INDEX, combatSide({ tier: 6, tribes: ['beast'] } as never));
    const cards = new Map(r.initial.player.map((m) => [m.uid, m.cardId])), fires = planGrimFires(r.events, cards), moments = compileMoments(r.events);
    const again = fires.find((f) => f.again !== undefined)!, ring = moments.findIndex((m) => m.start === again.again), mask = moments.findIndex((m) => m.start <= again.at && again.at < m.end);
    expect(moments[ring]!.kind).toBe('echoAgain');
    expect(mask).toBeGreaterThan(ring + 1); // the Rally sits between them
    expect(holdMs(moments[ring + 1]!, moments[ring], 1)).toBe(ECHO_AGAIN.payout);
    for (let i = ring + 2; i <= mask; i++) expect(grimHold(fires, moments[i - 1]!, moments[i]!, null)).toEqual({ exact: 0 });
  });
  it('with no Beast left, a repeat belongs to the Grim the Sylus named', () => {
    const ev = [{ type: 'death', target: 'g1' }, { type: 'tribeAura', side: 'player', tribe: 'beast', srcCard: GRIM_ID }, { type: 'death', target: 'g2' }, { type: 'echoAgain', source: 's', target: 'g1' }, { type: 'tribeAura', side: 'player', tribe: 'beast', srcCard: GRIM_ID }] as unknown as CombatEvent[];
    expect(planGrimFires(ev, new Map([['g1', GRIM_ID], ['g2', GRIM_ID]])).map((f) => f.uid)).toEqual(['g1', 'g1']);
  });

  it('in the Shop the two plans together hold exactly what was gained, and let it all go', () => {
    const r = rite([mk(GRIM_ID, 'u0'), mk('shaper', 'u1'), mk('sylus', 's')]), plan = echoes(r.after), gifts = r.after.recruitBuffFx.filter(isGrimGift);
    expect(gifts).toHaveLength(2);
    expect(plan.cues[0]!.at + ECHO_AGAIN.skull).toBeGreaterThan(ECHO_BURST_MS + SKULL.shatter); // his purple skull never pops up over a mask
    card(0); card(1);
    noteEchoSkull('u0');
    const split = splitShopGifts(gifts, plan, null), own = gain(r, 'u0'), theirs = split.held('u0');
    expect(split.later).toEqual([{ uid: 'u0', at: plan.cues.find((c) => c.kind === 'pay')!.at, targets: ['u0', 'u1'] }]);
    playShopSkulls(split.gifts, () => undefined, () => ({ attack: own.attack - theirs.attack, health: own.health - theirs.health }), split.later);
    for (const uid of ['u0', 'u1']) {
      const mine = heldFor(uid)!, later = split.held(uid), all = gain(r, uid);
      expect([uid, mine.attack + later.attack, mine.health + later.health]).toEqual([uid, all.attack, all.health]);
      expect(mine.attack).toBe(later.attack); // half now, half with the repeat
    }
    // One mask each, and the second number is let go as the second mask's shards land.
    run(1); vi.advanceTimersByTime(split.later[0]!.at);
    run(SKULL.end + ECHO_BURST_MS + 60);
    expect(fx.sounds).toEqual([true, true]);
    for (const c of plan.cues) if (c.kind === 'gain') expect(c.at).toBe(split.later[0]!.at + SKULL.hit);
  });
  it('with no Beast but himself, and with nobody at all, a repeat still breaks its own mask', () => {
    const r = rite([mk(GRIM_ID, 'u0'), mk('sylus', 's')]), split = splitShopGifts([], echoes(r.after), null);
    expect(split.later.map((l) => l.targets)).toEqual([['u0']]);
    expect(split.held('u0')).toEqual({ attack: gain(r, 'u0').attack / 2, health: gain(r, 'u0').health / 2 });
    const bare = planShopEchoes({ repeats: [{ sourceUid: 's', targetUid: 'u0', cardId: GRIM_ID, fxStart: 0, fxEnd: 0, gains: [], arrivals: [] }], buffs: [], links: [], zoneOf: () => null });
    expect(splitShopGifts([], bare, null).later.map((l) => l.targets)).toEqual([[]]);
  });
  it('a Shout a Drakko repeats that sets him off: the same', () => {
    const g = (targetUid: string): RunState['recruitBuffFx'][number] => ({ sourceUid: 'u0', targetUid, attack: 6, health: 5, sourceCardId: GRIM_ID, sourceTribe: 'beast', kind: 'deathrattle' });
    const buffs = [g('u1'), g('u1')], own = { uid: 'u0', attack: 6, health: 5 };
    const again = { sourceUid: 'd', targetUid: 'x', cardId: 'x', fx: [[1, 2]], gains: [{ uid: 'u1', attack: 6, health: 5 }, own], arrivals: [], discovers: 0, link: 0 } as unknown as ShoutRepeat;
    const plan = planShopBeats({ repeats: [again], buffs, links: [], zoneOf: () => null, landsAfter: () => SKULL.hit }), split = splitShopGifts(buffs, null, plan, 100);
    expect(split.gifts).toEqual([buffs[0]]);
    expect(split.later).toEqual([{ uid: 'u0', at: plan.cues.find((c) => c.kind === 'pay')!.at + 100, targets: ['u0', 'u1'] }]);
    expect([split.held('u1').attack, split.held('u0').attack]).toEqual([6, 6]);
  });

  const endOfTurn = (...sylus: BoardCard[]): ReturnType<typeof compileTimeline> => compileTimeline(normalizePresentationBatch(reduceWithPresentation(
    shop([mk(GRIM_ID, 'u0'), mk('shaper', 'u1'), ...sylus], { questRecurringEndOfTurn: ['triggerLeftmostEcho'] } as Partial<RunState>), { type: 'faceOmen' }, true).batch!));
  it('at End of Turn a repeat\'s gains come from Grim, not from Sylus, and the turn waits for the last shards', () => {
    const t = endOfTurn(mk('sylus', 's')), beat = t.beats.find((b) => b.trigger === 'echoAgain')!, from: unknown[] = [];
    const fired = t.consequenceDeliveries.find((d) => d.consequence.kind === 'echoFired')!;
    expect(beat.startMs + ECHO_AGAIN.skull).toBeGreaterThan(fired.atMs + ECHO_BURST_MS + SKULL.shatter); // his purple skull never pops up over a mask
    const ctx = { echoOwner: (id: string) => (id === beat.id ? { uid: 'u0', cardId: GRIM_ID } : undefined), statGain: (_u: string, _z: string, _a: number, _h: number, by: unknown) => from.push(by), selfGain: (uid: string, cardId: string) => { from.push([uid, cardId]); return true; } } as unknown as PresenterContext;
    for (const d of t.consequenceDeliveries) if (d.beatId === beat.id && d.consequence.kind === 'statsChanged') CONSEQUENCE_PRESENTERS.statsChanged({ consequence: d.consequence.payload as never, beat, ctx });
    expect(from).toEqual([['u0', GRIM_ID], { uid: 'u0', cardId: GRIM_ID }]);
    expect(t.beats.find((b) => b.id === beat.parentBeatId)!.completionMs).toBeGreaterThanOrEqual(beat.deliveryMs + SKULL_READ_MS);
  });
  it('…the mask rises as the ring closes, and the gains join that one', () => {
    card(0); card(1);
    echoSkull('u0');
    expect(askSkull('u0', null, 'u1')).toBeCloseTo(ECHO_BURST_MS + SKULL.hit, 0);
    run(480); // Sylus stirs
    echoSkullAgain('u0', undefined, ECHO_AGAIN.payout);
    run(ECHO_AGAIN.payout);
    expect(askSkull('u0', null, 'u1')!).toBeLessThanOrEqual(SKULL.hit + 40);
    run(SKULL.end + 60);
    expect(fx.sounds).toEqual([true, true]);
  });
});
