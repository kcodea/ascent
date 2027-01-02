import { useEffect, useRef } from 'react';
import { sfx } from '../sfx';
import { onRefusedAction } from './offerNudge';

/** The flare's length, and the shortest gap between two (a run of refused presses is one answer, not a stutter). */
const FLARE_MS = 620;
const FLARE_GAP_MS = 260;

/**
 * THE DISCOVER PEEK TOGGLE (owner ask 2026-09-25: "can you make the minimize button better"): the one button pinned
 * just below the Discover cards that flips between PEEK (hide the offer, look at the board) and RETURN (bring the
 * offer back). It stays ONE button in ONE fixed spot for both states (the B2 contract: the player flips back and forth
 * without moving the mouse).
 *
 * THE LOOK (R-DISCOVER-RETURN-01, Kevin 2027-01-02, "Breathing gold"): the board's own gold socket (cut from the one
 * round Refresh) with the navy and the lettering of every other pill inside. While an offer waits, warm light breathes
 * behind it and each breath sends one soft pulse out from its edge. Every loop moves opacity and transform only, over
 * static paint (`.disc-ret` in `discoverEntrance.css`). A Shop press the game refused because of the offer makes it
 * flare once, with a sound (`offerNudge.ts`).
 */
export function DiscoverPeekToggle({ minimized, onToggle, noun = 'Discover', className }: {
  minimized: boolean;
  onToggle: () => void;
  /** What the hidden offer is called ("Return to …"): the Discover by default, "Ancients" for the awakening's pick. */
  noun?: string;
  /** An extra class for an offer whose layout needs the button seated elsewhere (the Ancients' taller cards). */
  className?: string;
}): JSX.Element {
  const body = useRef<HTMLSpanElement>(null);
  const flare = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!minimized) return;
    let last = -Infinity;
    return onRefusedAction(() => {
      const now = performance.now();
      if (now - last < FLARE_GAP_MS) return;
      last = now;
      sfx.pulse();
      const timing = { duration: FLARE_MS, easing: 'ease-out' };
      flare.current?.animate?.([{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], timing);
      body.current?.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.15 }, { transform: 'scale(1)' }], timing);
    });
  }, [minimized]);
  return (
    <button
      type="button"
      className={`disc-toggle disc-peek disc-ret${minimized ? ' is-min' : ''}${className ? ` ${className}` : ''}`}
      onClick={onToggle}
      aria-pressed={minimized}
      aria-description={minimized ? `Bring your ${noun} back` : `Hide the ${noun} to look at your board, then return to choose`}
    >
      {minimized && (
        <span className="disc-ret-light" aria-hidden="true">
          <span className="disc-ret-halo" />
          <span className="disc-ret-pulse" />
          <span className="disc-ret-flare" ref={flare} />
        </span>
      )}
      <span className="disc-ret-body" ref={body}>
        <span className="disc-ret-socket" aria-hidden="true" />
        <span className="disc-ret-plate" aria-hidden="true">
          {minimized && <><span className="disc-ret-warm" /><span className="disc-ret-sheen" /></>}
        </span>
        <span className="disc-peek-label">{minimized ? `Return to ${noun}` : 'Peek at board'}</span>
      </span>
    </button>
  );
}
