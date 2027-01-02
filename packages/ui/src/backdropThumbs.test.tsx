// @vitest-environment jsdom
/**
 * Settings Board backdrop hover preview (owner 2026-10-30: "when hovering each background option in the settings, can you
 * have a little thumbnail preview of the background?"). Every backdrop has a thumbnail on disk; the open list shows the
 * hovered option's thumbnail beside it, else the chosen one's.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { BACKDROP_IDS, backdropThumbUrl } from './backdrop';
import { PhSelect } from './partyHome/kit';
import { mount, type Mounted } from './renderedText.mount';

let ui: Mounted | null = null;
afterEach(() => { ui?.unmount(); ui = null; });

describe('backdrop thumbnails', () => {
  it('every backdrop has its thumbnail on disk', () => {
    for (const id of BACKDROP_IDS) {
      const file = resolve(__dirname, '../../../apps/web/public', backdropThumbUrl(id).slice(1));
      expect(existsSync(file), id).toBe(true);
    }
  });

  it('the open list shows the chosen option\'s preview, then the highlighted one\'s', () => {
    const options = [
      { value: 'castle', label: 'Castle', preview: '/backdrop-thumb-castle.webp' },
      { value: 'koiPond', label: 'Koi Pond', preview: '/backdrop-thumb-koiPond.webp' },
    ];
    ui = mount(<PhSelect label="Board backdrop" value="castle" options={options} onChange={() => {}} />);
    expect(document.querySelector('.phk-selpreview')).toBeNull(); // closed: no preview
    act(() => { ui!.container.querySelector<HTMLButtonElement>('.phk-select')!.click(); });
    const img = (): string | null | undefined => document.querySelector('.phk-selpreview')?.getAttribute('src');
    expect(img()).toBe('/backdrop-thumb-castle.webp');
    act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' })); });
    expect(img()).toBe('/backdrop-thumb-koiPond.webp');
  });

  it('a select without thumbnails never shows a preview', () => {
    ui = mount(<PhSelect label="Max Frame Rate" value={60} options={[{ value: 60, label: '60' }, { value: 120, label: '120' }]} onChange={() => {}} />);
    act(() => { ui!.container.querySelector<HTMLButtonElement>('.phk-select')!.click(); });
    expect(document.querySelector('.phk-selectlist')).not.toBeNull();
    expect(document.querySelector('.phk-selpreview')).toBeNull();
  });
});
