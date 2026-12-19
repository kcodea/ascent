import { describe, it, expect } from 'vitest';
import { absoluteCssUrl, publicAssetCssUrl } from './floatConfig';

/** The value that goes into `--dmg-splash-img` must be ABSOLUTE, whatever the page's address — a relative
 *  url() inside a custom property is resolved against the stylesheet (assets/) by Chromium, not the page. */
describe('publicAssetCssUrl', () => {
  it('is absolute against the page under a CDN sub-path (itch)', () => {
    const v = publicAssetCssUrl('fx/damage-splash-2.png', 'https://html.itch.zone/html/123/index.html');
    expect(v).toMatch(/^url\('https:\/\/[^']+\/fx\/damage-splash-2\.png'\)$/);
    expect(v).not.toContain('/assets/');
  });
  it('is absolute under the desktop app:// scheme', () => {
    const v = publicAssetCssUrl('fx/damage-splash.png', 'app://ascent/index.html');
    expect(v).toBe("url('app://ascent/fx/damage-splash.png')");
  });
});

describe('absoluteCssUrl (R-ASSET-CSSVAR-01)', () => {
  it('makes a ./-based path absolute against the page, never under assets/', () => {
    expect(absoluteCssUrl('./frames/plates/interiors/frosted.webp', 'app://ascent/index.html'))
      .toBe("url('app://ascent/frames/plates/interiors/frosted.webp')");
    expect(absoluteCssUrl('./packs/card-plate-window.webp', 'https://html.itch.zone/html/123/index.html'))
      .toBe("url('https://html.itch.zone/html/123/packs/card-plate-window.webp')");
  });
  it('leaves an already-rooted dev path rooted at the page origin', () => {
    expect(absoluteCssUrl('/packs/card-plate-window.webp', 'http://localhost:5191/')).toBe("url('http://localhost:5191/packs/card-plate-window.webp')");
  });
});
