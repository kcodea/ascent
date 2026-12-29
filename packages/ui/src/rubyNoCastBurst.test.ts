import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { CARD_INDEX } from '@game/content';
import { onlyRubies, rubyStats } from './rubyGain';

/**
 * A Ruby cast plays no generic spell-cast burst (`spell-sparks`): its gem landing (`ruby-gem-apply`) is its cast
 * effect (owner 2026-11-10: "the spell burst effect from targeting a unit with a shop spell is casting on playing
 * ruby spells, can we remove it for all ruby target spells"). Pinned at the cast presenter, which every Ruby
 * (Ruby, Warding, Golden, Splintered, Ripple, Dark) reaches through the same `'cast'` action.
 */
describe('a Ruby cast plays no spell-cast burst', () => {
  it('the cast presenter returns early for a Ruby before any spell-cast FX', () => {
    const src = readFileSync(new URL('./Recruit.tsx', import.meta.url), 'utf8');
    const at = src.indexOf("case 'cast': {");
    expect(at).toBeGreaterThan(-1);
    const body = src.slice(at, at + 1400);
    const guard = body.indexOf('if (CARD_INDEX[a.cardId]?.ruby) return;');
    expect(guard, 'the Ruby guard is missing from the cast presenter').toBeGreaterThan(-1);
    expect(guard).toBeLessThan(body.indexOf('fireSpellCastFx'));
  });

  it('every Ruby the player can cast is flagged `ruby`', () => {
    for (const id of ['warding-ruby']) expect(CARD_INDEX[id]?.ruby, id).toBe(true);
    const rubies = Object.values(CARD_INDEX).filter((d) => d.ruby);
    expect(rubies.length).toBeGreaterThanOrEqual(6);
  });
});

describe('a Ruby is not a self-buff: no gold ring (R-RUBY-FX-01)', () => {
  const card = (attack: number, health: number, ruby: [number, number], own: [number, number] = [0, 0]) => {
    const buffs = [{ source: 'Ruby', attack: ruby[0], health: ruby[1] }, { source: 'Rosey', attack: own[0], health: own[1] }];
    return { a: attack, h: health, r: rubyStats({ buffs }) };
  };
  it('stats that all came from Rubies are not the minion\'s own', () => {
    expect(onlyRubies(card(2, 3, [0, 0]), card(3, 4, [1, 1]))).toBe(true);
    expect(onlyRubies(card(3, 4, [1, 1]), card(7, 8, [5, 5]))).toBe(true); // a second one, and a stronger one
  });
  it('a minion that buffs itself still is, on its own or on top of a Ruby', () => {
    expect(onlyRubies(card(3, 4, [1, 1]), card(5, 5, [1, 1], [2, 1]))).toBe(false);
    expect(onlyRubies(card(2, 2, [0, 0]), card(5, 4, [1, 1], [2, 1]))).toBe(false);
  });
  it('the self-buff cue asks', () => {
    expect(readFileSync(new URL('./Recruit.tsx', import.meta.url), 'utf8')).toContain('const burstable = newly.filter((u) => !rubied(u) &&');
  });
});
