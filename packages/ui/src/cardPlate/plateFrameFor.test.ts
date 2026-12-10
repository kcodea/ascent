import { describe, expect, it } from 'vitest';
import { CARD_PLATE_LOOKS, plateFrameFor, plateLookUrls } from './cardPlateLook';

/** R-PROG-PLATE-SUITS-01: the Playing Card plate deals one of four suit frames per card. */
describe('a plate with several frames deals one per card', () => {
  const look = CARD_PLATE_LOOKS.plate_playing_card!;

  it('ships four frames, the base first, and preloads all of them', () => {
    expect(look.frames).toHaveLength(4);
    expect(look.frames![0]).toBe(look.frame);
    expect(new Set(look.frames).size).toBe(4);
    for (const f of look.frames!) expect(plateLookUrls(look)).toContain(f);
  });

  it('a card keeps its frame: the same key always deals the same suit', () => {
    for (const key of ['c12', 'c13', 'dm_agent']) expect(plateFrameFor(look, key)).toBe(plateFrameFor(look, key));
  });

  it('every suit turns up across a run of card uids, none of them rare', () => {
    const seen = new Map<string, number>();
    for (let i = 0; i < 400; i++) { const f = plateFrameFor(look, `c${i}`)!; seen.set(f, (seen.get(f) ?? 0) + 1); }
    expect(seen.size).toBe(4);
    for (const n of seen.values()) expect(n).toBeGreaterThan(60);
  });

  it('a one-frame plate is unchanged', () => {
    const galaxy = CARD_PLATE_LOOKS.plate_galaxy!;
    expect(galaxy.frames).toBeUndefined();
    expect(plateFrameFor(galaxy, 'c1')).toBe(galaxy.frame);
  });
});
