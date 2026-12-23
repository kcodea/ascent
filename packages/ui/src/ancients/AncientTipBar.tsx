import { type RunState } from '@game/sim';
import { plateArt } from './plateArt';
import { liquidX } from './AncientPlate';

/**
 * THE ANCIENT BAR UNDER THE HERO POWER'S HOVER (owner 2026-12-22, R-ANCIENT-PLATE-02: "Add the bar under the hero power
 * mouse over too so players see the ancient progress"). The bottom strip of the tip: the plate's gold behind the same
 * count. It is there until the Ancient is picked, then gone. A still picture: nothing in it moves.
 */
export function AncientTipBar({ run }: { run: Pick<RunState, 'ancientsEnabled' | 'ancients'> }): JSX.Element | null {
  const anc = run.ancientsEnabled ? run.ancients : undefined;
  if (!anc || anc.picked) return null;
  const total = Math.max(1, anc.cost);
  const points = Math.max(0, Math.min(total, anc.points));
  return (
    <span className="hptip-meter">
      <span className="hptip-kind">Ancients</span>
      <span className="hptip-bar">
        <img src={plateArt('liquid-gold')} alt="" decoding="sync" draggable={false} style={{ transform: `translateX(${liquidX(points / total)})` }} />
        <span className="hptip-bar-n">{points}/{total}</span>
      </span>
    </span>
  );
}
