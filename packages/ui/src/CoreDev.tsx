/**
 * DEV builds only, never in the player build (Game.tsx loads it behind `import.meta.env.DEV`): the Shard Weaver's test buttons, beside the
 * Storyteller's (owner 2026-12-28: "add a shardweaver awaken into button in scene builder so i can test awakenings").
 */
import { useEffect, useState } from 'react';
import { CORE_AWAKENINGS } from '@game/content';
import { useGame } from './store';

export function CoreDev(): JSX.Element | null {
  const dispatch = useGame((s) => s.dispatch);
  const mine = useGame((s) => s.run.heroId === 'nexus' && s.run.phase === 'recruit');
  const awake = useGame((s) => s.run.board.find((c) => c.core)?.core?.awake[0]);
  const has = useGame((s) => s.run.board.some((c) => c.core));
  const busy = useGame((s) => !!s.run.discover || !!s.run.questOffer);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!mine || !has) setOpen(false); }, [mine, has]);
  if (!mine || !has) return null;
  return (
    <div className="fabledev" role="group" aria-label="Core test buttons">
      <b>Dev</b>
      <button className="btn" disabled={busy} onClick={() => { setOpen(false); dispatch({ type: 'devCoreAwaken' }); }}>Offer Awakening</button>
      <button className="btn" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>Awaken into</button>
      {open && (
        <div className="fabledev-list">
          {CORE_AWAKENINGS.map((a) => (
            <button key={a.id} className="btn" disabled={busy || a.id === awake} onClick={() => { setOpen(false); dispatch({ type: 'devCoreAwaken', awakening: a.id }); }}>
              {a.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
