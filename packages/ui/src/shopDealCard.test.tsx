// @vitest-environment jsdom
/** Shop deal: Card `dealIndex` (class + stagger var, mount pop suppressed, not frozen) and the thud's mix category. */
import { afterEach, describe, expect, it } from 'vitest';
import { CARD_INDEX } from '@game/content';
import type { BoardCard } from '@game/sim';
import { Card, type CardView } from './Card';
import { instView } from './instView';
import { mount } from './renderedText.mount';
import { DEFAULT_AUDIO_CONFIG } from './audio/config';

const m = mount(<div />);
afterEach(() => { m.render(<div />); });

const def = CARD_INDEX['dm_shepherd']!;
const view = (): CardView => {
  const c = { uid: 'd1', cardId: def.id, tribe: def.tribe, attack: def.attack, health: def.health, keywords: [...def.keywords], golden: false } as BoardCard;
  return instView(c, 1, undefined, 0, 0, 0, 0, 0, 0, 0, 1, 0, undefined, undefined, { onBoard: true });
};
const root = (): HTMLElement => m.container.querySelector<HTMLElement>('.card')!;

describe('Card dealIndex', () => {
  it('a numeric dealIndex adds `deal` + --deal-i and suppresses the mount pop', () => {
    m.render(<Card card={view()} dealIndex={2} />);
    expect(root().classList.contains('deal')).toBe(true);
    expect(root().classList.contains('popin')).toBe(false);
    expect(root().style.getPropertyValue('--deal-i')).toBe('2');
  });

  it('dealIndex 0 still counts as a deal', () => {
    m.render(<Card card={view()} dealIndex={0} />);
    expect(root().classList.contains('deal')).toBe(true);
    expect(root().classList.contains('popin')).toBe(false);
  });

  it('clearing dealIndex drops the class (not frozen at mount) and the var', () => {
    m.render(<Card card={view()} dealIndex={2} />);
    m.render(<Card card={view()} dealIndex={undefined} />);
    expect(root().classList.contains('deal')).toBe(false);
    expect(root().style.getPropertyValue('--deal-i')).toBe('');
  });

  it('without dealIndex the mount pop is unchanged', () => {
    m.render(<Card card={view()} />);
    expect(root().classList.contains('deal')).toBe(false);
    expect(root().classList.contains('popin')).toBe(true);
  });
});

describe('shopdeal mix category', () => {
  it('is on the ui bus at 0.08', () => {
    expect(DEFAULT_AUDIO_CONFIG.categories['shopdeal']).toEqual({ bus: 'ui', gain: 0.08 });
  });
});
