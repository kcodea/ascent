import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { gameArtHold, gameArtReady, whenGameArtReady } from './gameArt';
import { useGame } from './store';

/**
 * Must the board stay unmounted for now? True while this run's pictures are still on their way, or while the launch
 * curtain is holding it (gameArt.ts). Asked once per run: after a run has been let through it is never held again, so a
 * seat that changes its look mid-game can never take the board away.
 */
export function useGameArtHeld(inRun: boolean, runKey: string): boolean {
  const curtain = useSyncExternalStore(gameArtHold.subscribe, gameArtHold.isHeld, gameArtHold.isHeld);
  const passed = useRef<string | null>(null);
  const [, bump] = useState(0);
  if (!inRun) passed.current = null;
  else if (!curtain && passed.current !== runKey && gameArtReady(useGame.getState().run)) passed.current = runKey;
  const waiting = inRun && passed.current !== runKey;
  useEffect(() => {
    if (!waiting || curtain) return;
    let live = true;
    void whenGameArtReady(useGame.getState().run).then(() => {
      if (!live) return;
      passed.current = runKey;
      bump((n) => n + 1);
    });
    return () => { live = false; };
  }, [waiting, curtain, runKey]);
  return waiting;
}

/** What a player sees while their game's pictures finish loading. The words wait a moment, so a short wait says nothing. */
export function GameArtPanel(): JSX.Element {
  return (
    <div className="pool-wait" role="status" aria-live="polite">
      <div className="pool-wait-card pool-wait-delay">
        <div className="pool-wait-title">Setting the table…</div>
        <div className="pool-wait-body">Loading every player's skins for this game.</div>
      </div>
    </div>
  );
}

/** The full cover for the doors that have no curtain of their own: Continue, a replay, a watched game. */
export function GameArtCover(): JSX.Element {
  return <div className="game-art-cover"><GameArtPanel /></div>;
}
