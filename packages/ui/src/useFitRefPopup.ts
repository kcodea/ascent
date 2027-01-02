import { useLayoutEffect, type RefObject } from 'react';
import { fitRefPopup, refPopupFitScale } from './refPreviewPlacement';
import { stageViewport, toStage } from './stage';

/** An open hover-preview popup's placement, plus the anchor it was opened against (all STAGE px). */
/** Is what was hovered on the game, not in a Compendium? Its popup then stays UNDER an open one (owner 2026-12-23), and only
 *  the book's own cards lift over it. */
export const offBook = (el: Element): boolean => el.closest('.qb, .book, .phb') === null;
/** The class that says so (`.cardref.offbook`: quickBook.css, compendium.css, phCompendium.css). */
export const offBookClass = (p: { offBook?: boolean }): string => (p.offBook ? ' offbook' : '');

export interface RefPopupPos {
  left: number;
  top: number;
  origin: 'left' | 'right';
  /** The hovered element's left/right edges, and the top the surface prefers before clamping. */
  anchorLeft: number;
  anchorRight: number;
  prefTop: number;
  /** Opened from outside the Compendium: it stays under one that is open (`offBook`). */
  offBook?: boolean;
  /** The chain starts with the hovered card itself (board, Shop, Discover), so lying over it hides nothing. */
  holdsSelf?: boolean;
  /** The hovered card is on the left of its offer: open that way first (`refAnchor`). */
  leftFirst?: boolean;
  /** Set once the measured pass has run, so the popup is measured ONCE per open, never again. */
  fitted?: boolean;
}

/**
 * Keep an open hover-preview chain (`.cardref`) fully on screen. The surface opens the popup from an estimate;
 * this measures the MOUNTED popup once, before paint (`useLayoutEffect`), and re-places it with the real width and
 * height via `fitRefPopup` (right if it fits, else left, else centred; top clamped). One `getBoundingClientRect`
 * per open (plus none after: `fitted` stops it), never per frame. Shared by every `.cardref` surface — card hover
 * (shop / hand / warband), the Runeforge rune cards, quest cards and the hero-power preview — so they can't drift.
 */
export function useFitRefPopup<P extends RefPopupPos>(
  popRef: RefObject<HTMLElement | null>,
  pos: P | null,
  setPos: (p: P) => void,
): void {
  useLayoutEffect(() => {
    const el = popRef.current;
    if (!pos || pos.fitted || !el) return;
    let r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    const vp = stageViewport();
    const k = pos.holdsSelf ? 1 : refPopupFitScale({ anchorLeft: pos.anchorLeft, anchorRight: pos.anchorRight, w: toStage(r.width), viewportW: vp.w });
    if (k < 1) { el.style.setProperty('--ref-fit', String(k)); r = el.getBoundingClientRect(); }
    const fit = fitRefPopup({
      anchorLeft: pos.anchorLeft, anchorRight: pos.anchorRight, prefTop: pos.prefTop,
      w: toStage(r.width), h: toStage(r.height), viewportW: vp.w, viewportH: vp.h, leftFirst: pos.leftFirst,
    });
    // Unchanged → leave state alone (no extra render); the effect only re-runs when `pos` changes anyway.
    if (Math.abs(fit.left - pos.left) <= 0.5 && Math.abs(fit.top - pos.top) <= 0.5 && fit.origin === pos.origin) return;
    setPos({ ...pos, ...fit, fitted: true });
  }, [pos]);
}
