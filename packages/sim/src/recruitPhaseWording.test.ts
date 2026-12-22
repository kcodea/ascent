/**
 * R-TEXT-RECRUIT-PHASE-01 (owner 2026-11-17, renamed 2026-12-21): text that means the shopping part of the turn says "Shop phase";
 * "the Shop" means only the offer row. Pins the texts the sweep corrected so a later edit cannot quietly revert them.
 */
import { describe, expect, it } from 'vitest';
import { CARD_INDEX, EPIC_RUNES, RUNES } from '@game/content';
import { ANCIENT_PAIRINGS } from './ancients';

const runeText = (name: string): string => [...RUNES, ...EPIC_RUNES].find((r) => r.name === name)!.text;
const cardByName = (name: string) => Object.values(CARD_INDEX).find((c) => c?.name === name)!;
/** Phase phrasings the sweep removed. "in the Shop" alone is legitimate (the offer row), so it is checked per text. */
const PHASE_AS_SHOP = /\bshop or combat\b|\bshop and combat\b|\bshop turns?\b/i;

describe('Shop-phase wording (R-TEXT-RECRUIT-PHASE-01)', () => {
  it('the runes that meant the phase say "Shop phase"', () => {
    for (const name of ['Last Rites', 'Crowded Crypt', 'Gravedigger', 'Open Grave']) {
      const t = runeText(name);
      expect(t, name).toMatch(/Shop phase/);
      expect(t, name).not.toMatch(/in the \**Shop\b(?! phase)/);
    }
  });
  it('the cards that meant the phase say "Shop phase", plain and Gilded', () => {
    for (const name of ['Pack Leader', 'Archmagus Guel']) {
      const c = cardByName(name);
      for (const t of [c.text ?? '', c.goldenText ?? '']) {
        expect(t, name).toMatch(/Shop phase/);
        expect(t, name).not.toMatch(PHASE_AS_SHOP);
        expect(t, name).not.toMatch(/in the \**Shop\b(?! phase)/);
      }
    }
  });
  it('the Soren and Auctioneer Fortune pairings say "Shop phase" or nothing about the Shop', () => {
    for (const t of [ANCIENT_PAIRINGS.soren!.fortune!.offerText, ANCIENT_PAIRINGS.soren!.fortune!.powerText,
      ANCIENT_PAIRINGS.myra!.fortune!.offerText, ANCIENT_PAIRINGS.myra!.fortune!.powerText]) {
      expect(t).not.toMatch(/in the Shop\b(?! phase)/);
    }
    expect(ANCIENT_PAIRINGS.myra!.fortune!.offerText).toMatch(/in the Shop phase/);
  });
  it('the offer-row meaning keeps "in the Shop"', () => {
    expect(cardByName('Contract Butcher').text).toMatch(/minions in the Shop/);
    expect(runeText('Gravedigger')).not.toMatch(PHASE_AS_SHOP);
  });
  it('no card, rune or pairing still says "Recruit phase"', () => {
    const texts = [...Object.values(CARD_INDEX).flatMap((c) => [c.text, c.goldenText]), ...[...RUNES, ...EPIC_RUNES].map((r) => r.text),
      ...Object.values(ANCIENT_PAIRINGS).flatMap((h) => Object.values(h ?? {}).flatMap((p) => [p?.offerText, p?.powerText]))];
    expect(texts.length).toBeGreaterThan(1000);
    expect(texts.filter((t) => /recruit phase/i.test(t ?? ''))).toEqual([]);
  });
});
