// @vitest-environment jsdom
/**
 * THE CASCADES BEASTS shipped ahead of their art (owner 2026-11-29) and were wired 2026-11-30 (owner: "wire art for
 * the cascades minions"). Each now mounts in the real `Card` with its illustration in the art window, not the tribe
 * placeholder sprite, and keeps its stat badges. Their four Equipment have icons too. The one Beast rune, Griff's
 * Nest, still has no emblem, so it resolves to undefined and the forge draws its own fallback.
 */
import { afterAll, describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import { Card, type CardView } from './Card';
import { artFor, equipmentArtFor, runeArt } from './art';
import { liveCardText } from './instView';
import { badgeValuesOf, mount } from './renderedText.mount';

const IDS = ['b2_cluck', 'b2_warcolt', 'b2_fetch', 'b2_packmother', 'b2_hibernator', 'b2_houndmaster', 'b2_packelder', 'b2_beastmaster', 'b2_silverback', 'b2_bloodmoon', 'b2_griff', 'b2_kong'];
const base = { tier: 6, golden: false, spellBonus: 0, spellBonusH: 0, frontToBackBonus: 0, spellsThisTurn: 0, spellsCast: 0, deathrattlesTriggered: 0, undeadBuyAtk: 0, soulsmanGold: 0 };

const m = mount(null);
afterAll(() => m.unmount());

describe('the Cascades Beasts render their wired art', () => {
  it.each(IDS)('%s', (id) => {
    const def = CARD_INDEX[id]!;
    expect(artFor(id), 'art is wired for this card').toBeTruthy();
    const view: CardView = {
      name: def.name, cardId: id, tribe: def.tribe, attack: def.attack, health: def.health, keywords: def.keywords,
      text: liveCardText(id, base).text, tier: def.tier, baseAttack: def.attack, baseHealth: def.health,
    };
    m.render(<Card card={view} uid={`t-${id}`} />);
    const art = m.container.querySelector('.archbox .art')!;
    expect(art, 'the art window exists').toBeTruthy();
    expect(art.querySelector('img.artimg'), 'the illustration').toBeTruthy();
    expect(badgeValuesOf(m.container), 'the stat badges still draw').toEqual({ attack: String(def.attack), health: String(def.health) });
  });

  it('the four Equipment have icons; the rune has no emblem yet and resolves to undefined', () => {
    for (const id of ['treat_bag', 'leash', 'culling_knife', 'call_of_the_wild']) expect(equipmentArtFor(id), id).toBeTruthy();
    expect(runeArt('rune_griffs_nest')).toBeUndefined();
  });
});
