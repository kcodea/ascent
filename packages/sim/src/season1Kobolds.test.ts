/**
 * SEASON 1 KOBOLDS (set 6, owner planner board 2026-12-21). Every changed Kobold is a fork (`s6_<base>`) and the season
 * adds Harry, Danny, David, Theo and Soulminer. One block per card, through the real reducer / `simulate` in every phase
 * the card works in, plus the pool: `poolFor('set6')` holds the forks and the new cards and never their bases.
 */
import { describe, expect, it } from 'vitest';
import { combatSide, makeRng, simulate, type BoardMinion, type CardDef, type CombatEvent } from '@game/core';
import { CARD_INDEX, poolFor } from '@game/content';
import { createRun, reduce, type Action, type BoardCard, type RunState } from './index';
import { applyEndOfTurn, fireShopDamaged, mintRubies } from './recruit';
import { settleMinionQuests } from './minionQuest';

const SET = 'set6';
const card = (id: string, uid: string, over: Partial<BoardCard> = {}): BoardCard => {
  const c = CARD_INDEX[id]!;
  return { uid, cardId: id, tribe: c.tribe, attack: c.attack, health: c.health, keywords: [...c.keywords], golden: false, ...over } as BoardCard;
};
const run = (board: BoardCard[], hand: BoardCard[] = [], over: Partial<RunState> = {}): RunState =>
  ({ ...createRun(11, 'warden', 'ascent', undefined, SET), phase: 'recruit', embers: 60, tier: 6, discover: undefined, discoverQueue: undefined, board, hand, ...over } as RunState);
const act = (s: RunState, a: Action): RunState => reduce(s, a);
const at = (s: RunState, uid: string): BoardCard => [...s.board, ...s.hand].find((c) => c.uid === uid)!;
const play = (s: RunState, uid: string, targetUid?: string): RunState => act(s, { type: 'play', uid, toIndex: s.board.length, ...(targetUid ? { targetUid } : {}) } as Action);
const ruby = (s: RunState, uid: string, targetUid: string): RunState => act(s, { type: 'play', uid, targetUid } as Action);
const rubiesOn = (c: BoardCard): number => (c.buffs ?? []).filter((b) => b.source === 'Ruby').reduce((n, b) => n + (b.count ?? 1), 0);
const rubyStats = (c: BoardCard) =>
  (c.buffs ?? []).filter((b) => b.source === 'Ruby').reduce((t, b) => ({ attack: t.attack + b.attack, health: t.health + b.health }), { attack: 0, health: 0 });
const rubyCard = (uid: string): BoardCard => ({ ...card('ruby', uid), attack: 1, health: 1 });
const discovers = (s: RunState): number => (s.discover ? 1 : 0) + (s.discoverQueue?.length ?? 0);
const NO_RUBY_IDS = Object.values(CARD_INDEX)
  .filter((c) => !c.spell && !c.universalTribe && c.tribe !== 'kobold' && c.tribe2 !== 'kobold' && c.tier <= 3 && c.effects.length === 0 && !c.ruby && !c.quest && !c.keywords.length)
  .map((c) => c.id);
let fillerN = 0;
const BOUNCER = Object.values(CARD_INDEX).find((c) => c.effects.some((e) => e.do === 'rubyPlayedBounce') && c.text.includes('bounces **once**'))!.id;
const FILLER = (uid: string): BoardCard => card(NO_RUBY_IDS[fillerN++ % NO_RUBY_IDS.length]!, uid);

const FORKS: Record<string, { tier: number; attack: number; health: number; tribe2?: string; name: string }> = {
  k_gemline: { tier: 4, attack: 4, health: 6, name: 'Gemling' },
  k3_runespark: { tier: 6, attack: 5, health: 8, tribe2: 'dragon', name: 'Livewire' },
  k_chipwick: { tier: 1, attack: 3, health: 1, name: 'Prospector' },
  k_rookieminer: { tier: 1, attack: 2, health: 3, name: 'Rookie' },
};
const NEW: Record<string, { tier: number; attack: number; health: number; tribe2?: string; name: string; keywords: string[] }> = {
  s6_k_harry: { tier: 2, attack: 4, health: 1, name: 'Harry', keywords: ['DS', 'R'] },
  s6_k_danny: { tier: 5, attack: 7, health: 7, name: 'Danny', keywords: [] },
  s6_k_david: { tier: 5, attack: 6, health: 8, name: 'David', keywords: [] },
  s6_k_theo: { tier: 6, attack: 4, health: 12, tribe2: 'beast', name: 'Theo', keywords: [] },
  s6_k_soulminer: { tier: 3, attack: 1, health: 1, name: 'Soulminer', keywords: [] },
};

describe('Season 1 Kobolds: the pool', () => {
  it('poolFor(set6) holds every fork and new card, and none of the forked bases', () => {
    const ids = new Set(poolFor(SET).all.map((c) => c.id));
    const buyable = new Set(poolFor(SET).buyable.map((c) => c.id));
    for (const b of Object.keys(FORKS)) {
      expect(ids.has(`s6_${b}`), `fork of ${b}`).toBe(true);
      expect(ids.has(b), `base ${b} excluded`).toBe(false);
    }
    for (const id of Object.keys(NEW)) expect(buyable.has(id), `${id} is drawable`).toBe(true);
    expect(ids.has('k3_kaura'), 'Kaura is imported untouched').toBe(true);
  });
  it('the bases are untouched', () => {
    expect(CARD_INDEX['k3_runespark']!.tier).toBe(5);
    expect(CARD_INDEX['k3_runespark']!.tribe2).toBeUndefined();
    expect(CARD_INDEX['k_chipwick']!.effects[0]!.params).toEqual({ count: 1 });
    expect(CARD_INDEX['k_rookieminer']!.quest!.goal).toMatchObject({ count: 6 });
    expect(CARD_INDEX['k_gemline']!.effects.some((e) => e.do === 'battlecryGrantSpell')).toBe(true);
  });
  it('the season numbers, and no em dash, "--", Oath or climb in any text', () => {
    for (const [b, w] of Object.entries(FORKS)) {
      const d = CARD_INDEX[`s6_${b}`]!;
      expect([d.name, d.tier, d.attack, d.health, d.tribe, d.tribe2], b).toEqual([w.name, w.tier, w.attack, w.health, 'kobold', w.tribe2]);
    }
    for (const [id, w] of Object.entries(NEW)) {
      const d = CARD_INDEX[id]!;
      expect([d.name, d.tier, d.attack, d.health, d.tribe, d.tribe2, d.keywords], id).toEqual([w.name, w.tier, w.attack, w.health, 'kobold', w.tribe2, w.keywords]);
    }
    for (const id of [...Object.keys(FORKS).map((b) => `s6_${b}`), ...Object.keys(NEW)]) {
      const d = CARD_INDEX[id]!;
      for (const t of [d.text, d.goldenText ?? '']) expect(/—|--|Oath|climb/.test(t), `${id}: ${t}`).toBe(false);
    }
  });
});

// ── Shop ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('Gemling (fork): End of Turn, give your Rubies +1/+1 and cast Veinstorm', () => {
  const eot = (golden: boolean) => {
    const s = run([card('s6_k_gemline', 'g', { golden }), FILLER('a')]);
    const before = { ...(s.rubyBonus ?? { attack: 0, health: 0 }) };
    applyEndOfTurn(s);
    return { s, before };
  };
  it('your Rubies +1/+1, no Ruby Transfer', () => {
    const { s, before } = eot(false);
    expect(s.rubyBonus).toEqual({ attack: before.attack + 1, health: before.health + 1 });
    expect(s.hand.some((c) => c.cardId === 'rubytransfer')).toBe(false);
  });
  it('Gilded: +2/+2', () => {
    const { s, before } = eot(true);
    expect(s.rubyBonus).toEqual({ attack: before.attack + 2, health: before.health + 2 });
  });
  it('still casts Veinstorm (the Ruby improve lands first)', () => {
    const d = CARD_INDEX['s6_k_gemline']!;
    expect(d.effects.map((e) => e.do)).toEqual(['rubyStatGain', 'castSpell']);
    expect(d.effects[1]!.params).toEqual({ spellId: 'veinstorm', times: 1 });
    const s = run([card('s6_k_gemline', 'g'), FILLER('a')]);
    const n = s.spellsCast;
    applyEndOfTurn(s);
    expect(s.spellsCast, 'Veinstorm was cast').toBeGreaterThan(n);
  });
});

describe('Livewire (fork): a Shop spell casts a Ruby on this and 2 other random minions, any type', () => {
  it('non-Kobolds are picked', () => {
    let s = run([card('s6_k3_runespark', 'lw'), FILLER('a'), FILLER('b')], [card('sharedspirit', 'sp')]);
    s = act(s, { type: 'play', uid: 'sp' } as Action);
    expect(rubiesOn(at(s, 'lw')), 'one on itself').toBe(1);
    expect([rubiesOn(at(s, 'a')), rubiesOn(at(s, 'b'))], 'one on each non-Kobold').toEqual([1, 1]);
  });
});

describe('Prospector (fork): Shout, get 2 Rubies', () => {
  it('2 Rubies; Gilded 4', () => {
    expect(play(run([], [card('s6_k_chipwick', 'p')]), 'p').hand.filter((c) => c.cardId === 'ruby')).toHaveLength(2);
    expect(play(run([], [card('s6_k_chipwick', 'p', { golden: true })]), 'p').hand.filter((c) => c.cardId === 'ruby')).toHaveLength(4);
  });
});

describe('Rookie (fork): 2/3, Quest get 6 Rubies, Discover a Tier 2 or 3 Kobold (owner 2026-12-24)', () => {
  const armed = (progress: number, golden = false) => card('s6_k_rookieminer', 'q', { minionQuestOwner: 'q', minionQuestProgress: progress, golden });
  it('the goal is 6; 5 Rubies is not enough, the 6th pays', () => {
    expect(CARD_INDEX['s6_k_rookieminer']!.quest).toEqual({ goal: { kind: 'rubies', count: 6 }, reward: { kind: 'discover', tier: 3, minTier: 2, tribe: 'kobold' } });
    const s = run([armed(0)]);
    mintRubies(s, 5);
    expect(at(s, 'q').minionQuestProgress).toBe(5);
    settleMinionQuests(s, { shop: true, tripleReward: () => {} });
    expect(discovers(s)).toBe(0);
    mintRubies(s, 1);
    settleMinionQuests(s, { shop: true, tripleReward: () => {} });
    expect(discovers(s)).toBe(1);
    for (const id of s.discover!) expect([[2, 3].includes(CARD_INDEX[id]!.tier), [CARD_INDEX[id]!.tribe, CARD_INDEX[id]!.tribe2].includes('kobold') || !!CARD_INDEX[id]!.universalTribe], id).toEqual([true, true]);
  });
  it('the offers come from Tier 2 and Tier 3, and nothing else', () => {
    const tiers = new Set<number>();
    for (let seed = 1; seed <= 40; seed++) {
      const s = { ...run([armed(5)]), rngCursor: seed * 7919 };
      mintRubies(s, 1);
      settleMinionQuests(s, { shop: true, tripleReward: () => {} });
      for (const id of s.discover!) tiers.add(CARD_INDEX[id]!.tier);
    }
    expect([...tiers].sort()).toEqual([2, 3]);
  });
  it('a Prospector fork played beside it counts 2', () => {
    const s = play(run([armed(0)], [card('s6_k_chipwick', 'p')]), 'p');
    expect(at(s, 'q').minionQuestProgress).toBe(2);
  });
  it('Gilded: two Discovers', () => {
    const s = run([armed(5, true)]);
    mintRubies(s, 1);
    settleMinionQuests(s, { shop: true, tripleReward: () => {} });
    expect(discovers(s)).toBe(2);
  });
});

describe('Danny: Rubies cast on this cast an additional time', () => {
  it('a Ruby from hand lands twice on Danny, once on anyone else', () => {
    let s = run([card('s6_k_danny', 'd'), FILLER('a')], [rubyCard('r1'), rubyCard('r2')]);
    s = ruby(s, 'r1', 'd');
    expect(rubiesOn(at(s, 'd'))).toBe(2);
    expect(rubyStats(at(s, 'd'))).toEqual({ attack: 2, health: 2 });
    s = ruby(s, 'r2', 'a');
    expect(rubiesOn(at(s, 'a'))).toBe(1);
  });
  it('Gilded: 2 additional times', () => {
    const s = ruby(run([card('s6_k_danny', 'd', { golden: true })], [rubyCard('r1')]), 'r1', 'd');
    expect(rubiesOn(at(s, 'd'))).toBe(3);
  });
  it('each cast on Danny counts as a cast for everything that counts them (R-RUBY-EXTRA-CAST-COUNTS-01)', () => {
    const start = (golden = false) => run([card('s6_k_danny', 'd', { golden }), card('k_gemgorge', 'g'), card('forsakenweaver', 'f'), FILLER('a')], [rubyCard('r1'), rubyCard('r2')], { shop: [] });
    let s = ruby(start(), 'r1', 'd');
    expect([s.rubyCasts, at(s, 'g').rubyCastTick]).toEqual([2, 2]);
    const twice = s.undeadAttackBonus + (s.undeadBuyAtk ?? 0);
    s = ruby(s, 'r2', 'a');
    expect([s.rubyCasts, at(s, 'g').rubyCastTick]).toEqual([3, 3]);
    expect(twice, 'Forsaken Mage hears both casts').toBe(2 * (s.undeadAttackBonus + (s.undeadBuyAtk ?? 0) - twice));
    const g = ruby(start(true), 'r1', 'd');
    expect([g.rubyCasts, at(g, 'g').rubyCastTick]).toEqual([3, 3]);
  });
  it('Rubies a minion casts in the Shop count for Cavern Fiend, once each; a bounce never does (R-RUBY-CAST-SHOP-TALLY-01)', () => {
    // Livewire: a Shop spell casts a Ruby on itself and 2 others. 1 spell + 3 Rubies = 4.
    let s = run([card('s6_k3_runespark', 'lw'), FILLER('a'), card('k_gemgorge', 'g')], [card('sharedspirit', 'sp')], { shop: [] });
    s = act(s, { type: 'play', uid: 'sp' } as Action);
    expect(at(s, 'g').rubyCastTick).toBe(4);
    // Assembler (End of Turn: 2 Rubies on your other Kobolds): 2 on Danny cast twice each, 2 on the Fiend = 6.
    const eot = run([card('k_assembler', 'as'), card('s6_k_danny', 'd'), card('k_gemgorge', 'g')], [], { shop: [] });
    applyEndOfTurn(eot);
    expect(at(eot, 'g').rubyCastTick).toBe(6);
    // Reflektion bounces a hand Ruby: 1 cast, not 2.
    const b = ruby(run([card(BOUNCER, 'r'), card('k_gemgorge', 'g')], [rubyCard('r1')], { shop: [] }), 'r1', 'r');
    expect(rubiesOn(at(b, 'g'))).toBe(1);
    expect(at(b, 'g').rubyCastTick).toBe(1);
  });
  it('two casts on Danny finish Cavern Fiend\'s three', () => {
    const fed = card('k_gemgorge', 'g', { rubyCastTick: 1 });
    const s0 = run([card('s6_k_danny', 'd'), fed], [rubyCard('r1')]);
    const before = s0.shop.filter((o) => !CARD_INDEX[o.cardId]!.spell && !CARD_INDEX[o.cardId]!.ruby).length;
    expect(before).toBeGreaterThan(0);
    const s = ruby(s0, 'r1', 'd');
    expect(at(s, 'g').attack).toBeGreaterThan(fed.attack);
  });
  it('a card-cast Ruby (Livewire) doubles on Danny too', () => {
    let s = run([card('s6_k3_runespark', 'lw'), card('s6_k_danny', 'd')], [card('sharedspirit', 'sp')]);
    s = act(s, { type: 'play', uid: 'sp' } as Action);
    expect(rubiesOn(at(s, 'd'))).toBe(2);
    expect(rubiesOn(at(s, 'lw'))).toBe(1);
  });
});

describe('Soulminer: Shout, cast 2 Rubies on a friendly minion, and transfer Rubies from adjacent minions to it', () => {
  const rubied = (uid: string, n: number): BoardCard => ({ ...FILLER(uid), buffs: [{ source: 'Ruby', attack: n, health: n, count: n }] } as BoardCard);
  /** Play Soulminer from hand at the end, then aim it. */
  const aim = (s: RunState): RunState => act(play(s, 'sm'), { type: 'battlecryTarget', targetUid: 'aim' } as Action);
  const per = (s: RunState) => ({ attack: 1 + (s.rubyBonus?.attack ?? 0), health: 1 + (s.rubyBonus?.health ?? 0) });
  it('2 Rubies on the picked minion, then every Ruby buff on ITS neighbours moves onto it', () => {
    // Board: far(5) x(3) aim y(2), Soulminer lands at the end, away from the pick.
    const s = aim(run([rubied('far', 5), rubied('x', 3), FILLER('aim'), rubied('y', 2)], [card('s6_k_soulminer', 'sm')]));
    const r = per(s);
    expect(rubyStats(at(s, 'aim'))).toEqual({ attack: 2 * r.attack + 5, health: 2 * r.health + 5 });
    expect([rubyStats(at(s, 'x')).attack, rubyStats(at(s, 'y')).attack], 'both neighbours lost theirs').toEqual([0, 0]);
    expect(rubyStats(at(s, 'far')), 'a minion that is not adjacent keeps its Rubies').toEqual({ attack: 5, health: 5 });
    expect(rubyStats(at(s, 'sm')), 'Soulminer takes none').toEqual({ attack: 0, health: 0 });
  });
  it('waits for a pick, and never takes itself', () => {
    const open = play(run([FILLER('aim')], [card('s6_k_soulminer', 'sm')]), 'sm');
    expect(open.pendingTarget, 'the aim is open').toBeTruthy();
    expect(rubiesOn(at(open, 'aim')), 'nothing cast yet').toBe(0);
    const alone = play(run([], [card('s6_k_soulminer', 'sm')]), 'sm');
    expect(alone.pendingTarget, 'nothing to aim at').toBeFalsy();
    expect(rubiesOn(at(alone, 'sm')), 'alone, it does nothing').toBe(0);
  });
  it('Gilded: 4 Rubies, the same transfer', () => {
    const s = aim(run([FILLER('aim'), rubied('y', 2)], [card('s6_k_soulminer', 'sm', { golden: true })]));
    const r = per(s);
    expect(rubyStats(at(s, 'aim'))).toEqual({ attack: 4 * r.attack + 2, health: 4 * r.health + 2 });
  });
});

describe('Theo (Shop): a friendly minion takes damage, a Ruby on it and on Theo', () => {
  it('a landed Shop hit casts a Ruby on the victim and on Theo', () => {
    const s = run([card('s6_k_theo', 't'), FILLER('a')]);
    fireShopDamaged(s, at(s, 'a'), 1);
    expect([rubiesOn(at(s, 'a')), rubiesOn(at(s, 't'))]).toEqual([1, 1]);
    fireShopDamaged(s, at(s, 'a'), 0);
    expect(rubiesOn(at(s, 'a')), 'a 0-damage hit is not damage').toBe(1);
  });
});

// ── Combat ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const bm = (id: string, over: Partial<BoardMinion> = {}): BoardMinion =>
  ({ cardId: id, attack: CARD_INDEX[id]!.attack, health: CARD_INDEX[id]!.health, keywords: [...CARD_INDEX[id]!.keywords], ...over } as unknown as BoardMinion);
const fight = (mine: BoardMinion[], foes: BoardMinion[], seed = 3, cards: Record<string, CardDef> = CARD_INDEX) =>
  simulate(mine, foes, makeRng(seed), cards, combatSide({ tier: 6 }), combatSide({ tier: 6 }));
type Buff = Extract<CombatEvent, { type: 'buff' }>;
const rubyBuffs = (evs: readonly CombatEvent[]): Buff[] => evs.filter((e): e is Buff => e.type === 'buff' && !!e.ruby && !e.bounce);

describe('Harry (combat): Ward, Rise, Echo cast a Ruby on a friendly minion', () => {
  it('each death casts a Ruby on another friendly minion, never itself', () => {
    const out = fight([bm('s6_k_harry'), bm('sandbag', { attack: 0, health: 500 })], [bm('sandbag', { attack: 5, health: 500 })]);
    const harry = out.initial.player[0]!.uid;
    const wall = out.initial.player[1]!.uid;
    const deaths = out.events.filter((e) => e.type === 'death' && (e as { target: string }).target === harry).length;
    expect(deaths, 'it dies, rises and dies again').toBe(2);
    const rubies = rubyBuffs(out.events).filter((e) => e.target === wall);
    expect(rubies.length, 'one Ruby per Echo').toBe(2);
  });
});

describe('Danny (combat): a combat Ruby cast on Danny lands twice', () => {
  it('Blazer\'s Rally Ruby is twice the size on Danny', () => {
    const out = fight([bm('k_blazer', { health: 400 }), bm('s6_k_danny', { health: 400 }), bm('sandbag', { attack: 0, health: 400 })], [bm('sandbag', { attack: 1, health: 900 })]);
    const [b, d, w] = out.initial.player.map((m) => m.uid);
    const first = (t: string) => rubyBuffs(out.events).find((e) => e.target === t)!;
    expect(first(w!), 'a Ruby on the wall').toBeTruthy();
    expect(first(d!).attack).toBe(2 * first(w!).attack);
    expect(first(d!).health).toBe(2 * first(w!).health);
    expect(first(b!).attack).toBe(first(w!).attack);
  });
});

describe('David (combat): Avenge (4), get a Facetwright', () => {
  it('4 friendly deaths hand over a Facetwright; Gilded 2', () => {
    const fodder = () => Array.from({ length: 4 }, () => bm('sandbag', { attack: 0, health: 1 }));
    const got = (golden: boolean) => {
      const out = fight([bm('s6_k_david', { health: 900, golden }), ...fodder()], [bm('sandbag', { attack: 3, health: 900 })]);
      return (out.playerHandGrants ?? []).filter((id) => id === 'facetwright').length;
    };
    expect(got(false)).toBe(1);
    expect(got(true)).toBe(2);
  });
});

describe('Theo (combat): a friendly minion takes damage, a permanent Ruby on it and on Theo', () => {
  it('the hurt minion and Theo each take a Ruby that carries back', () => {
    const out = fight([bm('s6_k_theo', { sourceUid: 't', attack: 0, health: 900 }), bm('sandbag', { sourceUid: 'w', attack: 0, health: 900 })], [bm('sandbag', { attack: 1, health: 900 })], 5);
    const [t, w] = out.initial.player.map((m) => m.uid);
    const rubies = rubyBuffs(out.events);
    const onWall = rubies.filter((e) => e.target === w).length;
    const onTheo = rubies.filter((e) => e.target === t).length;
    expect(onWall + onTheo).toBeGreaterThan(0);
    // Every hit adds one to Theo and one to the victim: Theo's count = all hits; the wall's = hits on the wall.
    expect(onTheo).toBeGreaterThanOrEqual(onWall);
    const kept = (out.playerPermaBuffs ?? []).filter((p) => p.ruby);
    expect(kept.length, 'permanent: the Rubies carry back').toBeGreaterThan(0);
  });
  it('an enemy Theo works the same (symmetry)', () => {
    const out = fight([bm('sandbag', { attack: 1, health: 900 })], [bm('s6_k_theo', { attack: 0, health: 900 })], 5);
    const t = out.initial.enemy[0]!.uid;
    expect(rubyBuffs(out.events).filter((e) => e.target === t).length).toBeGreaterThan(0);
  });
});

describe('Soulminer (combat): a replayed Shout casts its Rubies on another friendly minion', () => {
  it('Deathsayer re-fires its Shout: 2 Rubies land on a friend, never on Soulminer', () => {
    const out = fight([bm('s6_k_soulminer', { health: 900 }), bm('deathsayer', { health: 900 })], [bm('sandbag', { attack: 0, health: 900 })]);
    const [sm, ds] = out.initial.player.map((m) => m.uid);
    const first = rubyBuffs(out.events).find((ev) => ev.target === ds);
    expect(first, 'the Rubies landed on the only other minion').toBeTruthy();
    expect(first!.attack).toBe(2);
    expect(rubyBuffs(out.events).some((ev) => ev.target === sm), 'never itself (R-TARGET-03)').toBe(false);
  });
});
