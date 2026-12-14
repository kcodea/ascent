// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { initJump } from './jump';

describe('the section links under the top scene', () => {
  let fire: Record<string, (current: boolean) => void>;
  let gone: (gone: boolean) => void;
  const link = (id: string): HTMLAnchorElement => document.querySelector(`a[href="#${id}"]`)!;

  beforeEach(() => {
    document.body.innerHTML =
      '<nav data-jump><ul class="jump__list"><li><a href="#one">One</a></li><li><a href="#two">Two</a></li><li><a href="#gone">Gone</a></li><li><a href="#two" data-jump-plain>Plain</a></li></ul></nav>' +
      '<header id="top"></header><section id="one"></section><section id="two"></section>';
    fire = {};
    initJump(document, { track: (section, onChange) => (fire[section.id] = onChange), away: (_top, onChange) => (gone = onChange) });
  });

  it('marks no link current until a section is in view', () => {
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(0);
  });

  it('marks the link of the section in view, and only that one', () => {
    fire.one!(true);
    expect(link('one').getAttribute('aria-current')).toBe('true');
    fire.two!(true);
    expect(link('two').getAttribute('aria-current')).toBe('true');
    expect(link('one').hasAttribute('aria-current')).toBe(false);
  });

  it('clears the mark when its section leaves view', () => {
    fire.two!(true);
    fire.two!(false);
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(0);
  });

  it('skips a plain link and a link whose section is missing', () => {
    expect(Object.keys(fire)).toEqual(['one', 'two']);
  });

  it('is hidden while the top scene is on screen and shown once it has scrolled away', () => {
    const nav = document.querySelector('[data-jump]')!;
    expect(nav.classList.contains('is-live')).toBe(true);
    expect(nav.classList.contains('is-shown')).toBe(false);
    gone(true);
    expect(nav.classList.contains('is-shown')).toBe(true);
    gone(false);
    expect(nav.classList.contains('is-shown')).toBe(false);
  });

  it('does nothing on a page without the row', () => {
    document.body.innerHTML = '<section id="one"></section>';
    expect(() => initJump(document, { track: () => {}, away: () => {} })).not.toThrow();
  });
});
