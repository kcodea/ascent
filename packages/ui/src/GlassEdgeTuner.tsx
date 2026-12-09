import { useState } from 'react';
import { GLASS_EDGE_DEFAULTS, glassEdge, setGlassEdge, type GlassEdge } from './glassEdge';
import { useDraggablePanel } from './useDraggablePanel';

/**
 * DEV-only: live sliders for the glass edge on oval minions (glassEdge.ts). Every minion on screen updates as a
 * slider moves; the values are remembered in this browser. "Copy values" puts them on the clipboard so they can be
 * made the shipped defaults. The painted highlight and shadow are baked frame images and are NOT tuned here.
 */
const ROWS: { key: keyof GlassEdge; label: string; hint: string; min: number; max: number; step: number }[] = [
  { key: 'refraction', label: 'Refraction', hint: 'how hard the art bends at the ring', min: 0, max: 0.5, step: 0.005 },
  { key: 'dispersion', label: 'Dispersion', hint: 'colour fringing (0 = none)', min: 0, max: 0.8, step: 0.01 },
  { key: 'reach', label: 'Splay', hint: 'how far in from the ring the bend starts', min: 0.03, max: 0.6, step: 0.005 },
  { key: 'curve', label: 'Depth curve', hint: '1 = even, higher = piled up at the ring', min: 0.4, max: 4, step: 0.05 },
];

export function GlassEdgeTuner(): JSX.Element {
  const [g, setG] = useState<GlassEdge>(glassEdge());
  const [note, setNote] = useState('');
  // The floating, draggable DEV panel frame every tuner uses (the key MUST match DevMenu's, so its ✕ closes it).
  const { panelRef, headerPointerDown, panelStyle } = useDraggablePanel('glassedge');
  const change = (next: Partial<GlassEdge>): void => { setGlassEdge(next); setG(glassEdge()); setNote(''); };
  return (
    <div className="sfxmix tunerpanel" ref={panelRef} style={{ minWidth: 380, ...panelStyle }}>
      <div className="sfxmix-h drag" onPointerDown={headerPointerDown}>Glass Edge</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 10, fontSize: 13 }}>
        {ROWS.map((r) => (
          <label key={r.key} style={{ display: 'grid', gridTemplateColumns: '96px 1fr 52px', alignItems: 'center', gap: 8 }}>
            <span>{r.label}</span>
            <input type="range" min={r.min} max={r.max} step={r.step} value={g[r.key]} aria-description={r.hint}
              onChange={(e) => change({ [r.key]: Number(e.target.value) })} />
            <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{g[r.key].toFixed(r.step < 0.01 ? 3 : 2)}</span>
            <span style={{ gridColumn: '1 / -1', opacity: 0.6, fontSize: 11, marginTop: -6 }}>{r.hint}</span>
          </label>
        ))}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="btn" onClick={() => change(GLASS_EDGE_DEFAULTS)}>Reset</button>
          <button type="button" className="btn" onClick={() => { void navigator.clipboard?.writeText(JSON.stringify(g)); setNote('Copied'); }}>Copy values</button>
          <span style={{ opacity: 0.8 }}>{note}</span>
        </div>
        <div style={{ opacity: 0.6, fontSize: 11 }}>Highlights and shadow are baked into the frame image and are not tuned here.</div>
      </div>
    </div>
  );
}
