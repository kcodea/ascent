import { useState } from 'react';
import { GLASS_EDGE_DEFAULTS, GLASS_EDGE_ON, GLASS_LOOK_DEFAULTS, glassEdge, glassLook, setGlassEdge, setGlassLook, type GlassEdge } from './glassEdge';
import type { GlassLook } from './minionFrame/glassPaint.js';
import { GLASS_PLATE_DEFAULTS, glassPlate, setGlassPlate, type GlassPlate } from './glassPlate';
import { lensSupported, spawnLens, type LensProfile } from './glassLens';
import { useDraggablePanel } from './useDraggablePanel';

/**
 * DEV-only: live sliders for the glass on oval minions (glassEdge.ts). Every minion on screen updates as a slider
 * moves; the values are remembered in this browser. Two groups:
 *  · Edge: the bent, colour-fringed copy of the art under the bevel (an SVG filter, live in play too).
 *  · Light and shadow: the highlights and the dark edge. In play these are a baked image; here they are repainted in
 *    the browser, so the numbers must be baked (`npm run frames:build`) before they ship.
 * "Copy values" puts everything on the clipboard so it can be made the shipped look.
 */
interface Row<K extends string> { key: K; label: string; hint: string; min: number; max: number; step: number }
const EDGE: Row<keyof GlassEdge>[] = [
  { key: 'refraction', label: 'Refraction', hint: 'how hard the art bends at the ring', min: 0, max: 0.5, step: 0.005 },
  { key: 'dispersion', label: 'Dispersion', hint: 'colour fringing (0 = none)', min: 0, max: 0.8, step: 0.01 },
  { key: 'reach', label: 'Splay', hint: 'how far in from the ring the bend starts', min: 0.03, max: 0.6, step: 0.005 },
  { key: 'curve', label: 'Depth curve', hint: '1 = even, higher = piled up at the ring', min: 0.4, max: 4, step: 0.05 },
];
const LOOK: Row<keyof GlassLook>[] = [
  { key: 'angle', label: 'Light angle', hint: 'degrees from straight up; negative = light from the left', min: -180, max: 180, step: 1 },
  { key: 'intensity', label: 'Light', hint: 'strength of the highlights (1 = as built)', min: 0, max: 2, step: 0.01 },
  { key: 'darkness', label: 'Shadow', hint: 'strength of the dark edge (1 = as built)', min: 0, max: 2, step: 0.01 },
  { key: 'reach', label: 'Shadow reach', hint: 'how far in from the ring the shadow runs', min: 5, max: 160, step: 1 },
];

// The Simple Glass card plate spike (glassPlate.ts): bends the live board behind the card at the plate's edge.
const PLATE: Row<Exclude<keyof GlassPlate, 'on'>>[] = [
  { key: 'refraction', label: 'Refraction', hint: 'how hard the board behind bends at the plate edge', min: 0, max: 0.6, step: 0.005 },
  { key: 'reach', label: 'Splay', hint: 'how far in from the edge the bend starts', min: 0.05, max: 1, step: 0.01 },
  { key: 'curve', label: 'Depth curve', hint: '1 = even, higher = piled up at the edge', min: 0.4, max: 4, step: 0.05 },
  { key: 'dispersion', label: 'Dispersion', hint: 'colour fringing (0 = none, and the cheapest)', min: 0, max: 0.8, step: 0.01 },
  { key: 'blur', label: 'Frost', hint: 'blur over the top, in px (the shipped plate is 7)', min: 0, max: 20, step: 0.5 },
];

// Test lenses (glassLens.ts): fire one at the middle of the window to judge a look before an effect uses it.
interface LensTest { size: number; refraction: number; dispersion: number; duration: number }
const LENS_TEST: LensTest = { size: 520, refraction: 0.18, dispersion: 0, duration: 700 };
const LENS: Row<keyof LensTest>[] = [
  { key: 'size', label: 'Size', hint: 'width at full size, in screen px (cost grows with area)', min: 120, max: 1400, step: 10 },
  { key: 'refraction', label: 'Refraction', hint: 'how hard the lens bends what is behind it', min: 0, max: 0.6, step: 0.005 },
  { key: 'dispersion', label: 'Dispersion', hint: 'colour fringing (0 = none, and the cheapest)', min: 0, max: 0.8, step: 0.01 },
  { key: 'duration', label: 'Life', hint: 'how long it lasts, in ms', min: 150, max: 3000, step: 50 },
];
const LENS_SHOTS: { profile: LensProfile; label: string; from: number; to: number }[] = [
  { profile: 'ring', label: 'Ripple', from: 0.15, to: 1 },
  { profile: 'dome', label: 'Bead', from: 0.6, to: 1 },
  { profile: 'edge', label: 'Glass disc', from: 1, to: 1 },
];

function Slider<K extends string>({ row, value, onChange }: { row: Row<K>; value: number; onChange: (v: number) => void }): JSX.Element {
  return (
    <label style={{ display: 'grid', gridTemplateColumns: '96px 1fr 52px', alignItems: 'center', gap: 8 }}>
      <span>{row.label}</span>
      <input type="range" min={row.min} max={row.max} step={row.step} value={value} aria-description={row.hint}
        onChange={(e) => onChange(Number(e.target.value))} />
      <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{row.step >= 1 ? value : value.toFixed(row.step < 0.01 ? 3 : 2)}</span>
      <span style={{ gridColumn: '1 / -1', opacity: 0.6, fontSize: 11, marginTop: -6 }}>{row.hint}</span>
    </label>
  );
}

export function GlassEdgeTuner(): JSX.Element {
  const [g, setG] = useState<GlassEdge>(glassEdge());
  const [l, setL] = useState<GlassLook>(glassLook());
  const [p, setP] = useState<GlassPlate>(glassPlate());
  const [t, setT] = useState<LensTest>(LENS_TEST);
  const [note, setNote] = useState('');
  // The floating, draggable DEV panel frame every tuner uses (the key MUST match DevMenu's, so its ✕ closes it).
  const { panelRef, headerPointerDown, panelStyle } = useDraggablePanel('glassedge');
  const edge = (next: Partial<GlassEdge>): void => { setGlassEdge(next); setG(glassEdge()); setNote(''); };
  const lookTo = (next: Partial<GlassLook>): void => { setGlassLook(next); setL(glassLook()); setNote(''); };
  const plateTo = (next: Partial<GlassPlate>): void => { setGlassPlate(next); setP(glassPlate()); setNote(''); };
  const head = { fontWeight: 700, opacity: 0.85, marginTop: 2 } as const;
  return (
    <div className="sfxmix tunerpanel" ref={panelRef} style={{ minWidth: 380, ...panelStyle }}>
      <div className="sfxmix-h drag" onPointerDown={headerPointerDown}>Glass Edge</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, padding: 10, fontSize: 13 }}>
        {GLASS_EDGE_ON && <div style={head}>Edge</div>}
        {GLASS_EDGE_ON && EDGE.map((r) => <Slider key={r.key} row={r} value={g[r.key]} onChange={(v) => edge({ [r.key]: v })} />)}
        <div style={head}>Light and shadow</div>
        {LOOK.map((r) => <Slider key={r.key} row={r} value={l[r.key]} onChange={(v) => lookTo({ [r.key]: v })} />)}
        <div style={head}>Simple Glass plate (spike)</div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={p.on} onChange={(e) => plateTo({ on: e.target.checked })} />
          <span>Refract the board behind Simple Glass cards</span>
        </label>
        {p.on && PLATE.map((r) => <Slider key={r.key} row={r} value={p[r.key]} onChange={(v) => plateTo({ [r.key]: v })} />)}
        <div style={head}>Test lens</div>
        {LENS.map((r) => <Slider key={r.key} row={r} value={t[r.key]} onChange={(v) => setT({ ...t, [r.key]: v })} />)}
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {LENS_SHOTS.map((shot) => (
            <button key={shot.profile} type="button" className="btn" disabled={!lensSupported()}
              onClick={() => { const made = spawnLens({ profile: shot.profile, x: window.innerWidth / 2, y: window.innerHeight / 2, width: t.size, refraction: t.refraction, dispersion: t.dispersion, duration: t.duration, from: shot.from, to: shot.to, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', z: 9000 /* over whatever screen is up, so the test shows anywhere */ }); setNote(made ? '' : 'Not fired: too many alive, or reduced motion is on'); }}>
              {shot.label}
            </button>
          ))}
          {!lensSupported() && <span style={{ opacity: 0.8 }}>This browser cannot bend the page.</span>}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button type="button" className="btn" onClick={() => { edge(GLASS_EDGE_DEFAULTS); lookTo(GLASS_LOOK_DEFAULTS); plateTo({ ...GLASS_PLATE_DEFAULTS, on: p.on }); }}>Reset</button>
          <button type="button" className="btn" onClick={() => { void navigator.clipboard?.writeText(JSON.stringify({ edge: g, look: l, plate: p, lens: t })); setNote('Copied'); }}>Copy values</button>
          <span style={{ opacity: 0.8 }}>{note}</span>
        </div>
        <div style={{ opacity: 0.6, fontSize: 11 }}>Light and shadow are a live preview here; they need a frame rebuild before they ship.</div>
      </div>
    </div>
  );
}
