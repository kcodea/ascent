import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { cosmeticOf } from '@game/progression';
import { absoluteCssUrl } from '../floatConfig';
import { artMaps, artMapsNow, type ArtMaps } from './artMaps';
import { finishEpoch, finishForArt, subscribeFinishes } from './finishStore';
import { useHoloScope } from './holoScope';
import { SF_SPARK_MAX, lookVars } from './skinFinishConfig';
import './skinFinish.css';
import './skinFinishHolo.css';

/**
 * SKIN FINISH: the finish layers over a minion skin's art. `Card` mounts `<SkinFinishFor art={url} />` inside `.art`,
 * right after the picture; for a card whose art wears no finish it renders nothing after one `Map.get`.
 *
 * The layers sit inside ONE `.sf` element that carries this card's look and makes no box (`display: contents`), so each
 * layer is still a direct child of `.art` in the paint tree: a boxed wrapper would be a stacking context and the layers
 * would blend with each other instead of with the picture under them.
 *
 * Every layer takes the picture's own fit and transform (skinFinish.css) and is cut to the picture's box by a mask, so
 * the maps (artMaps.ts, made from the art) land on the pixels they came from. Performance (docs/performance.md): every
 * gradient and map is static paint; the only things that move are `transform` and `opacity`. The pointer writes three
 * custom properties at most once per frame, and the picture's rect is read once per hover, never per move.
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

const AURORA = (import.meta.glob('./maps/aurora.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)['./maps/aurora.webp'];
const GLITTER = (import.meta.glob('./maps/glitter.webp', { eager: true, query: '?url', import: 'default' }) as Record<string, string>)['./maps/glitter.webp'];

/** What `Card` mounts: nothing unless this art wears a finish (in the saved book, or the Studio's live preview) AND its
 *  holographic version is on in this scope. */
export const SkinFinishFor = memo(function SkinFinishFor({ art }: { art: string | undefined }): JSX.Element | null {
  useSyncExternalStore(subscribeFinishes, finishEpoch, finishEpoch);
  const scope = useHoloScope();
  const finish = finishForArt(art);
  // only where this skin's holographic version is ON for the owner of this subtree (holoScope.ts)
  if (!finish || !art || !scope.has(finish.skinId)) return null;
  return <SkinFinish art={art} skinId={finish.skinId} look={finish.look} />;
});

const SkinFinish = memo(function SkinFinish({ art, skinId, look }: { art: string; skinId: string; look: Parameters<typeof lookVars>[0] }): JSX.Element | null {
  const root = useRef<HTMLDivElement>(null);
  const [maps, setMaps] = useState<ArtMaps | null>(() => artMapsNow(art) ?? null);

  useEffect(() => {
    let live = true;
    void artMaps(art, cosmeticOf(skinId)?.assets.art).then((m) => { if (live) setMaps(m); });
    return () => { live = false; };
  }, [art, skinId]);

  // THE POINTER: while it is over this card the foil runs, the glare follows, like tilting a real card. The values go
  // on `.art`, the layers' parent, so every layer reads the same pointer.
  const has = maps !== null;
  useEffect(() => {
    const host = root.current?.parentElement;
    // a card, or a bare picture that hosts a finish itself (`data-sf-host`: the Collection's big preview)
    const card = host?.closest<HTMLElement>('.card, [data-sf-host]');
    if (!host || !card) return undefined;
    let rect: DOMRect | null = null;
    let raf = 0, px = 0, py = 0;
    const write = (): void => {
      raf = 0;
      if (!rect || !rect.width || !rect.height) return;
      host.style.setProperty('--hx', String(Math.min(1, Math.max(0, (px - rect.left) / rect.width))));
      host.style.setProperty('--hy', String(Math.min(1, Math.max(0, (py - rect.top) / rect.height))));
    };
    const begin = (): void => { rect = host.getBoundingClientRect(); host.style.setProperty('--ha', '1'); };
    const move = (e: PointerEvent): void => {
      if (!rect) begin();
      px = e.clientX; py = e.clientY;
      if (!raf) raf = requestAnimationFrame(write);
    };
    const leave = (): void => {
      rect = null;
      host.style.removeProperty('--hx');
      host.style.removeProperty('--hy');
      host.style.removeProperty('--ha');
    };
    card.addEventListener('pointerenter', begin);
    card.addEventListener('pointermove', move);
    card.addEventListener('pointerleave', leave);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      leave();
      card.removeEventListener('pointerenter', begin);
      card.removeEventListener('pointermove', move);
      card.removeEventListener('pointerleave', leave);
    };
  }, [has]);

  const attrs = useMemo(() => lookVars(look), [look]);
  // every map a foil can be cut by: bright paint (`--sf-map`), the subject, the background (skinFinishHolo.css picks one)
  const cuts = useMemo(() => (maps ? ({
    '--sf-map': absoluteCssUrl(maps.shine), '--sf-m-subject': absoluteCssUrl(maps.subject), '--sf-m-bg': absoluteCssUrl(maps.background),
    '--sf-m-edges': absoluteCssUrl(maps.edges), ...(GLITTER ? { '--sf-glit': absoluteCssUrl(GLITTER) } : {}), ...(AURORA ? { '--sf-aurora': absoluteCssUrl(AURORA) } : {}),
  } as CSSProperties) : null), [maps]);
  if (!maps || !cuts) return null;

  return (
    <div className="sf" ref={root} style={{ ...attrs.style, ...cuts }} {...attrs.data} aria-hidden="true">
      <img className="sf-layer sf-emboss" src={maps.emboss} alt="" draggable={false} decoding="sync" />
      <div className="sf-layer sf-cut sf-holo"><div className="sf-holo-move"><div className="sf-holo-sheet" /></div></div>
      <div className="sf-layer sf-cut sf-pk sf-pk-bars"><div className="sf-pk-sheet" /></div>
      {GLITTER && <div className="sf-layer sf-pk sf-pk-glit"><div className="sf-pk-sheet" /></div>}
      <div className="sf-layer sf-cut sf-full sf-pk-glare"><div className="sf-pk-spot" /></div>
      <div className="sf-layer sf-cut sf-full sf-gloss"><div className="sf-bar" /></div>
      <div className="sf-layer sf-cut sf-edge"><div className="sf-bar" /></div>
      <div className="sf-layer sf-cut sf-full sf-sparks">
        {SPARKS.map((p, i) => (
          <i key={i} className="sf-spark" style={{ '--i': i, '--x': `${p.x}%`, '--y': `${p.y}%`, '--s': p.s, '--d': p.d, '--t': p.t } as CSSProperties}><b /></i>
        ))}
      </div>
    </div>
  );
});
