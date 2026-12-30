import { memo, useMemo, type CSSProperties } from 'react';
import { useShallow } from 'zustand/react/shallow';
import type { Tribe } from '@game/core';
import type { SetId } from '@game/content';
import { isTribePoster, locationOfSet, POSTER_NAME, postersFor } from './locationReveal/locations';
import { publicArt } from './phoneArt';
import { sfx } from './sfx';
import { useGame } from './store';
import './tribeFlags.css';

/** The tribes of this game, in the order the location hangs its parchments (and so the Compendium's tabs), then any it does not hang. */
export function tribeFlagsOf(tribes: readonly Tribe[], setId: SetId): Tribe[] {
  const location = locationOfSet(setId);
  const hung = location ? postersFor(location, tribes).filter(isTribePoster) : [];
  return [...hung, ...tribes.filter((t) => t !== 'neutral' && !hung.includes(t))];
}

/**
 * THE TRIBE FLAGS (owner 2026-12-30, R-TRIBE-FLAGS-01): the party banner in each tribe's colour with its gold icon, one for each
 * tribe of this game, in the empty corner above Refresh and the round. Hover says the tribe's name, a press opens the quick
 * Compendium on it. In combat the opponent stands in that corner, so they leave with the rail (`.app.staged`, tribeFlags.css).
 */
export const TribeFlags = memo(function TribeFlags(): JSX.Element | null {
  const setId = useGame((s) => s.run.setId ?? 'set1');
  // Shallow: the run is cloned on every dispatch, so the raw array is a new object after every click (R-PERF-LOBBY-STABLE-01).
  const tribes = useGame(useShallow((s) => s.run.tribes));
  const flags = useMemo(() => tribeFlagsOf(tribes, setId), [tribes, setId]);
  const open = (t: Tribe): void => {
    const st = useGame.getState();
    if (st.showBook) return;
    sfx.pulse();
    if (st.settingsOpen) st.closeSettings();
    st.openBookTribe(t, setId);
  };
  if (flags.length === 0) return null;
  return (
    <div className="tribeflags" role="group" aria-label="Tribes in this game">
      {flags.map((t, i) => (
        <button key={t} type="button" className="tribeflag gtip gtip-down" data-tip={POSTER_NAME[t] ?? t} aria-label={`${POSTER_NAME[t] ?? t}. Open the Compendium on them.`} style={{ '--i': i } as CSSProperties} onClick={() => open(t)}>
          <span className="tribeflag-drop"><img className="tribeflag-art" src={publicArt(`tribe-flags/${t}.webp`)} alt="" draggable={false} decoding="async" /></span>
        </button>
      ))}
    </div>
  );
});
