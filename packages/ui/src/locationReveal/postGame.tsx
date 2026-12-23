/**
 * THE END OF A GAME (owner 2026-11-27): "gates close with a crystal forming again. you click it to shatter and play the same portal
 * style animation that takes you to a brand new post game screen. closing that out shows you at the main menu".
 *
 * So the fight that ends a lobby game (ranked, Practice) leaves through the ENTRY gate rather than the old end gate: the doors shut,
 * the end screen is swapped in behind them, the crystal forms and waits for the player's press, and the press plays the location
 * reveal's travel as a JOURNEY (no name, no parchments: `JOURNEY_REST`) to TERYS GATE (owner 2026-11-27: "use this for the
 * returning art", then "Rename it to Terys Gate"), whose leaving wave washes the post-game screen in. That screen stands at the
 * Gate, blurred and alive, as hero select stands at a game's own place.
 *
 * THE HOLD: the end screen is mounted behind the doors, so its own sequence (the rank celebration) waits for the wave to reach it,
 * through `usePostGameHeld`.
 * A PHONE (owner 2026-12-18: "it also crashed when the game ended and the doors closed", R-POSTGAME-PHONE-MEMORY-01) keeps the
 * doors, the crystal and the painting, but travels by the light version and stands on the still picture: the full one is
 * built behind the shut doors while the game just played is still in memory, and iOS closed the page over it.
 * The hold is always let go, by the arrival or, whatever happens, by the gate's end.
 */
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { RunState } from '@game/sim';
import type { RankedGateOptions } from '../rankedGate/rankedGateController';
import { mountAtmosphere } from './atmosphereGl';
import { arriveScreen, type ArriveFrom } from './heroArrive';
import { locationArt, resultBand, TERYS_GATE, TERYS_GATE_BY_RESULT, type LocationDef } from './locations';
import { playerLobbySeat } from '@game/sim';
import { standAt } from './placeAmbience';
import { LITE_ART } from '../phoneArt';
import { holdPostGame, isPostGameHeld, subscribePostGameHold } from './postGameHold';

// ── the hold (postGameHold.ts) ──────────────────────────────────────────────────────────────────────────────────────────────
export { holdPostGame } from './postGameHold';
/** Is the journey still on its way to the post-game screen? */
export const usePostGameHeld = (): boolean => useSyncExternalStore(subscribePostGameHold, isPostGameHeld, () => false);

// ── the journey's last frame (revealPlayer `keepFrame`): the picture the results stand on ───────────────────────────────────────
let lastFrame: { canvas: HTMLCanvasElement; w: number; h: number } | null = null;
const frameSubs = new Set<() => void>();
const setLastFrame = (f: typeof lastFrame): void => { lastFrame = f; for (const s of frameSubs) s(); };
/** The journey's last frame, while the post-game screen it belongs to is up (null: the light version, or none kept). */
export const useJourneyFrame = (): typeof lastFrame => useSyncExternalStore((f) => { frameSubs.add(f); return () => { frameSubs.delete(f); }; }, () => lastFrame, () => null);
/** Let the frame go (the screen is left). */
export const dropJourneyFrame = (): void => setLastFrame(null);

// ── where the journey goes ─────────────────────────────────────────────────────────────────────────────────────────────────
/** Where a finished run stands: Terys Gate, for every game, in its result's colours (gold, green, red). Null is kept for a mode that
 *  should not travel. */
export function postGameLocation(run: Pick<RunState, 'lobby'>): LocationDef | null {
  const lobby = run.lobby;
  if (!lobby) return TERYS_GATE;
  const seat = playerLobbySeat(lobby);
  const place = seat.placement ?? lobby.seats.filter((x) => x.alive).length;
  return TERYS_GATE_BY_RESULT[resultBand(place)];
}

/** What rises into place as the wave reaches the post-game screen. */
const PIECES = '.rankend-place, .rankend-rank, .rankend-status, .rankend-scoring, .rankend-actions, .rankend-secondary, .acctxp, .endplace, .endmmr, .endboardlabel, .endboard, .endplay, .rankend-details';

/**
 * The gate's journey for a finished run: the entry gate's `reveal` option. `onArrive` runs as the wave starts to wash the screen
 * in (the placement tone). Null: the end gate opens as it always did.
 */
export function postGameJourney(run: Pick<RunState, 'lobby'>, onArrive: () => void): RankedGateOptions['reveal'] | null {
  const loc = postGameLocation(run);
  if (!loc) return null;
  const arrive = (from: ArriveFrom): void => {
    holdPostGame(false);
    try { onArrive(); } catch (err) { console.warn('[postGame] arrival', err); }
    arriveScreen(from, '.endscreen', PIECES);
  };
  return { light: LITE_ART, location: () => loc, request: () => { setLastFrame(null); return { location: loc, tribes: [], arrive, keepFrame: (canvas, w, h) => setLastFrame({ canvas, w, h }) }; } };
}

// ── the ground ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** The place, blurred and alive, behind the post-game screen (hero select's ground, without its hero). */
export function PostGameGround({ location }: { location: LocationDef }): JSX.Element {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => (ref.current && !LITE_ART ? mountAtmosphere(ref.current, location) : undefined), [location]);
  // The place goes on sounding under the results (R-LOCATION-09's ambience, handed over by the journey), until the menu.
  useEffect(() => standAt(), []);
  return <div className="hs-location pg-location" ref={ref} aria-hidden="true" style={{ backgroundImage: `url(${locationArt(location.id, 'blur')})` }} />;
}
