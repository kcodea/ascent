import { memo, useEffect, useRef, type CSSProperties } from 'react';
import { absoluteCssUrl } from '../floatConfig';
import { GLITTER_URL, type SkinFinishMaps } from './skinFinishMaps';
import { SF_SPARK_MAX } from './skinFinishConfig';
import './skinFinish.css';
import './skinFinishHolo.css';

/**
 * SKIN FINISH (SPIKE): the finish layers over a minion skin's art, mounted by `Card` inside `.art`, right after the
 * picture. Each layer is its OWN child of `.art` (a fragment, no wrapper): a wrapper carrying the art's transform would
 * be a stacking context and the layers would blend with each other instead of with the picture under them.
 *
 * Every layer takes the picture's own fit and transform (skinFinish.css), and is cut to the picture's box by a mask, so
 * the maps land on the pixels they were built from. Performance (docs/performance.md): every gradient and map is
 * static paint; the only things that move are `transform` and `opacity`. The pointer lean writes two custom properties
 * at most once per frame, and the card's rect is read once per hover, never per move.
 */

/** Where each sparkle sits (percent of the picture), how big it is, and its own beat. Fixed, so a card never reshuffles. */
const SPARKS: readonly { x: number; y: number; s: number; d: number; t: number }[] = [
  { x: 66, y: 9, s: 1.15, d: 0, t: 1 },
  { x: 24, y: 30, s: 0.8, d: 0.37, t: 1.2 },
  { x: 86, y: 24, s: 0.9, d: 0.71, t: 0.85 },
  { x: 47, y: 44, s: 0.7, d: 0.12, t: 1.35 },
  { x: 13, y: 62, s: 1, d: 0.55, t: 0.95 },
  { x: 80, y: 88, s: 1.1, d: 0.86, t: 1.1 },
  { x: 57, y: 60, s: 0.75, d: 0.24, t: 1.25 },
  { x: 36, y: 12, s: 0.85, d: 0.63, t: 0.9 },
  { x: 91, y: 55, s: 0.7, d: 0.44, t: 1.4 },
  { x: 30, y: 82, s: 0.9, d: 0.93, t: 1.05 },
  { x: 71, y: 38, s: 0.65, d: 0.3, t: 1.15 },
  { x: 8, y: 20, s: 0.8, d: 0.78, t: 1.3 },
].slice(0, SF_SPARK_MAX);

/** A map as an ABSOLUTE url() for the `--sf-map` custom property (R-ASSET-CSSVAR-01: a relative one would resolve
 *  against the stylesheet that reads the property, not the page). */
const maskVar = (url: string): CSSProperties => ({ '--sf-map': absoluteCssUrl(url) }) as CSSProperties;

export const SkinFinish = memo(function SkinFinish({ maps }: { maps: SkinFinishMaps }): JSX.Element {
  const holo = useRef<HTMLDivElement>(null);

  // THE POINTER LEAN: while the pointer is over this card the foil slides against it, like tilting a real card.
  useEffect(() => {
    // the vars go on `.art`, the layers' shared parent, so every layer reads the same pointer
    const layer = holo.current?.parentElement;
    const card = layer?.closest<HTMLElement>('.card');
    if (!layer || !card) return undefined;
    let rect: DOMRect | null = null;
    let raf = 0, px = 0, py = 0;
    const write = (): void => {
      raf = 0;
      if (!rect || !rect.width || !rect.height) return;
      layer.style.setProperty('--hx', String(Math.min(1, Math.max(0, (px - rect.left) / rect.width))));
      layer.style.setProperty('--hy', String(Math.min(1, Math.max(0, (py - rect.top) / rect.height))));
    };
    const enter = (): void => { rect = layer.getBoundingClientRect(); layer.style.setProperty('--ha', '1'); };
    const move = (e: PointerEvent): void => {
      if (!rect) { rect = layer.getBoundingClientRect(); layer.style.setProperty('--ha', '1'); }
      px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(write);
    };
    const leave = (): void => {
      rect = null;
      layer.style.removeProperty('--hx');
      layer.style.removeProperty('--hy');
      layer.style.removeProperty('--ha');
    };
    card.addEventListener('pointerenter', enter);
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerleave', leave);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      card.removeEventListener('pointerenter', enter);
      card.removeEventListener('pointermove', move);
      card.removeEventListener('pointerleave', leave);
    };
  }, []);

  // every map a foil can be cut by: bright paint (`--sf-map`), the subject, the background (skinFinishHolo.css picks one)
  const area = { '--sf-map': absoluteCssUrl(maps.shine), '--sf-m-subject': absoluteCssUrl(maps.subject), '--sf-m-bg': absoluteCssUrl(maps.background) } as CSSProperties;
  const glit = GLITTER_URL ? ({ ...area, '--sf-glit': absoluteCssUrl(GLITTER_URL) } as CSSProperties) : null;

  return (
    <>
      <img className="sf-layer sf-emboss" src={maps.emboss} alt="" draggable={false} decoding="sync" aria-hidden="true" />
      <div className="sf-layer sf-cut sf-holo" ref={holo} style={area} aria-hidden="true">
        <div className="sf-holo-move"><div className="sf-holo-sheet" /></div>
      </div>
      <div className="sf-layer sf-cut sf-pk sf-pk-bars" style={area} aria-hidden="true"><div className="sf-pk-sheet" /></div>
      {glit && <div className="sf-layer sf-pk sf-pk-glit" style={glit} aria-hidden="true"><div className="sf-pk-sheet" /></div>}
      <div className="sf-layer sf-cut sf-pk-glare" aria-hidden="true"><div className="sf-pk-spot" /></div>
      <div className="sf-layer sf-cut sf-gloss" aria-hidden="true"><div className="sf-bar" /></div>
      <div className="sf-layer sf-cut sf-edge" style={maskVar(maps.edges)} aria-hidden="true"><div className="sf-bar" /></div>
      <div className="sf-layer sf-cut sf-sparks" aria-hidden="true">
        {SPARKS.map((p, i) => (
          <i key={i} className="sf-spark" style={{ '--i': i, '--x': `${p.x}%`, '--y': `${p.y}%`, '--s': p.s, '--d': p.d, '--t': p.t } as CSSProperties}><b /></i>
        ))}
      </div>
    </>
  );
});
