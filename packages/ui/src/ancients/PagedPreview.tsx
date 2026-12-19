import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type WheelEvent as ReactWheelEvent } from 'react';
import { createPortal } from 'react-dom';
import { prefersReducedMotion } from './ancientsFx';
import { stageHost, stageViewport } from '../stage';

/**
 * THE PAGED HOVER CARD (the Ancients preview's own shell, owner ruling 6 + the polish brief), shared so a second
 * browse-one-at-a-time card cannot drift from it: Rossler's power faces use it too (owner 2026-12-03: "use the ancient
 * scroll style ... one option with the pips below, scrolling to go through them"). It opens beside an anchor and shows
 * ONE page at a time with page dots; the mouse wheel cycles the pages (a smooth slide + cross-fade), the arrow buttons do
 * the same for a pointer without a wheel, and the arrow keys do it while the card has focus. A single page drops the
 * dots and arrows.
 *
 * Motion: WAAPI on transform + opacity only, one-shot per step; the outgoing page is kept for one transition and then
 * dropped. Layout is read ONCE per open (the anchor rect, by the caller) and once after mount (the card's height), never
 * per frame. Reduced motion: a plain fade.
 */
/** The anchor's box in STAGE px (`rectToStage`, stage.ts) — the card is placed with CSS left/top. */
export interface PreviewAnchor { left: number; top: number; right: number; bottom: number }

/** One page: a stable key, its content, its dot's colour and its dot's label. */
export interface PreviewPage { key: string; node: ReactNode; color?: string; label: string }

const SLIDE_MS = 240;
const WHEEL_COOLDOWN_MS = 140;

/** The page cursor: `count` pages, cycling both ways. */
export function usePageCycler(count: number, start = 0): {
  index: number; dir: 1 | -1; step: (d: 1 | -1) => void; go: (i: number) => void; onWheel: (e: ReactWheelEvent) => void;
} {
  const n = Math.max(1, count);
  const [state, setState] = useState<{ index: number; dir: 1 | -1 }>({ index: Math.max(0, Math.min(n - 1, start)), dir: 1 });
  const lastWheel = useRef(0);
  const step = useCallback((d: 1 | -1) => setState((s) => ({ index: (s.index + d + n) % n, dir: d })), [n]);
  const go = useCallback((i: number) => setState((s) => (i === s.index ? s : { index: i, dir: i > s.index ? 1 : -1 })), []);
  const onWheel = useCallback((e: ReactWheelEvent) => {
    const d = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
    if (Math.abs(d) < 1) return;
    const now = performance.now();
    if (now - lastWheel.current < WHEEL_COOLDOWN_MS) return;
    lastWheel.current = now;
    step(d > 0 ? 1 : -1);
  }, [step]);
  return { index: Math.min(state.index, n - 1), dir: state.dir, step, go, onWheel };
}

export function PagedPreview({ pages, kicker, hint, header, ariaLabel, dotsLabel, prevLabel = 'Previous', nextLabel = 'Next', anchor, leaving = false, inMs = 180, outMs = 110, index, dir, step, go, onWheel, onPointerEnter, onPointerLeave, measureKey, className }: {
  pages: readonly PreviewPage[];
  kicker: string;
  /** The small hint beside the kicker ("scroll to browse"); omitted on a single page. */
  hint?: string;
  /** Optional content between the head and the pages (Rossler's Choose One summary). */
  header?: ReactNode;
  ariaLabel: string;
  dotsLabel: string;
  prevLabel?: string;
  nextLabel?: string;
  anchor: PreviewAnchor;
  /** Sliding + fading out (the pointer left); the parent unmounts it after `outMs`. */
  leaving?: boolean;
  inMs?: number;
  outMs?: number;
  index: number;
  dir: 1 | -1;
  step: (d: 1 | -1) => void;
  go: (i: number) => void;
  onWheel: (e: ReactWheelEvent) => void;
  onPointerEnter: () => void;
  onPointerLeave: () => void;
  /** Re-measure the card's height when this changes (the page set is different). */
  measureKey?: string;
  className?: string;
}): JSX.Element {
  const i = Math.max(0, Math.min(pages.length - 1, index));
  const page = pages[i]!;
  const many = pages.length > 1;
  const pageRef = useRef<HTMLDivElement | null>(null);
  const ghostRef = useRef<HTMLDivElement | null>(null);
  const [ghost, setGhost] = useState<number | null>(null);
  const prevIndex = useRef(i);

  // Each step: the new page slides in from the side it came from while the old one slides out and fades.
  useLayoutEffect(() => {
    if (prevIndex.current === i) return;
    const was = prevIndex.current;
    prevIndex.current = i;
    setGhost(was);
  }, [i]);
  useLayoutEffect(() => {
    const reduced = prefersReducedMotion();
    const el = pageRef.current;
    if (el && typeof el.animate === 'function' && ghost != null) {
      el.animate(reduced
        ? [{ opacity: 0 }, { opacity: 1 }]
        : [{ opacity: 0, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'translateX(0)' }],
      { duration: SLIDE_MS, easing: 'cubic-bezier(0.2, 0.8, 0.25, 1)' });
    }
    const g = ghostRef.current;
    if (ghost == null || !g || typeof g.animate !== 'function') return;
    const a = g.animate(reduced
      ? [{ opacity: 1 }, { opacity: 0 }]
      : [{ opacity: 1, transform: 'translateX(0)' }, { opacity: 0, transform: `translateX(${-dir * 28}px)` }],
    { duration: SLIDE_MS * 0.8, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' });
    a.onfinish = () => setGhost(null);
    return () => { a.onfinish = null; };
  }, [ghost, dir]);

  // Keyboard: ←/→ while the card has focus.
  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  };

  // Placement: to the right of the anchor, vertically centred on it, clamped to the viewport.
  const vp = stageViewport(); // the window in stage px, matching the anchor
  const W = Math.min(300, vp.w - 32);
  // The panel's REAL height (owner 2026-09-27: "the full text should show"): the stage sizes to the tallest page, so a
  // long page is never clipped. Read ONCE after mount (not per frame) to clamp the panel inside the viewport; 505 is
  // the first-paint estimate.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [H, setH] = useState(505);
  useLayoutEffect(() => { const h = rootRef.current?.offsetHeight; if (h && h !== H) setH(h); }, [measureKey, H]);
  const flip = anchor.right + 18 + W > vp.w - 12;
  const left = flip ? Math.max(12, anchor.left - 18 - W) : anchor.right + 18;
  const top = Math.max(12, Math.min((anchor.top + anchor.bottom) / 2 - H / 2, vp.h - H - 12));
  const [shown, setShown] = useState(false);
  useEffect(() => { const r = requestAnimationFrame(() => setShown(true)); return () => cancelAnimationFrame(r); }, []);

  return createPortal(
    <div ref={rootRef} className={`anc-pv${shown && !leaving ? ' shown' : ''}${leaving ? ' leaving' : ''}${flip ? ' flip' : ''}${className ? ` ${className}` : ''}`}
      style={{ left, top, width: W, '--anc-pv-in': `${inMs}ms`, '--anc-pv-out': `${outMs}ms` } as CSSProperties}
      role="dialog" aria-label={ariaLabel} tabIndex={-1}
      onWheel={many ? onWheel : undefined} onKeyDown={many ? onKeyDown : undefined} onPointerEnter={onPointerEnter} onPointerLeave={onPointerLeave}>
      <div className="anc-pv-head">
        <span className="anc-pv-kicker">{kicker}</span>
        {many && hint && <span className="anc-pv-hint">{hint}</span>}
      </div>
      {header}
      <div className="anc-pv-stage">
        {/* SIZER: every page, invisible, stacked in the same cell, so the stage is exactly as tall as the tallest one.
            Every page then shows in full, and the panel keeps one height while you browse. */}
        <div className="anc-pv-sizer" aria-hidden="true">
          {pages.map((p) => <div key={p.key} className="anc-pv-page">{p.node}</div>)}
        </div>
        {ghost != null && pages[ghost] && <div ref={ghostRef} className="anc-pv-page ghost" aria-hidden="true">{pages[ghost]!.node}</div>}
        <div ref={pageRef} key={page.key} className="anc-pv-page" aria-live="polite">{page.node}</div>
      </div>
      {many && (
        <div className="anc-pv-nav">
          <button type="button" className="anc-pv-arrow" aria-label={prevLabel} onClick={() => step(-1)}>‹</button>
          <div className="anc-pv-dots" role="tablist" aria-label={dotsLabel}>
            {pages.map((p, k) => (
              <button key={p.key} type="button" role="tab" aria-selected={k === i} aria-label={p.label}
                className={`anc-pv-dot${k === i ? ' on' : ''}`} style={p.color ? ({ '--anc-c': p.color } as CSSProperties) : undefined} onClick={() => go(k)} />
            ))}
          </div>
          <button type="button" className="anc-pv-arrow" aria-label={nextLabel} onClick={() => step(1)}>›</button>
        </div>
      )}
    </div>,
    stageHost(),
  );
}
