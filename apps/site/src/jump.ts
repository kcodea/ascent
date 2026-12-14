/**
 * The row of section links. Hidden at the top of the page, it fades in fixed to the top of the window once the top
 * scene has scrolled away. Each link jumps to its section, and the link of the section in view is marked current.
 * With scripts off it is a plain row of in-page links under the top scene.
 */
export interface JumpOptions {
  /** Calls onChange whenever the section starts or stops being the one in view. */
  track: (section: Element, onChange: (current: boolean) => void) => void;
  /** Calls onChange with whether the top scene has scrolled away, now and on every change. */
  away: (top: Element, onChange: (gone: boolean) => void) => void;
}

export function initJump(doc: Document, { track, away }: JumpOptions): void {
  const nav = doc.querySelector<HTMLElement>('[data-jump]');
  if (!nav) return;
  // The row is hidden while the top scene is on screen and fades in once it has scrolled away.
  const top = doc.getElementById('top');
  if (top) {
    nav.classList.add('is-live');
    away(top, (gone) => nav.classList.toggle('is-shown', gone));
  }
  const strip = nav.querySelector<HTMLElement>('.jump__list');
  for (const link of nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')) {
    // A plain link (Download, back up to the top) only jumps: it is never marked as the section in view.
    if (link.hasAttribute('data-jump-plain')) continue;
    const section = doc.getElementById(link.getAttribute('href')!.slice(1));
    if (!section) continue;
    track(section, (current) => {
      if (!current) {
        link.removeAttribute('aria-current');
        return;
      }
      for (const other of nav.querySelectorAll('[aria-current]')) other.removeAttribute('aria-current');
      link.setAttribute('aria-current', 'true');
      // On a narrow screen the row scrolls sideways: keep the current link in sight.
      if (strip && typeof strip.scrollTo === 'function') {
        strip.scrollTo({ left: link.offsetLeft - (strip.clientWidth - link.offsetWidth) / 2 });
      }
    });
  }
}
