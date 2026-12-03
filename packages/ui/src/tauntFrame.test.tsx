// @vitest-environment jsdom
/**
 * THE TAUNT SHIELD (owner 2026-12-01): the built silver / gilded shield with the minion's tribe gems
 * (`tauntFrameFile`). Spec: docs/superpowers/specs/2026-12-01-card-frames-tier-shields-design.md.
 *
 * Runs in its own file because a failed shield load flips a module-level flag for the rest of the session, as the
 * oval's does: every later Taunt card in the same module would render without its frame.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { mount, type Mounted } from './renderedText.mount';
import { Card, type CardView } from './Card';

const view = (over: Partial<CardView> = {}): CardView => ({
  name: 'Test', cardId: 'ce3_seer', tribe: 'beast', attack: 2, health: 2, keywords: ['T'], text: '', tier: 3, baseAttack: 2, baseHealth: 2, ...over,
} as CardView);

let m: Mounted | null = null;
afterEach(() => { m?.unmount(); m = null; });

describe('the Taunt shield', () => {
  it("wears its tribe's built shield, gilded when golden", () => {
    m = mount(<Card card={view()} />);
    const img = m.container.querySelector('img.tframe-img:not(.cshadow)')!;
    expect(img.getAttribute('src')).toContain('frames/taunt/silver-beast.webp');
    expect(m.container.querySelector('.cinner')).not.toBeNull();
    m.unmount();
    m = mount(<Card card={view({ golden: true, tribe: 'dragon' })} />);
    expect(m.container.querySelector('img.tframe-img:not(.cshadow)')!.getAttribute('src')).toContain('frames/taunt/gilded-dragon.webp');
  });

  // Review Focus 3: a shield that fails to load leaves the art, with no frame and no fallback drawing. LAST in the
  // file: it flips the session-wide flag.
  it('a Taunt card whose shield fails to load still shows its art, with no frame and no fallback drawing', () => {
    m = mount(<Card card={view()} />);
    const img = m.container.querySelector('img.tframe-img:not(.cshadow)')!;
    act(() => { img.dispatchEvent(new Event('error')); });
    expect(m.container.querySelector('.tframe')).toBeNull();
    expect(m.container.querySelector('svg.tframe')).toBeNull();
    expect(m.container.querySelector('.art')).not.toBeNull();
  });
});
