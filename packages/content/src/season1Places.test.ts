import { describe, expect, it } from 'vitest';
import type { CardDef } from '@game/core';
import { CARD_INDEX, EPIC_RUNES, QUEST_DEFS, RUNES, SETS, activeSet, forkedCardId, gatedIn, liveSets, poolFor, rulesChainOf, rulesSetOf, runeOfferedIn, setPlaceName, type SetId } from './index';

/**
 * SEASON 1'S THREE PLACES (owner 2026-12-22, R-SEASON-01): "Make three locations that share the same cards, each with its
 * own five tribes. - and make sure runes/spells only show up if those tribes are in".
 */
const PLACES = {
  set7: { name: 'Cascades', tribes: ['beast', 'demon', 'dragon', 'dwarf', 'kobold'], minions: 202 },
  set8: { name: 'The Sunken Archive', tribes: ['beast', 'demon', 'dragon', 'kobold', 'undead'], minions: 200 },
  set9: { name: 'The Emberforge', tribes: ['demon', 'dragon', 'dwarf', 'kobold', 'undead'], minions: 200 },
} as const;
const IDS = Object.keys(PLACES) as (keyof typeof PLACES)[];
const EVERY = ['beast', 'demon', 'dragon', 'dwarf', 'kobold', 'undead', 'mech', 'spirit', 'celestial'] as const;
const NAMED: Record<(typeof EVERY)[number], RegExp> = {
  beast: /\bBeasts?\b/, demon: /\bDemons?\b|\bImps?\b/, dragon: /\bDragons?\b|\bWhelps?\b/, dwarf: /\bDwar(f|ves)\b/, kobold: /\bKobolds?\b/,
  undead: /\bUndead\b/, mech: /\bMechs?\b/, spirit: /\bSpirits?\b/, celestial: /\bCelestials?\b/,
};
/** Waiting on the owner, listed so a NEW one fails: Drakko's rune names Spirits (no place has them), and the neutral Living
 *  Echoes rune summons a Beast at The Emberforge. */
const OPEN = new Set(['rune_drakko', 'rune_living_echoes']);

const here = (id: SetId, c: { tribe: string; tribe2?: string }): boolean => {
  const t = SETS[id].tribes as readonly string[];
  return c.tribe === 'neutral' || t.includes(c.tribe) || (!!c.tribe2 && t.includes(c.tribe2));
};
/** What a def names that is not at the place: a tribe in its text or its effect data, or a card of a missing tribe. */
function missing(id: SetId, def: object): string[] {
  const gone = EVERY.filter((t) => !(SETS[id].tribes as readonly string[]).includes(t));
  const out: string[] = [];
  const skip = new Set(['id', 'name', 'tribe', 'tribe2', 'tribes', 'sets', 'art']);
  const walk = (v: unknown): void => {
    if (typeof v === 'string') {
      if ((gone as readonly string[]).includes(v)) out.push(v);
      for (const t of gone) if (NAMED[t].test(v)) out.push(`text: ${t}`);
      const c = CARD_INDEX[forkedCardId(id, v)] as CardDef | undefined;
      if (c && !here(id, c)) out.push(`card: ${c.id}`);
    } else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!skip.has(k)) walk(x);
  };
  walk(def);
  return out;
}

describe("Season 1's three places (R-SEASON-01)", () => {
  it('are the live sets, all three, and Season 0\'s Cascades is off', () => {
    for (const id of IDS) expect(SETS[id].enabled, id).toBe(true);
    expect(liveSets().map((s) => s.id)).toEqual(['set7', 'set8', 'set9']);
    expect(activeSet().id).toBe('set7');
  });

  it.each(IDS)('%s has its five tribes and the minion count on the planner', (id) => {
    expect([...SETS[id].tribes]).toEqual([...PLACES[id].tribes]);
    expect(setPlaceName(SETS[id])).toBe(PLACES[id].name);
    expect(poolFor(id).buyable).toHaveLength(PLACES[id].minions);
    expect(id.length, 'the shape the guides service, the analytics SQL and a Versus room accept').toBeLessThanOrEqual(6);
    expect(id).toMatch(/^set[0-9]{1,3}$/);
  });

  it.each(IDS)("%s holds the season's cards, less those of a tribe it lacks, in the season's order", (id) => {
    expect(poolFor(id).all.map((c) => c.id)).toEqual(poolFor('set6').all.filter((c) => here(id, c)).map((c) => c.id));
    expect(poolFor(id).spells.length).toBeGreaterThan(50);
  });

  it.each(IDS)("%s follows the season's rules: its runes, its forks, and Set 2's gates under them", (id) => {
    expect(rulesChainOf(id)).toEqual([id, 'set6', 'set2']);
    expect(rulesSetOf(id)).toBe('set2');
    expect(forkedCardId(id, 'veinstorm')).toBe('s6_veinstorm');
    const dropped = new Set(SETS[id].runes!.exclude);
    for (const r of [...RUNES, ...EPIC_RUNES]) expect(runeOfferedIn(r, id), r.id).toBe(runeOfferedIn(r, 'set6') && !dropped.has(r.id) && (!r.tribes?.length || r.tribes.some((t) => SETS[id].tribes.includes(t))));
  });

  it.each(IDS)('%s offers no card, rune or quest that names or gives a tribe it lacks', (id) => {
    const tribes = SETS[id].tribes as readonly string[];
    const bad: string[] = [];
    const look = (kind: string, d: { id: string }): void => { const m = OPEN.has(d.id) ? [] : missing(id, d); if (m.length) bad.push(`${kind} ${d.id}: ${m.join(', ')}`); };
    for (const c of poolFor(id).all) look('card', c);
    for (const r of [...RUNES, ...EPIC_RUNES]) if (!r.duos && runeOfferedIn(r, id) && (!r.tribes || r.tribes.some((t) => tribes.includes(t)))) look('rune', r);
    for (const q of QUEST_DEFS) if (!q.heroQuest && gatedIn(q.sets, id) && (q.tribe === 'neutral' || tribes.includes(q.tribe))) look('quest', q);
    expect(bad).toEqual([]);
  });
});
