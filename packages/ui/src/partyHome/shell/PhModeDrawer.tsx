/**
 * THE MODE DRAWER's cards (owner 2026-12-04: "will this also update the side panel for the other options like modes etc to be
 * more in our style?"; R-PH-RAIL-03). The home's docked drawer wears the Friends drawer's language: the mode's own card at the
 * top (its painted emblem, its name, its line, and plain facts the mode data already holds), and your rank as a real card
 * (crest, division, the progress bar with its numbers, the gate line, and the Aether Cup standing the Ranked tab shows).
 * Only existing information: nothing here is invented or fetched on its own. Static paint.
 */
import { memo } from 'react';
import type { RankPosition } from '@game/sim';
import { CupPanel } from '../../aetherCup/CupPanel';
import { RankBar } from '../../rank/RankBar';
import type { PartyMode } from '../partyModes';

/** The facts a mode's data holds, as short chips: rated or not, how many play, with whom. */
export function modeFacts(m: Pick<PartyMode, 'ranked' | 'slots' | 'party'>): string[] {
  const out = [m.ranked ? 'Rated' : 'Unrated'];
  if (m.slots <= 1) out.push('Solo');
  else if (m.party === 'team') out.push(`Team of ${m.slots}`);
  else out.push(m.slots === 2 ? '2 players' : `Up to ${m.slots} players`);
  if (m.party === 'rivals') out.push('With friends');
  return out;
}

export const ModeCard = memo(function ModeCard({ mode, emblem }: { mode: PartyMode; emblem?: string | null }) {
  return (
    <div className="phr-modecard" role="group" aria-label={mode.label}>
      <span className="phr-modeemblem" aria-hidden="true">{emblem && <img src={emblem} alt="" draggable={false} decoding="sync" />}</span>
      <span className="phr-modewho">
        <span className="phr-modename">{mode.label}</span>
        {mode.desc && <span className="phr-modedesc">{mode.desc}</span>}
        <span className="phr-modefacts">{modeFacts(mode).map((f) => <span key={f} className="phr-fact">{f}</span>)}</span>
      </span>
    </div>
  );
});

export const RankCard = memo(function RankCard({ rank }: { rank: RankPosition | null }) {
  return (
    <div className="phr-rankcard">
      {rank ? <RankBar position={rank} size="row" className="phr-rankbar" /> : (
        <div className="phr-rankempty"><b>Unranked</b><span>Play Ranked to earn your first medal.</span></div>
      )}
      <div className="phr-cup"><CupPanel compact /></div>
    </div>
  );
});
