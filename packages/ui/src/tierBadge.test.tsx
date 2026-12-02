// @vitest-environment jsdom
/**
 * THE TIER BADGE (owner 2026-12-01): one numbered shield per card, silver or gold, in place of the old steel plaque,
 * its stars and the Tier 7 halo. Spec: docs/superpowers/specs/2026-12-01-card-frames-tier-shields-design.md.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import { Card, type CardView } from './Card';

const view = (over: Partial<CardView> = {}): CardView => ({
  name: 'Test', cardId: 'ce3_seer', tribe: 'neutral', attack: 2, health: 2, keywords: [], text: '', tier: 3, baseAttack: 2, baseHealth: 2, ...over,
} as CardView);

let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; });
const badges = (sel: string): Element[] => [...m!.container.querySelectorAll(sel)];

describe('the tier badge', () => {
  it('shows one shield for the tier', () => {
    m = mount(<Card card={view()} />);
    const imgs = badges('img.tierbadge');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]!.className).toContain('tiershield');
    expect(imgs[0]!.getAttribute('src')).toContain('frames/tier/silver-3.webp');
    expect(imgs[0]!.getAttribute('data-tier')).toBe('3');
    expect(badges('.tierglow, .tierplate, .tierstars')).toHaveLength(0);
  });

  it('a Gilded card wears the gold shield', () => {
    m = mount(<Card card={view({ golden: true, tier: 7 })} />);
    expect(badges('img.tiershield')[0]!.getAttribute('src')).toContain('frames/tier/gilded-7.webp');
  });

  it('a card with no tier has no badge', () => {
    m = mount(<Card card={view({ tier: undefined })} />);
    expect(badges('.tierbadge')).toHaveLength(0);
  });

  it('a tier outside 1 to 7 keeps the text pill', () => {
    m = mount(<Card card={view({ tier: 9 })} />);
    expect(badges('img.tierbadge')).toHaveLength(0);
    expect(badges('span.tierbadge')[0]!.textContent).toBe('Tier 9');
  });

  // LAST: a failed load flips a module-level flag so the missing image is not re-requested by every card.
  it('falls back to the text pill when the image fails to load', () => {
    m = mount(<Card card={view()} />);
    act(() => { badges('img.tiershield')[0]!.dispatchEvent(new Event('error')); });
    expect(badges('img.tierbadge')).toHaveLength(0);
    expect(badges('span.tierbadge')[0]!.textContent).toBe('Tier 3');
  });
});
