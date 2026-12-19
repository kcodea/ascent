/**
 * ROSSLER (owner 2026-12-03, R-HERO-ROSSLER-01..05, R-ANCROSSLER-01..06): "The Light", a turn-4
 * Choose One of two of three faces, and his six Ancients. Owner balance 2026-12-06: Handsome 4 per combat, Intelligent
 * copies the FIRST Shop spell, Charming is "when an ally is attacked, give it Ward (2 per combat)", Death 3 per combat,
 * Fortune the first 2 minions.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { CombatEvent } from '@game/core';
import {
  createRun, getHero, heroPowerText, powerDiscoverPool, reduce, ROSSLER_FACES, rosslerFaceId, rosslerPowerArtKey,
  questCombatMods, type BoardCard, type BoardSnapshot, type RunState,
} from './index';
import { applyEndOfTurn, endOfTurnRepeats, noteSpellCast } from './recruit';
import { runSpells } from './spellPool';
import { pickedRun, fight, foes, body } from './ancientProcs.testkit';
import { ancientRunRosslerGenesis, rosslerShopBonds } from './ancients';

const plain = (c: (typeof CARD_INDEX)[string]) => !!c && !c.spell && !c.ruby && !c.token && c.effects.length === 0 && c.keywords.length === 0 && !c.universalTribe;
const NEUTRALS = Object.values(CARD_INDEX).filter((c) => plain(c) && c.tribe === 'neutral' && !c.tribe2 && !c.henchman).map((c) => c.id);
const N = (i: number): string => NEUTRALS[i % NEUTRALS.length]!;
const SHOP_SPELL = Object.values(CARD_INDEX).find((c) => c.spell && !c.ruby && !c.gift && !c.token && c.tier === 1 && !c.chooseOne?.length && c.effects.every((e) => e.on === 'onPlay'))!;

/** A Rossler run on wave `wave`, recruit phase, nothing modal open. */
function at(wave: number, over: Partial<RunState> = {}, seed = 7): RunState {
  return { ...createRun(seed, 'rossler'), phase: 'recruit', wave, embers: 50, hand: [], discover: undefined, discoverQueue: [], powerOffer: undefined, pendingPowerOffer: undefined, ...over } as RunState;
}
/** Fight on wave 3 and settle: the Start of turn 4. */
function toTurn4(seed = 7): RunState {
  const s = at(3, { board: [body('a', N(0), { health: 500 })] }, seed);
  return reduce(fight(s, foes(3, 1, 1)).s, { type: 'resolveCombat' });
}
/** A Rossler run with `face` picked. */
const withFace = (face: RunState['rosslerFace'], over: Partial<RunState> = {}): RunState => at(5, { rosslerFace: face, ...over });
/** The combat uid of the player body that started as card `cardId` (combat bodies are renamed m0, m1, …). */
const uidOf = (r: { s: RunState }, cardId: string): string => (r.s.lastCombat!.initial.player as { uid: string; cardId: string }[]).find((m) => m.cardId === cardId)!.uid;
const foeSnap = (minions: BoardSnapshot['minions']): BoardSnapshot => ({ ...foes(5, 1, 1), minions } as BoardSnapshot);

describe('Rossler: the hero', () => {
  it('has 22 Armor (the owner\'s total, raised from 16 on 2026-12-07) and his power is out of Mimic, Void and Power Shifter', () => {
    const h = getHero('rossler');
    expect(h.id).toBe('rossler');
    expect(h.armor).toBe(22);
    expect(createRun(1, 'rossler').armor).toBe(22);
    expect(powerDiscoverPool('mimic')).not.toContain('rossler'); // Mimic, and Power Shifter (it reads the Mimic list)
    expect(powerDiscoverPool('void')).not.toContain('rossler');
  });
});

describe('Rossler: the turn-4 Choose One', () => {
  it('turns 1 to 3 the power does nothing and counts down', () => {
    for (const w of [1, 2, 3]) {
      const s = at(w);
      expect(s.rosslerFace).toBeUndefined();
      expect(heroPowerText(s)).toContain(`**${4 - w}** ${4 - w === 1 ? 'turn' : 'turns'} to go`);
    }
  });

  it('at the Start of turn 4 it offers exactly 2 distinct faces, deterministically per seed', () => {
    const seen = new Set<string>();
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]) {
      const a = toTurn4(seed);
      const b = toTurn4(seed);
      expect(a.wave).toBe(4);
      expect(a.powerOffer?.slot).toBe('rossler');
      const ids = a.powerOffer!.heroIds;
      expect(ids).toHaveLength(2);
      expect(new Set(ids).size).toBe(2);
      for (const id of ids) expect(ROSSLER_FACES.map(rosslerFaceId)).toContain(id);
      expect(b.powerOffer!.heroIds, 'same seed, same offer').toEqual(ids);
      seen.add(ids.slice().sort().join('+'));
    }
    expect(seen.size, 'the seeded draw reaches more than one pair').toBeGreaterThan(1);
  });

  it('the pick is permanent: no second offer, and a second pick is refused', () => {
    const s = toTurn4(3);
    const id = s.powerOffer!.heroIds[1]!;
    const picked = reduce(s, { type: 'pickPower', index: 1 });
    expect(picked.powerOffer).toBeUndefined();
    expect(rosslerFaceId(picked.rosslerFace!)).toBe(id);
    expect(reduce(picked, { type: 'pickPower', index: 0 })).toBe(picked);
    // Next turn: no new offer, same face.
    const next = reduce(fight({ ...picked, board: [body('a', N(0), { health: 500 })] }, foes(4, 1, 1)).s, { type: 'resolveCombat' });
    expect(next.wave).toBe(5);
    expect(next.powerOffer).toBeUndefined();
    expect(next.rosslerFace).toBe(picked.rosslerFace);
  });

  it("the power's art id follows the pick (default art before, the face's after)", () => {
    expect(rosslerPowerArtKey('rossler', undefined)).toBe('rossler');
    for (const f of ROSSLER_FACES) expect(rosslerPowerArtKey('rossler', f)).toBe(`rossler-${f}`);
    expect(rosslerPowerArtKey('warden', 'handsome'), 'only Rossler').toBe('warden');
    const s = toTurn4(5);
    const picked = reduce(s, { type: 'pickPower', index: 0 });
    expect(rosslerPowerArtKey(picked.heroId, picked.rosslerFace)).toBe(s.powerOffer!.heroIds[0]);
  });
});

describe('Rossler: Handsome', () => {
  /** A fight where the player's three frail bodies die to a wall, two tough ones get chipped first. */
  function handsomeFight(furyCopies = 0): { events: CombatEvent[] } {
    const s = withFace('handsome', {
      board: [body('t1', N(0), { attack: 1, health: 60 }), body('t2', N(1), { attack: 1, health: 60 }),
        ...['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'].slice(0, 5).map((u, i) => body(u, N(i + 2), { attack: 1, health: 1 }))],
      ...(furyCopies ? { questFlags: { runeFury: true }, flagCopies: { runeFury: furyCopies } } as Partial<RunState> : {}),
    });
    return { events: fight(s, foes(5, 2, 1000, 3)).events };
  }
  const heals = (ev: CombatEvent[]) => ev.filter((e): e is Extract<CombatEvent, { type: 'heal' }> => e.type === 'heal');
  const fires = (ev: CombatEvent[]) => ev.filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === 'rosslerHandsome').length;

  it('heals every damaged ally to full after each 3 friendly deaths', () => {
    const { events } = handsomeFight();
    const deaths = events.filter((e) => e.type === 'death' && e.side === 'player').length;
    expect(deaths).toBeGreaterThanOrEqual(6);
    expect(fires(events)).toBe(2);
    for (const h of heals(events)) {
      expect(h.side).toBe('player');
      for (const x of h.heals) expect(x.amount).toBeGreaterThan(0);
    }
  });

  it('each heal entry restores a living body to a positive max Health', () => {
    const h = heals(handsomeFight().events)[0];
    expect(h?.heals.every((x) => x.health > 0 && x.amount > 0)).toBe(true);
  });

  it('at most 4 fires a combat: two Avenges repeated by 2 Rune of Fury copies (6 fires owed) pay 4', () => {
    expect(fires(handsomeFight(1).events)).toBe(4);
    expect(fires(handsomeFight(2).events)).toBe(4);
  });

  it('no Handsome mod for another face or before the pick', () => {
    expect(questCombatMods(withFace('charming')).rosslerHandsome).toBeUndefined();
    expect(questCombatMods(at(3)).rosslerHandsome).toBeUndefined();
    expect(questCombatMods(withFace('handsome')).rosslerHandsome).toMatchObject({ every: 3, perCombat: 4 });
  });

  it('live text: Avenge countdown and fires left this combat', () => {
    const s = withFace('handsome');
    expect(heroPowerText(s)).toContain('(**3** more deaths)');
    expect(heroPowerText(s)).toContain('4 times per combat (**4** left this combat)');
    expect(heroPowerText(s, 0, { friendlyDeaths: 4, handsomeFires: 1 })).toContain('(**2** more deaths)');
    expect(heroPowerText(s, 0, { friendlyDeaths: 4, handsomeFires: 1 })).toContain('(**3** left this combat)');
    expect(heroPowerText(s, 0, { friendlyDeaths: 12, handsomeFires: 4 })).toContain('(**0** left this combat)');
  });
});

describe('Rossler: Intelligent', () => {
  it('End of Turn: a copy of the FIRST Shop spell cast this turn', () => {
    const s = withFace('intelligent', { board: [body('a', N(0))], firstShopSpellThisTurnId: SHOP_SPELL.id, lastSpellThisTurnId: SHOP_SPELL.id });
    expect(heroPowerText(s)).toContain(`Now: **${SHOP_SPELL.name}**`);
    applyEndOfTurn(s);
    expect(s.hand.map((c) => c.cardId)).toEqual([SHOP_SPELL.id]);
  });

  it('casting Shop spells records the FIRST one only (a later cast never replaces it)', () => {
    const s = withFace('intelligent', { board: [body('a', N(0))] });
    const [first, second] = runSpells(s).filter((c) => !c.ruby && !c.gift && !c.token);
    expect(first && second && first.id !== second.id).toBe(true);
    noteSpellCast(s, first!);
    noteSpellCast(s, second!);
    expect(s.firstShopSpellThisTurnId).toBe(first!.id);
    expect(heroPowerText(s)).toContain(`Now: **${first!.name}**`);
  });

  it('nothing cast this turn gives nothing', () => {
    const none = withFace('intelligent', { board: [body('a', N(0))] });
    expect(heroPowerText(none)).toContain('None cast yet this turn.');
    applyEndOfTurn(none);
    expect(none.hand).toHaveLength(0);
  });

  it('repeats with the End-of-Turn multiplier (Chrono Staff)', () => {
    const s = withFace('intelligent', { board: [body('a', N(0))], firstShopSpellThisTurnId: SHOP_SPELL.id, extraEotThisTurn: true });
    expect(endOfTurnRepeats(s)).toBe(2);
    applyEndOfTurn(s);
    expect(s.hand.filter((c) => c.cardId === SHOP_SPELL.id)).toHaveLength(2);
  });

  it('a full hand gets nothing', () => {
    const hand: BoardCard[] = Array.from({ length: 10 }, (_, i) => body(`h${i}`, N(i)));
    const s = withFace('intelligent', { hand, firstShopSpellThisTurnId: SHOP_SPELL.id });
    applyEndOfTurn(s);
    expect(s.hand).toHaveLength(10);
  });
});

describe('Rossler: Charming', () => {
  type Ev = CombatEvent;
  const isShield = (e: Ev): e is Extract<Ev, { type: 'shieldUp' }> => e.type === 'shieldUp';
  const charmFires = (ev: Ev[]) => ev.filter((e) => e.type === 'questTrigger' && e.side === 'player' && e.flag === 'rosslerCharming').length;
  /** Each enemy swing at a player body: its index in the log and its target. */
  const foeSwings = (ev: Ev[], mine: Set<string>) => ev.flatMap((e, i) => (e.type === 'attack' && mine.has(e.defender) ? [{ i, target: e.defender }] : []));
  const charmingFight = (n = 4) => {
    const r = fight(withFace('charming', { board: Array.from({ length: n }, (_, i) => body(`c${i}`, N(i), { attack: 1, health: 400 })) }), foes(5, 3, 400, 3));
    const mine = new Set((r.s.lastCombat!.initial.player as { uid: string }[]).map((m) => m.uid));
    return { ...r, mine };
  };

  it('no Ward at Start of Combat any more: nothing is Warded before the first swing', () => {
    const { events } = charmingFight();
    const firstAttack = events.findIndex((e) => e.type === 'attack');
    expect(events.slice(0, firstAttack).filter(isShield)).toHaveLength(0);
  });

  it('an attacked ally gains Ward before the hit lands, twice per combat', () => {
    const { events, mine } = charmingFight();
    const swings = foeSwings(events, mine);
    expect(swings.length).toBeGreaterThan(2);
    // The first enemy swing at an un-Warded ally: the Ward lands right after the swing winds up, on that ally, before any damage.
    const first = swings[0]!;
    const next = events.slice(first.i + 1);
    const ward = next.findIndex((e) => isShield(e) && e.target === first.target);
    const hit = next.findIndex((e) => e.type === 'dmg' && (e as { target?: string }).target === first.target);
    expect(ward).toBeGreaterThanOrEqual(0);
    expect(hit === -1 || ward < hit).toBe(true);
    expect(charmFires(events)).toBe(2);
  });

  it('enemy swings (not ours) trigger it, and the foe side never gets it', () => {
    const { events } = charmingFight();
    expect(events.filter((e) => e.type === 'questTrigger' && e.side === 'enemy' && e.flag === 'rosslerCharming')).toHaveLength(0);
  });

  it('live text and the mod: 2 left, counting down per Ward', () => {
    const s = withFace('charming');
    expect(questCombatMods(s).rosslerCharming).toMatchObject({ perCombat: 2, flag: 'rosslerCharming' });
    expect(heroPowerText(s)).toContain('When a friendly minion is attacked, give it **Ward**. Twice per combat (**2** left this combat).');
    expect(heroPowerText(s, 0, { charmingFires: 1 })).toContain('(**1** left this combat)');
    expect(questCombatMods(withFace('handsome')).rosslerCharming).toBeUndefined();
  });
});

describe("Rossler's Ancients", () => {
  it('DEATH: enemy deaths give their Attack to a friendly minion, 3 times per combat; no enemy deaths, nothing', () => {
    const s = pickedRun('rossler', 'death', { board: [body('a', N(0), { attack: 5, health: 500 })] });
    const r = fight(s, foeSnap([0, 1, 2, 3, 4].map(() => ({ cardId: 'sandbag', attack: 1, health: 1, keywords: [] })) as BoardSnapshot['minions']));
    const gifts = r.events.filter((e) => e.type === 'buff' && e.target === uidOf(r, N(0)) && (e as { source?: string }).source === 'Ancient of Death');
    expect(gifts.length).toBe(3);
    const none = fight(s, foes(5, 1, 100000)).events.filter((e) => e.type === 'buff' && (e as { source?: string }).source === 'Ancient of Death');
    expect(none).toHaveLength(0);
  });

  it('FORTUNE: the first 2 minions bought each turn each give a Shop spell of their tier; the 3rd nothing; hand full, nothing', () => {
    const s = pickedRun('rossler', 'fortune', { board: [], shop: [{ uid: 's0', cardId: N(0) }, { uid: 's1', cardId: N(1) }, { uid: 's2', cardId: N(2) }] as RunState['shop'] });
    expect(heroPowerText(s)).toContain('(**2** left this turn)');
    const a = reduce(s, { type: 'buy', uid: 's0' });
    const spells = a.hand.filter((c) => CARD_INDEX[c.cardId]?.spell);
    expect(spells).toHaveLength(1);
    expect(CARD_INDEX[spells[0]!.cardId]!.tier).toBeLessThanOrEqual(CARD_INDEX[N(0)]!.tier);
    expect(heroPowerText(a)).toContain('(**1** left this turn)');
    const b = reduce(a, { type: 'buy', uid: 's1' });
    expect(b.hand.filter((c) => CARD_INDEX[c.cardId]?.spell)).toHaveLength(2);
    expect(heroPowerText(b)).toContain('Used this turn.');
    const b3 = reduce(b, { type: 'buy', uid: 's2' });
    expect(b3.hand.filter((c) => CARD_INDEX[c.cardId]?.spell)).toHaveLength(2);
    const full = pickedRun('rossler', 'fortune', { board: [], hand: Array.from({ length: 10 }, (_, i) => body(`h${i}`, N(i))), shop: [{ uid: 's0', cardId: N(0) }] as RunState['shop'] });
    const c = reduce(full, { type: 'buy', uid: 's0' });
    expect(c.hand.filter((x) => CARD_INDEX[x.cardId]?.spell)).toHaveLength(0);
  });

  it('WAR: the left-most minion takes no retaliation on its first 2 attacks', () => {
    const s = pickedRun('rossler', 'war', { board: [body('a', N(0), { attack: 1, health: 50 })] });
    const r = fight(s, foes(5, 5, 1000));
    const immune = r.events.filter((e) => e.type === 'attack' && e.attacker === uidOf(r, N(0)) && (e as { immune?: boolean }).immune);
    expect(immune).toHaveLength(2);
    // empty board: nothing, no crash
    expect(() => fight(pickedRun('rossler', 'war', { board: [] }))).not.toThrow();
  });

  it('GENESIS: End of Turn, an exact copy of the highest-Health Shop minion (Shop buffs kept); hand full, nothing', () => {
    const s = pickedRun('rossler', 'genesis', { board: [], shop: [{ uid: 's0', cardId: N(0) }, { uid: 's1', cardId: N(1), atk: 3, hp: 40, keywords: ['T'] }] as RunState['shop'] });
    ancientRunRosslerGenesis(s);
    expect(s.hand).toHaveLength(1);
    const c = s.hand[0]!;
    expect(c.cardId).toBe(N(1));
    expect(c.health).toBeGreaterThanOrEqual(CARD_INDEX[N(1)]!.health + 40);
    expect(c.keywords).toContain('T');
    const full = pickedRun('rossler', 'genesis', { hand: Array.from({ length: 10 }, (_, i) => body(`h${i}`, N(i))), shop: [{ uid: 's0', cardId: N(0) }] as RunState['shop'] });
    ancientRunRosslerGenesis(full);
    expect(full.hand).toHaveLength(10);
  });

  it('TIME: End of Turn effects fire one more time, ADDED to Chronos', () => {
    const s = pickedRun('rossler', 'time', { board: [] });
    expect(endOfTurnRepeats(s)).toBe(2);
    const chronos = CARD_INDEX['chronos'];
    if (chronos) {
      const withChronos = pickedRun('rossler', 'time', { board: [body('ch', 'chronos')] });
      const without = { ...withChronos, ancients: undefined, ancientsEnabled: false } as RunState;
      expect(endOfTurnRepeats(withChronos)).toBe(endOfTurnRepeats(without) + 1);
    }
    // Intelligent under Time: two copies.
    const both = pickedRun('rossler', 'time', { board: [body('a', N(0))], rosslerFace: 'intelligent', firstShopSpellThisTurnId: SHOP_SPELL.id });
    applyEndOfTurn(both);
    expect(both.hand.filter((c) => c.cardId === SHOP_SPELL.id)).toHaveLength(2);
  });

  it('BONDS: Start of Combat destroys the lowest-Health minion and gives its stats to 2 others; a lone minion is spared', () => {
    const s = pickedRun('rossler', 'bonds', { board: [body('a', N(0), { attack: 2, health: 50 }), body('low', N(1), { attack: 4, health: 3 }), body('c', N(2), { attack: 2, health: 40 })] });
    const r = fight(s, foes(5, 0, 1000));
    const firstAttack = r.events.findIndex((e) => e.type === 'attack');
    const soc = r.events.slice(0, firstAttack);
    expect(soc.some((e) => e.type === 'death' && e.target === uidOf(r, N(1)))).toBe(true);
    const gains = soc.filter((e) => e.type === 'buff' && (e as { source?: string }).source === 'Ancient of Bonds');
    expect(gains.map((e) => (e as { target: string }).target).sort()).toEqual([uidOf(r, N(0)), uidOf(r, N(2))].sort());
    for (const g of gains) expect(g).toMatchObject({ attack: 4, health: 3 });
    const lone = fight(pickedRun('rossler', 'bonds', { board: [body('solo', N(0), { health: 5 })] }), foes(5, 0, 1000)).events;
    expect(lone.slice(0, lone.findIndex((e) => e.type === 'attack')).some((e) => e.type === 'death')).toBe(false);
    // Shop half (Combat Prowess): permanent.
    const shop = pickedRun('rossler', 'bonds', { board: [body('a', N(0), { attack: 2, health: 50 }), body('low', N(1), { attack: 4, health: 3 }), body('c', N(2), { attack: 2, health: 40 })] });
    rosslerShopBonds(shop);
    expect(shop.board.map((m) => m.uid).sort()).toEqual(['a', 'c']);
    expect(shop.board.find((m) => m.uid === 'a')!.attack).toBe(6);
  });

  it('every pairing is written', () => {
    for (const id of ['death', 'fortune', 'war', 'genesis', 'time', 'bonds'] as const) {
      const s = pickedRun('rossler', id);
      expect(heroPowerText(s)).not.toContain('{');
    }
  });
});

describe('Rossler: determinism', () => {
  it('a Handsome fight replays identically from the same seed', () => {
    const s = withFace('handsome', { board: [body('t1', N(0), { attack: 1, health: 60 }), ...[0, 1, 2, 3].map((i) => body(`f${i}`, N(i + 1), { attack: 1, health: 1 }))] });
    const a = fight(s, foes(5, 2, 1000, 3)).events;
    const b = fight(s, foes(5, 2, 1000, 3)).events;
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
