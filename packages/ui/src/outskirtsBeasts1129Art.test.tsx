// @vitest-environment jsdom
/**
 * THE OUTSKIRTS BEASTS have no art yet (owner 2026-11-29: do not wire or guess any). A card with no art file must
 * fail soft: the real `Card` mounts and shows the tribe placeholder sprite in the art window instead of an image,
 * with its stat badges. When a master is wired the placeholder assertion here is the one to delete.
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

describe('a card with no art renders a placeholder, never a crash', () => {
  it.each(IDS)('%s', (id) => {
    const def = CARD_INDEX[id]!;
    expect(artFor(id), 'no art is wired for this batch').toBeUndefined();
    const view: CardView = {
      name: def.name, cardId: id, tribe: def.tribe, attack: def.attack, health: def.health, keywords: def.keywords,
      text: liveCardText(id, base).text, tier: def.tier, baseAttack: def.attack, baseHealth: def.health,
    };
    m.render(<Card card={view} uid={`t-${id}`} />);
    const art = m.container.querySelector('.archbox .art')!;
    expect(art, 'the art window exists').toBeTruthy();
    expect(art.querySelector('img.artimg'), 'no broken image').toBeNull();
    expect(art.querySelector('canvas'), 'the tribe placeholder sprite').toBeTruthy();
    expect(badgeValuesOf(m.container), 'the stat badges still draw').toEqual({ attack: String(def.attack), health: String(def.health) });
  });

  it('the four Equipment and the rune have no art either, and resolve to undefined (the slot and the forge draw their own fallback)', () => {
    for (const id of ['treat_bag', 'leash', 'culling_knife', 'call_of_the_wild']) expect(equipmentArtFor(id), id).toBeUndefined();
    expect(runeArt('rune_griffs_nest')).toBeUndefined();
  });
});
