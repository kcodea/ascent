import { memo } from 'react';
import { riftDefFor } from '@game/sim';
import { RiftPill } from './RiftPill';
import { OpponentFrame } from './OpponentFrame';
import { useGame } from './store';

/** Top bar: the rift pill (left) and, in a run with no lobby, the next enemy (right). The round and the table live in the
 *  lobby rail. */
export const HudBar = memo(function HudBar() {
  const run = useGame((s) => s.run);
  // The limited-time rift this run is pinned under (see RIFTS).
  const rift = run.rift ? riftDefFor(run.rift, run.mode) : null; // every mode reads the same rift text since 2026-10-26
  return (
    <div className="bar">
      {/* Absolutely positioned (NOT an in-flow column) so it can never grow the bar and push the shop/board down. */}
      <div className="topleft">{rift && <RiftPill rift={rift} variant="hud" />}</div>
      {/* An older replay's run carries no lobby: it shows the board it faces here. VERSUS has its own opponent HUD. */}
      <div className="topright">{!run.lobby && run.mode !== 'versus' && <OpponentFrame />}</div>
    </div>
  );
});
