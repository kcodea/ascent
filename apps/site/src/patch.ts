// The patch notes pages (updates/<slug>/update.json, rendered by scripts/updates.mjs).
import './styles/tokens.css';
import './styles/base.css';
import './styles/sections.css';
import './styles/patch.css';
import { initShowcase } from './ancients';
import { initCaptures } from './captures';
import { whenVisible } from './observe';
import { applyPlatform, detectPlatform } from './platform';
import { initScroll } from './scroll';

/** Tapping a card opens it and closes the one before. With a mouse, hover does the same in the stylesheet. */
export function initToggles(doc: Document): void {
  const all = [...doc.querySelectorAll<HTMLElement>('[data-change]')];
  for (const el of all) {
    el.addEventListener('click', () => {
      const open = el.getAttribute('aria-expanded') !== 'true';
      for (const other of all) other.setAttribute('aria-expanded', String(other === el && open));
    });
  }
}

/** The Shop Tier slider: every number on its section becomes the one for that Tier, and the gem grows with it. */
export function initTiers(doc: Document): void {
  for (const sec of doc.querySelectorAll<HTMLElement>('[data-tiers]')) {
    const input = sec.querySelector<HTMLInputElement>('input[type="range"]')!;
    const show = (pop: boolean): void => {
      const tier = Number(input.value);
      sec.querySelector('[data-tier]')!.textContent = String(tier);
      input.setAttribute('aria-valuetext', `Tier ${tier}`);
      input.style.setProperty('--at', String((tier - 1) / 5));
      for (const it of sec.querySelectorAll<HTMLElement>('[data-num]')) {
        const num = it.dataset.num!.split(',').map(Number);
        const n = num[tier - 1];
        it.style.setProperty('--grow', String(0.72 + 0.28 * ((n - num[0]) / Math.max(1, num[5] - num[0]))));
        for (const el of it.querySelectorAll<HTMLElement>('[data-n]')) {
          if (el.textContent === String(n)) continue;
          el.textContent = String(n);
          if (!pop) continue;
          el.classList.remove('is-new');
          void el.offsetWidth; // restarts the pop
          el.classList.add('is-new');
        }
      }
    };
    input.addEventListener('input', () => show(true));
    show(false);
  }
}

/** A hero power goes off when it is first seen, and again on every press. */
export function initMoments(doc: Document): void {
  const cast = (el: Element): void => {
    el.classList.remove('is-cast');
    void (el as HTMLElement).offsetWidth; // restarts it
    el.classList.add('is-cast');
  };
  const all = doc.querySelectorAll('[data-moment]');
  for (const el of all) el.querySelector('[data-cast]')!.addEventListener('click', () => cast(el));
  if (typeof IntersectionObserver === 'undefined') {
    for (const el of all) el.classList.add('is-cast');
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { cast(e.target.closest('[data-moment]')!); io.unobserve(e.target); }
  }, { threshold: 0.6 });
  for (const el of all) io.observe(el.querySelector('.moment__stage')!);
}

/** Sections rise in the first time they are seen. */
function initReveal(doc: Document): void {
  const els = doc.querySelectorAll('[data-reveal]');
  if (typeof IntersectionObserver === 'undefined') {
    for (const el of els) el.classList.add('is-in');
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
  }, { rootMargin: '0px 0px -12% 0px' });
  for (const el of els) io.observe(el);
}

/** A card leans towards the mouse. */
function initTilt(doc: Document): void {
  for (const el of doc.querySelectorAll<HTMLElement>('[data-tilt]')) {
    let box: DOMRect | null = null;
    el.addEventListener('pointerenter', () => { box = el.getBoundingClientRect(); });
    el.addEventListener('pointermove', (e) => {
      if (!box || e.pointerType === 'touch') return;
      const x = (e.clientX - box.left) / box.width - 0.5;
      const y = (e.clientY - box.top) / box.height - 0.5;
      el.style.transform = `perspective(900px) rotateX(${(-y * 9).toFixed(2)}deg) rotateY(${(x * 11).toFixed(2)}deg) translateY(-6px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  }
}

document.addEventListener('DOMContentLoaded', () => {
  applyPlatform(document, detectPlatform(navigator.userAgent, navigator.maxTouchPoints));
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  for (const row of document.querySelectorAll<HTMLElement>('[data-picker]')) initShowcase(document, row.dataset.picker!);
  initToggles(document);
  initTiers(document);
  initMoments(document);
  initReveal(document);
  // Late enough that the clip opens on screen, not above it: what it shows happens in its first second.
  initCaptures(document, { reducedMotion, observe: whenVisible('0px 0px -30% 0px', 250) });
  if (finePointer && !reducedMotion) initTilt(document);
  initScroll(document, { reducedMotion, finePointer });
});
