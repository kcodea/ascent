/** Calls onVisible once, the first time el is within `margin` of the viewport (at once if there is no observer). */
export function whenVisible(margin: string): (el: Element, onVisible: () => void) => void {
  return (el, onVisible) => {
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
      { rootMargin: margin },
    );
    io.observe(el);
  };
}
