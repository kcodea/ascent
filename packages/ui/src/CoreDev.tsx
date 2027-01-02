/**
 * DEV builds only, never in the player build (Game.tsx loads it behind `import.meta.env.DEV`): the Shard Weaver's test buttons, beside the
 * Storyteller's (owner 2026-12-28: "add a shardweaver awaken into button in scene builder so i can test awakenings").
 */
import { useEffect, useState } from 'react';
import { CORE_AWAKENINGS } from '@game/content';
import { type CoreLook, setCoreLook, useCoreLook } from './corePowerLook';
import { useGame } from './store';

/** The looks the hero power can wear, by the letters on the concept page. */
const LOOKS: readonly (readonly [CoreLook, string])[] = [['number', 'C: Number'], ['fan', 'D: Fan out'], ['today', 'Today']];

export function CoreDev(): JSX.Element | null {
  const dispatch = useGame((s) => s.dispatch);
  const played = useGame((s) => s.run.heroId === 'nexus' && !s.showTitle), shop = useGame((s) => s.run.phase === 'recruit'), mine = played && shop;
  const worn = useCoreLook();
  const awake = useGame((s) => s.run.board.find((c) => c.core)?.core?.awake[0]);
  const has = useGame((s) => s.run.board.some((c) => c.core));
  const busy = useGame((s) => !!s.run.discover || !!s.run.questOffer);
  const [open, setOpen] = useState(false);
  useEffect(() => { if (!mine || !has) setOpen(false); }, [mine, has]);
  if (!played || !has) return null;
  return (
    <div className="fabledev" role="group" aria-label="Core test buttons">
      <b>Dev</b>
      {LOOKS.map(([look, label]) => <button key={look} className="btn corelook" aria-pressed={worn.look === look} onClick={() => setCoreLook({ look })}>{label}</button>)}
      {shop && <button className="btn" aria-pressed={worn.row} onClick={() => setCoreLook({ row: !worn.row })}>{worn.row ? 'Hide Shards under Core' : 'Show Shards under Core'}</button>}
      {shop && <button className="btn" disabled={busy} onClick={() => { setOpen(false); dispatch({ type: 'devCoreAwaken' }); }}>Offer Awakening</button>}
      {shop && <button className="btn" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>Awaken into</button>}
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
