/** Calls onVisible once, the first time el has been within `margin` of the viewport for `dwell` ms (at once if there is no
 *  observer). A dwell keeps a page that is flicked past from starting work it would throw away. */
export function whenVisible(margin: string, dwell = 0): (el: Element, onVisible: () => void) => void {
  return (el, onVisible) => {
    if (typeof IntersectionObserver === 'undefined') {
      onVisible();
      return;
    }
    let wait: ReturnType<typeof setTimeout> | undefined;
    const io = new IntersectionObserver(
      (entries) => {
        clearTimeout(wait);
        if (!entries[entries.length - 1].isIntersecting) return;
        const go = (): void => {
          io.unobserve(el);
          onVisible();
        };
        if (dwell) wait = setTimeout(go, dwell);
        else go();
      },
      { rootMargin: margin },
    );
    io.observe(el);
  };
}
