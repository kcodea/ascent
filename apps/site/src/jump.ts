/**
 * The row of section links under the top scene. Each link jumps to its section; as the page scrolls, the link of the
 * section in view is marked current. With scripts off they are plain in-page links.
 */
export interface JumpOptions {
  /** Calls onChange whenever the section starts or stops being the one in view. */
  track: (section: Element, onChange: (current: boolean) => void) => void;
}

export function initJump(doc: Document, { track }: JumpOptions): void {
  const nav = doc.querySelector<HTMLElement>('[data-jump]');
  if (!nav) return;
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
