import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import { initAncients, initRunes } from './ancients';
import { initCaptures } from './captures';
import { initJump } from './jump';
import { initModes } from './modes';
import { initPacks } from './packs';
import { initParallax } from './parallax';
import { applyPlatform, detectPlatform } from './platform';
import { initReels } from './reel';

/** Calls onVisible once, the first time el is within 200px of the viewport (at once if there is no observer). */
function observe(el: Element, onVisible: () => void): void {
  if (typeof IntersectionObserver === 'undefined') {
    onVisible();
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.unobserve(el);
      onVisible();
    },
    { rootMargin: '200px' },
  );
  io.observe(el);
}

/** Reports whether el is on screen, now and on every change (always on screen if there is no observer). */
function watch(el: Element, onChange: (visible: boolean) => void): void {
  if (typeof IntersectionObserver === 'undefined') {
    onChange(true);
    return;
  }
  new IntersectionObserver((entries) => onChange(entries.some((e) => e.isIntersecting)), { threshold: 0.35 }).observe(el);
}

/** Reports whether el is the section crossing the middle of the screen (never, if there is no observer). */
function trackMiddle(el: Element, onChange: (current: boolean) => void): void {
  if (typeof IntersectionObserver === 'undefined') return;
  new IntersectionObserver((entries) => onChange(entries.some((e) => e.isIntersecting)), { rootMargin: '-45% 0px -55% 0px' }).observe(el);
}

document.addEventListener('DOMContentLoaded', () => {
  applyPlatform(document, detectPlatform(navigator.userAgent, navigator.maxTouchPoints));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  initCaptures(document, { reducedMotion, observe });
  initAncients(document);
  initRunes(document);
  initPacks(document, { reducedMotion });
  initReels(document, { reducedMotion });
  initModes(document, { reducedMotion, watch });
  initJump(document, { track: trackMiddle });
  // The scene tuner: only with ?tune on the address, and only then downloaded.
  if (new URLSearchParams(window.location.search).has('tune')) void import('./tuner').then((m) => m.initTuner(document));
  initParallax(document, { reducedMotion, finePointer: window.matchMedia('(hover: hover) and (pointer: fine)').matches });
});
