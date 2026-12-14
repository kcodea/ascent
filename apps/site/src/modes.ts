/** The modes stage: six tabs, one panel showing. It turns the tabs over on its own until the visitor touches it. */

export interface ModesOptions {
  reducedMotion: boolean;
  /** Reports whether the stage is on screen, now and on every change. Without it the stage counts as on screen. */
  watch?: (el: Element, onChange: (visible: boolean) => void) => void;
}

/** How long each tab stays up while the stage turns itself over. */
export const ADVANCE_MS = 7000;

export function initModes(doc: Document, opts: ModesOptions): void {
  const stage = doc.querySelector<HTMLElement>('[data-stage]');
  if (!stage) return;
  const tabs = [...stage.querySelectorAll<HTMLElement>('[role="tab"]')];
  const panels = tabs.map((t) => doc.getElementById(t.getAttribute('aria-controls') ?? ''));
  if (tabs.length < 2 || panels.some((p) => !p)) return;

  let current = Math.max(0, tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'));
  const strip = tabs[0]!.parentElement;
  const show = (i: number): void => {
    current = (i + tabs.length) % tabs.length;
    // On a phone the tabs are one row that swipes: keep the selected one in view, without moving the page.
    const tab = tabs[current]!;
    if (strip && typeof strip.scrollTo === 'function') strip.scrollTo({ left: tab.offsetLeft - (strip.clientWidth - tab.offsetWidth) / 2, behavior: opts.reducedMotion ? 'auto' : 'smooth' });
    tabs.forEach((t, n) => {
      const on = n === current;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      panels[n]!.hidden = !on;
    });
  };

  let timer: ReturnType<typeof setInterval> | undefined;
  let touched = false;
  let visible = !opts.watch;
  const pause = (): void => {
    if (timer !== undefined) clearInterval(timer);
    timer = undefined;
  };
  const resume = (): void => {
    pause();
    if (touched || !visible || opts.reducedMotion) return;
    timer = setInterval(() => show(current + 1), ADVANCE_MS);
  };
  /** The visitor took over: the stage never turns on its own again. */
  const take = (): void => {
    touched = true;
    pause();
  };

  tabs.forEach((t, n) => {
    t.addEventListener('click', () => {
      take();
      show(n);
    });
    t.addEventListener('keydown', (e) => {
      const to = e.key === 'ArrowRight' ? current + 1 : e.key === 'ArrowLeft' ? current - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : null;
      if (to === null) return;
      e.preventDefault();
      take();
      show(to);
      tabs[current]!.focus();
    });
  });
  // The arrow at each side steps one mode back or on, wrapping at the ends.
  for (const [sel, step] of [['[data-stage-prev]', -1], ['[data-stage-next]', 1]] as const) {
    stage.querySelector(sel)?.addEventListener('click', () => {
      take();
      show(current + step);
    });
  }
  for (const type of ['pointerenter', 'pointerdown', 'focusin'] as const) stage.addEventListener(type, take);

  stage.classList.add('is-live');
  show(current);
  opts.watch?.(stage, (v) => {
    visible = v;
    resume();
  });
  resume();
}
