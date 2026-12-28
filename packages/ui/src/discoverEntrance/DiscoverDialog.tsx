import { useRef, type CSSProperties, type HTMLAttributes, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import { Card, inspectViewOf, type CardView } from '../Card';
import { Icon } from '../Icon';
import { useMinionSkinMap } from '../skins/skinArt';
import { useGame } from '../store';
import { touchUi } from '../touchUi';
import { useOfferEntrance, type OfferEntrance } from './useOfferEntrance';
import { OfferBanner } from './OfferBanner';
import { discKey, powKey } from '../pings/pingKeys';
import './discoverEntrance.css';

/**
 * THE DISCOVER DIALOG: the Discover overlay's markup (scrim, burst layer, banner, the option cards) plus its
 * ENTRANCE (owner ask 2026-09-25: the cards float in with a little dust and shimmer).
 *
 * Lifted out of `Recruit.tsx`'s `DiscoverOverlay` so the live Discover and the tuner's sandbox render the SAME
 * markup: a preview that drifted from the real row would be tuning something the player never sees.
 */
export interface DiscoverDialogProps {
  /** The option cards, already built with their live text. */
  cards: readonly CardView[];
  /** The options' ids, for React keys (a Discover can offer the same card twice). */
  ids: readonly string[];
  onPick: (index: number) => void;
  /** Which options complete a triple when picked: they wear the Shop's own gold hint (R-TRIPLE-HINT-DISCOVER-01). */
  triples?: readonly boolean[];
  /** Which Discover this is (see `useOfferEntrance`). Null = play on every mount (the sandbox). */
  occasion: string | null;
  /** Replay speed: the entrance compresses by it. */
  speed?: number;
  /** The Discover burst layer's mount point (the live overlay's golden bloom behind the cards). */
  burstRef?: RefObject<HTMLDivElement>;
  /** What opened this Discover, for the banner's "From X" subtitle. Omitted (no subtitle) while the run state
   *  records no Discover source: see `offerSource.ts`. */
  source?: string | null;
  /** LIVE PINGS (R-PING-08): which offer the options are pinged as (`disc` a card Discover, `pow` a hero-power
   *  Discover). Omitted (the tuner's sandbox): the options carry no ping key. */
  pingSet?: 'disc' | 'pow';
  /** The dialog's accessible name. Default "Discover a card"; the hero-power Discover names itself. */
  label?: string;
  /** Draw every option as the FULL plated card (art, name and rules text) whatever the compact-cards setting, as
   *  the Choose One does. For an offer whose options cannot be told apart by art alone: the hero-power Discover,
   *  where the text IS the decision. */
  full?: boolean;
  className?: string;
  /** The banner's words. Default "Discover". */
  title?: string;
  /** A line or two printed under each option (a hero's choice names what the card stands for). */
  captions?: readonly ReactNode[];
  /** Cards shown beside an option when it is hovered (an Awakening's own Shard). */
  refs?: readonly (CardView[] | undefined)[];
  /** Each option's ping key, when it is neither a card nor a hero power. */
  pingKeyOf?: (index: number) => string | undefined;
}

export function DiscoverDialog({ cards, ids, onPick, triples, occasion, speed, burstRef, source, label, full, className, pingSet, title = 'Discover', captions, refs, pingKeyOf }: DiscoverDialogProps): JSX.Element {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const entrance = useOfferEntrance(rootRef, occasion, { openCue: true, speed });
  return (
    <div
      ref={rootRef}
      // `disc-look`: the spotlight backdrop (a static vignette + soft radial glow behind the cards; see the CSS).
      className={`discover-ov dce disc-look${full ? ' disc-full' : ''}${className ? ` ${className}` : ''}`}
      role="dialog"
      aria-label={label ?? 'Discover a card'}
      // ANY press while the entrance plays settles it. A press on a card still in flight lands here (flying cards
      // are pointer-events: none), so it skips without picking; an arrived card still takes its click.
      onPointerDownCapture={(e) => { entrance.onPressCapture(e); }}
    >
      {/* WebGL burst layer: behind the cards (z0) but above the overlay's dark backdrop, so the golden magic reads
          white-hot without covering the UI. Driven by discoverFx (see Recruit's effect). */}
      <div className="disc-burst" ref={burstRef} aria-hidden="true" />
      <div className="disc-panel">
        <span className="disc-gem disc-gem-top" aria-hidden="true" />
        <OfferBanner title={title} source={source} />
        <div className="disc-cards">
          {cards.map((card, i) => (
            <div className="disc-slot" data-pick-sfx key={`${ids[i] ?? card.cardId}-${i}`} style={{ '--c': `var(--t-${card.tribe})` } as CSSProperties}
              data-ping={pingSet === 'disc' ? discKey(ids, i) : pingSet === 'pow' ? powKey(ids, i) : pingKeyOf?.(i)}>
              {/* The entrance owns the arrival, so the card's own mount-pop is off (it would compound the flight). */}
              <Card card={card} mine suppressPop tripleReady={triples?.[i]} refCards={refs?.[i]} forceFull={full} plated={full} onClick={() => { if (entrance.canPick(i)) onPick(i); }} />
              <OfferSheen />
              {!full && touchUi().small && <OfferEye card={card} />}
              {captions?.[i] && <div className="disc-caption">{captions[i]}</div>}
            </div>
          ))}
        </div>
        <span className="disc-gem disc-gem-bot" aria-hidden="true" />
      </div>
    </div>
  );
}

/** A phone's way to read an option before picking it (owner 2026-12-16, R-PHONE-DISCOVER-EYE-01): an eye on the card's top-left corner opens its Inspect view.
 *  Only on an option drawn as its picture: a whole card already says what it does. */
export function OfferEye({ card }: { card: CardView }): JSX.Element {
  const skin = useMinionSkinMap().get(card.cardId);
  return (
    <button type="button" className="disc-eye" aria-label={`Inspect ${card.name}`}
      onClick={(e) => { e.stopPropagation(); useGame.getState().inspectCard(inspectViewOf(card, skin), { mine: true }); }}>
      <Icon name="eye" />
    </button>
  );
}

/** The shimmer band over an offer card, played once as it arrives. Inert (and invisible) otherwise. */
export function OfferSheen(): JSX.Element {
  return <span className="dce-sheen" aria-hidden="true"><span className="dce-sheen-band" /></span>;
}

/**
 * A bare offer overlay root that runs the entrance (the Choose One's): renders the `.discover-ov` div, wires the
 * press-to-skip, and hands the children the entrance so their picks can check `canPick`. A press that only settled
 * the entrance never reaches the caller's own `onPointerDown` (the Choose One's click-away cancel).
 */
export function EntranceOverlay({ occasion, openCue = false, speed, className, onPointerDown, children, ...rest }: {
  occasion: string | null;
  openCue?: boolean;
  speed?: number;
  className?: string;
  onPointerDown?: (e: ReactPointerEvent<HTMLDivElement>) => void;
  children: (entrance: OfferEntrance) => ReactNode;
} & Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'onPointerDown' | 'onPointerDownCapture' | 'className'>): JSX.Element {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const entrance = useOfferEntrance(rootRef, occasion, { openCue, speed });
  const swallow = useRef(false);
  return (
    <div
      {...rest}
      ref={rootRef}
      className={`discover-ov dce${className ? ` ${className}` : ''}`}
      onPointerDownCapture={(e) => { swallow.current = entrance.onPressCapture(e); }}
      onPointerDown={(e) => {
        if (swallow.current) { swallow.current = false; return; }
        onPointerDown?.(e);
      }}
    >
      {children(entrance)}
    </div>
  );
}
