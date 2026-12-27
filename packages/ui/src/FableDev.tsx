/**
 * DEV builds only, never in the player build (Game.tsx loads it behind `import.meta.env.DEV`): the Storyteller's test buttons (owner 2026-12-27: "you
 * need to add a button for the storyteller to complete the quest too so i can just test the evolved forms quickly and easily").
 */
import { useEffect, useState } from 'react';
import { CARD_INDEX, STORY_ADVENTURES } from '@game/content';
import { useGame } from './store';

export function FableDev(): JSX.Element | null {
  const dispatch = useGame((s) => s.dispatch);
  const story = useGame((s) => s.run.heroId === 'tobin' && s.run.phase === 'recruit' && !!s.run.story);
  const board = useGame((s) => s.run.board);
  const busy = useGame((s) => !!s.run.discover || (!!s.run.questOffer && !s.run.questOffer[0]?.startsWith('story:')));
  const [open, setOpen] = useState(false);
  const has = board.some((c) => c.cardId === 'pip'), legend = board.find((c) => STORY_ADVENTURES.some((a) => a.legend === c.cardId))?.cardId;
  useEffect(() => { if (!story) setOpen(false); }, [story]);
  if (!story || (!has && !legend)) return null;
  return (
    <div className="fabledev" role="group" aria-label="Fable test buttons">
      <b>Dev</b>
      {has && <button className="btn" disabled={busy} onClick={() => dispatch({ type: 'devFableQuest', to: 'quest' })}>Finish Quest</button>}
      <button className="btn" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>Evolve into</button>
      {open && (
        <div className="fabledev-list">
          {STORY_ADVENTURES.map((a) => (
            <button key={a.id} className="btn" disabled={busy || a.legend === legend} onClick={() => { setOpen(false); dispatch({ type: 'devFableQuest', to: 'evolve', adventure: a.id }); }}>
              {CARD_INDEX[a.legend]?.name}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
