// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initReels } from './reel';

describe('a sideways-scrolling row', () => {
  let track: HTMLElement;
  let prev: HTMLButtonElement;
  let next: HTMLButtonElement;
  let scrollBy: ReturnType<typeof vi.fn>;

  /** jsdom lays nothing out, so the row's sizes are given by hand: 1000 wide showing 400 at a time. */
  const size = (scrollLeft: number): void => {
    Object.defineProperty(track, 'scrollWidth', { value: 1000, configurable: true });
    Object.defineProperty(track, 'clientWidth', { value: 400, configurable: true });
    Object.defineProperty(track, 'scrollLeft', { value: scrollLeft, configurable: true });
  };

  beforeEach(() => {
    document.body.innerHTML =
      '<div data-reel><button data-reel-prev></button><ul data-reel-track><li></li></ul><button data-reel-next></button></div>';
    track = document.querySelector('[data-reel-track]')!;
    prev = document.querySelector('[data-reel-prev]')!;
    next = document.querySelector('[data-reel-next]')!;
    scrollBy = vi.fn();
    track.scrollBy = scrollBy as unknown as typeof track.scrollBy;
    size(0);
  });

  it('starts with the back arrow off and the forward arrow on', () => {
    initReels(document, { reducedMotion: false });
    expect(prev.disabled).toBe(true);
    expect(next.disabled).toBe(false);
  });

  it('an arrow moves the row most of a page, smoothly, and the other way for the back arrow', () => {
    initReels(document, { reducedMotion: false });
    next.click();
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 320, behavior: 'smooth' });
    size(320);
    track.dispatchEvent(new Event('scroll'));
    expect(prev.disabled).toBe(false);
    prev.click();
    expect(scrollBy).toHaveBeenLastCalledWith({ left: -320, behavior: 'smooth' });
  });

  it('turns the forward arrow off at the end', () => {
    initReels(document, { reducedMotion: false });
    size(600);
    track.dispatchEvent(new Event('scroll'));
    expect(next.disabled).toBe(true);
    expect(prev.disabled).toBe(false);
  });

  it('with reduced motion the row jumps instead of gliding', () => {
    initReels(document, { reducedMotion: true });
    next.click();
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 320, behavior: 'auto' });
  });
});
