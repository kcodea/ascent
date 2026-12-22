/**
 * R-S6-FORK-BASE-01: a Season 1 fork (`s6_<base>`) keeps everything the presentation keyed on its base card's id. Each
 * case below was a check against the SHIPPED id only, so the fork silently lost it.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { CARD_INDEX, EPIC_RUNES, RUNES, badgeIdsForCombatFlag } from '@game/content';
import type { CombatEvent, Keyword, MinionSnapshot } from '@game/core';
import type { RunState } from '@game/sim';
import { isGrim } from './grimSkull/skullTiming';
import { DAWNCLAW_ID, WRAP, isDawnclaw } from './dawnclawWrap/wrapTiming';
import { linkDeliveryMs, type ShoutLink } from './choreo/shoutChain';
import { bindingFor, resetBindings, setBinding } from './choreo/bindings';
import { COMBAT_SPECIAL_CARDS as SC, newCombatScan, scanCombat } from './announcerCombat';
import { runeTally } from './runeTally';
import { relatedCardIds } from './cardRefs';
import { buildClipIndex } from './audio/clipIndex';
import { artVariantKey, runeArt } from './art';
import { castFxTravels } from './fx/spellCastFx';
import { isGrowth } from './growthSeeds/seedDraw';
import { playsRubyAim } from './rubyAim';

beforeEach(() => resetBindings());

describe('the forks under test exist', () => {
  it('each base and its fork are real cards', () => {
    for (const id of ['grim', 'b2_dawnclaw', 'dw_chef', 'brood', 'kennel']) {
      expect(CARD_INDEX[id], id).toBeDefined();
      expect(CARD_INDEX[`s6_${id}`], `s6_${id}`).toBeDefined();
    }
  });
});

describe('Grim skull and Dawnclaw wrap', () => {
  it('the skull and wrap checks accept the fork and nothing else', () => {
    expect([isGrim('grim'), isGrim('s6_grim'), isGrim('s6_kennel'), isGrim(undefined)]).toEqual([true, true, false, false]);
    expect([isDawnclaw(DAWNCLAW_ID), isDawnclaw('s6_b2_dawnclaw'), isDawnclaw('b2_dawnclawx')]).toEqual([true, true, false]);
  });
  it("the fork's Shout chain link is paced by the wrap, like its base", () => {
    const link = (fromCardId: string) => ({ fromCardId, fromUid: 'd' }) as unknown as ShoutLink;
    expect(linkDeliveryMs(link('s6_b2_dawnclaw'))).toBe(WRAP.hit);
    expect(linkDeliveryMs(link('s6_b2_dawnclaw'))).toBe(linkDeliveryMs(link(DAWNCLAW_ID)));
  });
});

describe('FX bindings fall through to the base row', () => {
  it("a fork with no row of its own plays its base card's binding", () => {
    const base = bindingFor('grim', 'minionPlayed');
    expect(base, 'grim has a committed minionPlayed binding').not.toBeNull();
    expect(bindingFor('s6_grim', 'minionPlayed')).toEqual(base);
    expect(bindingFor('s6_kennel', 'buffWave')).toEqual(bindingFor('kennel', 'buffWave'));
  });
  it("the fork's own row wins, a tombstone included, and never edits the base", () => {
    const base = bindingFor('grim', 'minionPlayed');
    setBinding('s6_grim', 'minionPlayed', null);
    expect(bindingFor('s6_grim', 'minionPlayed')).toBeNull();
    expect(bindingFor('grim', 'minionPlayed')).toEqual(base);
  });
});

describe('announcers', () => {
  const snap = (uid: string, cardId: string, keywords: Keyword[] = []): MinionSnapshot =>
    ({ uid, cardId, name: uid, tribe: 'beast', attack: 2, health: 2, keywords }) as MinionSnapshot;
  it("the fork's Echo payout calls the Grim special", () => {
    const initial = { player: [snap('p1', 'x'), snap('g', 's6_grim')], enemy: [snap('e1', 'x')] };
    const ev = { type: 'buff', target: 'p1', attack: 3, health: 3, source: 'g', key: 'factory:deathrattleBuffTribe:onDeath', srcCard: 's6_grim' } as CombatEvent;
    expect(scanCombat(newCombatScan(initial), [ev], 1)).toEqual(['grimPayout']);
    expect(SC.grim).toBe('grim');
  });
});

describe('Rune of the Chef tally', () => {
  it("counts the fork's banked grant", () => {
    const run = {
      questFlags: { runeChef: true },
      board: [{ uid: 'c', cardId: 's6_dw_chef', chefGranted: 5 }, { uid: 'd', cardId: 'dw_chef', chefGranted: 2 }],
    } as unknown as RunState;
    expect(runeTally(run, 'rune_chef')).toBe('+7/+7');
  });
});

describe('related cards', () => {
  it('the fork names what its base names', () => {
    expect(relatedCardIds('s6_brood')).toEqual(relatedCardIds('brood'));
    expect(relatedCardIds('s6_brood')).toContain('impscrap');
  });
});

describe('audio clip index', () => {
  it("a fork decodes its base card's clips with its own", () => {
    const idx = buildClipIndex({}, { kinds: {}, cards: {} }, [], ['cards/grim', 'cards/grim.death', 'fx/skull', 'cards/s6_grim'], [], {}, { grim: ['fx/skull'] });
    expect([...idx.forCard('s6_grim')].sort()).toEqual(['cards/grim', 'cards/grim.death', 'cards/s6_grim', 'fx/skull']);
    expect([...idx.forCard('grim')].sort()).toEqual(['cards/grim', 'cards/grim.death', 'fx/skull']);
  });
});

describe('Growth, Ruby Transfer and the rune badges', () => {
  it("the Growth fork throws Growth's seeds, and its number waits for them", () => {
    expect([isGrowth('growth'), isGrowth('s6_growth'), isGrowth('s6_mend'), isGrowth(undefined)]).toEqual([true, true, false, false]);
    expect(castFxTravels('s6_growth')).toBe(true);
    // The timing sites live inside two components, so hold them to the helper by source.
    for (const f of ['Recruit.tsx', 'useCombatReplay.ts']) {
      expect(readFileSync(new URL(f, import.meta.url), 'utf8'), f).not.toMatch(/[=!]==\s*'growth'/);
    }
  });
  it('the Ruby Transfer fork draws the Ruby aim line, and Veinstorm still does not', () => {
    const aim = (id: string) => playsRubyAim(CARD_INDEX[id]);
    expect([aim('rubytransfer'), aim('s6_rubytransfer'), aim('s6_veinstorm'), aim('s6_mend')]).toEqual([true, true, false, false]);
  });
  it("a fork wearing its base card's picture keeps that picture's framing; one with its own picture does not", () => {
    expect([artVariantKey('s6_brood'), artVariantKey('brood'), artVariantKey('s6_k_harry')]).toEqual(['brood', 'brood', 's6_k_harry']);
  });
  it("every rune fork has art (Menagerie its own, the rest their base rune's), and Attacking Gems pulses the fork's badge in combat", () => {
    const forks = [...RUNES, ...EPIC_RUNES].filter((r) => r.id.startsWith('s6_'));
    expect(forks).toHaveLength(33); // 6 -> 33 on 2026-12-21: the second planner pass (19 more forks, 8 new runes)
    // Three Undead runes are still waiting for a picture (docs/season-1.md); their base rune has none either.
    const waiting = ['rune_grave_tithe', 'rune_night_watch', 'rune_requiem'];
    for (const r of forks) {
      const base = r.id.slice(3);
      if (waiting.includes(base)) expect(runeArt(r.id), r.id).toBe(runeArt(base));
      else expect(runeArt(r.id), r.id).toBeDefined();
    }
    expect(runeArt('s6_rune_menagerie_set2')).not.toBe(runeArt('rune_menagerie_set2'));
    expect(runeArt('s6_rune_attacking_gems')).toBe(runeArt('rune_attacking_gems'));
    expect(badgeIdsForCombatFlag('runeAttackingGems')).toContain('s6_rune_attacking_gems');
  });
});
