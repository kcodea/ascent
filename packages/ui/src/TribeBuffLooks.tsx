import { useState } from 'react';
import type { Tribe } from '@game/core';
import { useGame } from './store';
import { askTribe, type TribeEnd } from './tribeBuff/tribeFx';
import { TRIAL_LOOK, TRIBE_LOOK, type TribeLook } from './tribeBuff/tribeTiming';
import { useDraggablePanel } from './useDraggablePanel';

/**
 * DEV-only: try the spare tribe buff looks (R-TRIBE-BUFF-01). Pick one and every minion of that tribe plays it, in the Shop and in
 * fights, on this browser only (kept over a reload). "Play it" sends it from the middle minion of the warband to the others. What
 * players see is decided in `tribeBuff/tribeTiming.ts`, never here: `DevMenu` is the only thing that loads this, and only a dev build
 * has a `DevMenu`.
 */
const KEY = 'ascent.dev.tribeBuffLooks';
const ROWS: readonly { tribe: Tribe; name: string; looks: readonly [TribeLook, string][] }[] = [
  { tribe: 'dragon', name: 'Dragons', looks: [['uncoil', 'Uncoil'], ['softBreath', 'Soft Breath']] },
  { tribe: 'beast', name: 'Beasts', looks: [['packRun', 'Pack Run'], ['greenLights', 'Green Lights']] },
  { tribe: 'undead', name: 'Undead', looks: [['soulDive', 'Soul Dive']] },
];
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
  for (const { tribe, looks } of ROWS) for (const [look] of looks) if (kept[tribe] === look) TRIAL_LOOK[tribe] = look;
} catch { /* nothing kept */ }

function pick(tribe: Tribe, look: TribeLook | null): void {
  if (look) TRIAL_LOOK[tribe] = look; else delete TRIAL_LOOK[tribe];
  try { localStorage.setItem(KEY, JSON.stringify(TRIAL_LOOK)); } catch { /* private window */ }
}
function play(look: TribeLook): string | null {
  const ends = (useGame.getState().run?.board ?? []).flatMap((c): TribeEnd[] => {
    const el = document.querySelector(`[data-zone="warband"] [data-uid="${c.uid}"]`), r = el?.getBoundingClientRect();
    return r && r.width > 0 ? [{ uid: c.uid, el, x: r.left + r.width / 2, y: r.top + r.height / 2 }] : [];
  });
  if (ends.length < 2) return 'Put two or more minions on the board first (the Scene Builder is quickest).';
  const from = ends[Math.floor(ends.length / 2)]!;
  for (const to of ends) if (to !== from) askTribe({ look, from, to, shop: true });
  return null;
}

export function TribeBuffLooks(): JSX.Element {
  const [note, setNote] = useState<string | null>(null);
  const [, bump] = useState(0);
  const { panelRef, headerPointerDown, panelStyle } = useDraggablePanel('tribebufflooks');
  const row = { display: 'flex', alignItems: 'center', gap: 6 } as const;
  return (
    <div className="sfxmix tunerpanel" ref={panelRef} style={{ minWidth: 480, ...panelStyle }}>
      <div className="sfxmix-h drag" onPointerDown={headerPointerDown}>Tribe buff looks</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: 8, fontSize: 13 }}>
        <div style={{ opacity: 0.8 }}>What minions that buff others play, here on your screen only. A minion with an effect of its own keeps it.</div>
        {ROWS.map(({ tribe, name, looks }) => (
          <div key={tribe} style={row}>
            <b style={{ width: 70 }}>{name}</b>
            {looks.map(([look, label]) => (
              <button key={look} type="button" className="btn" aria-pressed={(TRIAL_LOOK[tribe] ?? TRIBE_LOOK[tribe]) === look}
                style={{ flex: 1, opacity: (TRIAL_LOOK[tribe] ?? TRIBE_LOOK[tribe]) === look ? 1 : 0.5 }}
                onClick={() => { pick(tribe, look); bump((n) => n + 1); setNote(play(look)); }}>
                {label}
              </button>
            ))}
            <button type="button" className="btn" onClick={() => setNote(play((TRIAL_LOOK[tribe] ?? TRIBE_LOOK[tribe])!))}>Play it</button>
          </div>
        ))}
        <button type="button" className="btn" onClick={() => { for (const { tribe } of ROWS) pick(tribe, null); bump((n) => n + 1); setNote('Back to what players see: Uncoil and Pack Run, and Green Lights on Armadiyo.'); }}>
          Back to what players see
        </button>
        {note && <div style={{ fontWeight: 700 }}>{note}</div>}
      </div>
    </div>
  );
}
