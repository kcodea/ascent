import { describe, expect, it } from 'vitest';
import { createRun, reduce, ROSSLER_FACES, rosslerFaceId, rosslerPowerArtKey, type RunState } from '@game/sim';
import { heroPowerArt } from '../art';
import { powerCardView, powerOfferCards, powerOfferSource } from './powerOffer';

/**
 * ROSSLER's turn-4 Choose One (owner 2026-12-03, R-HERO-ROSSLER-01) rides the hero-power Discover: each option is one of
 * his faces, wearing that face's own art and name. The power art is his default (RosslerHP) before the pick and the
 * picked face's after ("use RosslerHP for the general art, then the pick replaces the art based on the selection").
 */
describe("Rossler's Choose One and power art", () => {
  it('every face and the default power art are wired', () => {
    expect(heroPowerArt('rossler')).toBeTruthy();
    for (const f of ROSSLER_FACES) expect(heroPowerArt(rosslerFaceId(f)), f).toBeTruthy();
    expect(heroPowerArt(rosslerFaceId('handsome'))).not.toBe(heroPowerArt('rossler'));
  });

  it('each offered face is a card with its own name, art and live text', () => {
    const v = powerCardView('rossler-charming');
    expect(v.name).toBe('Charming');
    expect(v.artUrl).toBe(heroPowerArt('rossler-charming'));
    expect(v.text).toContain('Ward');
    expect(v.heroPowerOf).toBe('Rossler');
    expect(powerOfferSource('rossler')).toContain('Choose One');
  });

  it('the live offer previews each face as it will read once picked', () => {
    const s = { ...createRun(4, 'rossler'), phase: 'recruit', wave: 4, powerOffer: { heroIds: ['rossler-handsome', 'rossler-intelligent'], slot: 'rossler' } } as RunState;
    const cards = powerOfferCards(s);
    expect(cards.map((c) => c.name)).toEqual(['Handsome', 'Intelligent']);
    expect(cards[0]!.text).toContain('Avenge (3)');
    expect(cards[1]!.text).toContain('None cast yet this turn.');
  });

  it("the power's art key follows the pick", () => {
    const s = { ...createRun(4, 'rossler'), phase: 'recruit', wave: 4, powerOffer: { heroIds: ['rossler-intelligent', 'rossler-charming'], slot: 'rossler' } } as RunState;
    expect(heroPowerArt(rosslerPowerArtKey(s.heroId, s.rosslerFace))).toBe(heroPowerArt('rossler'));
    const picked = reduce(s, { type: 'pickPower', index: 1 });
    expect(picked.rosslerFace).toBe('charming');
    expect(heroPowerArt(rosslerPowerArtKey(picked.heroId, picked.rosslerFace))).toBe(heroPowerArt('rossler-charming'));
  });
});
