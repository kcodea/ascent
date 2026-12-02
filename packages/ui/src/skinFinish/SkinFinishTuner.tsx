import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { InlinePlateCard } from '../progression/SkinCardPreview';
import { stageHost } from '../stage';
import { TunerPanel } from '../TunerPanel';
import type { TunerControl, TunerSpec } from '../tunerSchema';
import { finishSampleArt } from './skinFinishMaps';
import {
  SF_AREAS, SF_BLENDS, SF_DEFAULTS, SF_GLOSS_MOTIONS, SF_HOLO_STYLES, SF_MOTIONS, SF_SHAPES, SF_SPARK_MAX, SF_TEMPLATE_NAMES,
  getSkinFinishConfig, resetSkinFinishConfig, setSkinFinishValue, type SkinFinishConfig,
} from './skinFinishConfig';
import './skinFinish.css';

/**
 * DEV-only SKIN FINISH LAB (SPIKE): the knobs for the finishes over a minion skin's art, with the skin under test
 * (8 Bit Sylus) floating beside the panel on the game's real card at two sizes. The same finish shows on that skin
 * everywhere the game draws it, so equip it and play to see it on the board.
 */
type Key = Extract<keyof SkinFinishConfig, string>;
const sel = (key: Key, label: string, hint: string, group: string, options: readonly string[]): TunerControl<Key> =>
  ({ key, label, hint, group, kind: 'select', options, min: 0, max: 0, step: 0 }) as TunerControl<Key>;

const controls: TunerControl<Key>[] = [
  { key: 'on', label: 'Finish on', hint: 'Master switch: off shows the plain art.', group: 'All', kind: 'toggle', onValue: 1, offValue: 0, min: 0, max: 1, step: 1 },
  sel('template', 'Template', 'A named starting look. Picking one sets every knob below; moving a knob makes it custom.', 'All', SF_TEMPLATE_NAMES),

  { key: 'pk', label: 'Strength', unit: 'opacity', hint: 'How strongly the rainbow bars show. 0 removes them.', group: 'Card holo: rainbow', min: 0, max: 1, step: 0.01 },
  sel('pkBlend', 'Blend mode', 'Color-dodge is the real-foil one: it lights the art up and leaves the darks dark.', 'Card holo: rainbow', SF_BLENDS),
  sel('pkArea', 'Where it shows', 'All, the bright paint only, the subject only, or the background only. Glitter follows it.', 'Card holo: rainbow', SF_AREAS),
  { key: 'pkTravel', label: 'Travel', hint: 'How far the rainbow runs as the pointer crosses the card. More is livelier.', group: 'Card holo: rainbow', min: 0, max: 60, step: 1 },
  { key: 'pkBand', label: 'Bar width', unit: '×', hint: 'Wider or tighter rainbow bars.', group: 'Card holo: rainbow', min: 0.3, max: 4, step: 0.05 },
  { key: 'pkAngle', label: 'Bar angle', unit: '°', hint: 'Which way the bars run.', group: 'Card holo: rainbow', min: 0, max: 180, step: 1 },
  { key: 'pkContrast', label: 'Punch', unit: '×', hint: 'Contrast of the foil colours. Higher is crisper and more saturated.', group: 'Card holo: rainbow', min: 0.6, max: 3, step: 0.05 },

  { key: 'glitter', label: 'Glitter', unit: 'opacity', hint: 'Flecks that change colour as the card tilts. 0 removes them.', group: 'Card holo: glitter, glare, tilt', min: 0, max: 1, step: 0.01 },
  { key: 'glitterSize', label: 'Fleck size', unit: '%', hint: 'Size of the fleck pattern, as a share of the picture. Smaller is finer.', group: 'Card holo: glitter, glare, tilt', min: 12, max: 120, step: 1 },
  { key: 'glare', label: 'Glare', unit: 'opacity', hint: 'The white hot spot under the pointer. 0 removes it.', group: 'Card holo: glitter, glare, tilt', min: 0, max: 1, step: 0.01 },
  sel('glareBlend', 'Glare blend', 'Overlay keeps the art readable; screen is a harder white.', 'Card holo: glitter, glare, tilt', SF_BLENDS),
  { key: 'glareSize', label: 'Glare size', unit: '%', hint: 'The hot spot width, as a share of the picture.', group: 'Card holo: glitter, glare, tilt', min: 30, max: 260, step: 2 },
  { key: 'tilt', label: 'Tilt', unit: '°', hint: 'How far the preview card turns toward the pointer. The lab preview only.', group: 'Card holo: glitter, glare, tilt', min: 0, max: 30, step: 1 },

  { key: 'holo', label: 'Strength', unit: 'opacity', hint: 'How strongly the foil shows. 0 removes it.', group: 'Extra: soft foil wash', min: 0, max: 1, step: 0.01 },
  sel('holoStyle', 'Foil', 'Pearl, gold and opal are the pack card faces\' foils; rainbow is a full spectrum.', 'Extra: soft foil wash', SF_HOLO_STYLES),
  sel('holoBlend', 'Blend mode', 'How the foil mixes with the art. Screen keeps hues clean; color-dodge is hotter.', 'Extra: soft foil wash', SF_BLENDS),
  sel('holoArea', 'Where it shows', 'All = the whole picture. Highlights = only the bright paint (gold, eyes, glows).', 'Extra: soft foil wash', SF_AREAS),
  sel('holoMotion', 'Motion', 'Drift = a slow sway on its own. Pointer = leans with the pointer over the card.', 'Extra: soft foil wash', SF_MOTIONS),
  { key: 'holoSpeed', label: 'Drift time', unit: 's', hint: 'Seconds for one sway. Higher is slower.', group: 'Extra: soft foil wash', min: 1.5, max: 20, step: 0.5 },
  { key: 'holoAngle', label: 'Band angle', unit: '°', hint: 'Which way the foil bands run.', group: 'Extra: soft foil wash', min: 0, max: 180, step: 1 },
  { key: 'holoBand', label: 'Band width', unit: '×', hint: 'Wider or tighter foil bands.', group: 'Extra: soft foil wash', min: 0.4, max: 3, step: 0.05 },

  { key: 'gloss', label: 'Strength', unit: 'opacity', hint: 'How bright the band of light is. 0 removes it.', group: 'Gloss band and edges', min: 0, max: 1, step: 0.01 },
  sel('glossMotion', 'Motion', 'Pointer = the band sits under the pointer, only while it is on the card. Sweep = a timed pass.', 'Gloss band and edges', SF_GLOSS_MOTIONS),
  sel('glossBlend', 'Blend mode', 'How the band mixes with the art.', 'Gloss band and edges', SF_BLENDS),
  { key: 'glossCycle', label: 'Cycle', unit: 's', hint: 'Seconds between sweeps (the sweep itself is under half of it).', group: 'Gloss band and edges', min: 1.5, max: 14, step: 0.5 },
  { key: 'glossWidth', label: 'Width', unit: '%', hint: 'The band\'s width, as a share of the picture.', group: 'Gloss band and edges', min: 8, max: 120, step: 1 },
  { key: 'edge', label: 'Edge catch', unit: 'opacity', hint: 'How brightly the art\'s edges light up as the band passes. 0 removes it.', group: 'Gloss band and edges', min: 0, max: 1, step: 0.01 },

  { key: 'emboss', label: 'Strength', unit: 'opacity', hint: 'How deep the pressed, embossed look is. 0 removes it.', group: 'Extra: emboss', min: 0, max: 1, step: 0.01 },
  sel('embossBlend', 'Blend mode', 'Overlay is the natural one; hard-light is punchier, soft-light gentler.', 'Extra: emboss', SF_BLENDS),

  { key: 'sparkle', label: 'Strength', unit: 'opacity', hint: 'How bright the sparkles are. 0 removes them.', group: 'Extra: sparkles', min: 0, max: 1, step: 0.01 },
  { key: 'sparkleCount', label: 'How many', hint: 'How many sparkles twinkle on the picture.', group: 'Extra: sparkles', min: 0, max: SF_SPARK_MAX, step: 1 },
  sel('sparkleShape', 'Shape', 'Pixel = a blocky plus that steps like a sprite. Star = a soft four-point glint.', 'Extra: sparkles', SF_SHAPES),
  { key: 'sparkleSize', label: 'Size', unit: '×', hint: 'Sparkle size.', group: 'Extra: sparkles', min: 0.3, max: 3, step: 0.05 },
  { key: 'sparkleSpeed', label: 'Twinkle time', unit: 's', hint: 'Seconds per twinkle. Higher is slower.', group: 'Extra: sparkles', min: 0.6, max: 8, step: 0.1 },
];

export const SPEC: TunerSpec<SkinFinishConfig> = {
  id: 'skinfinish',
  title: 'Skin Finish Lab',
  note: 'spike · live',
  read: getSkinFinishConfig,
  write: (key, value) => setSkinFinishValue(key, value),
  writeColor: (key, value) => setSkinFinishValue(key, value),
  reset: resetSkinFinishConfig,
  defaults: SF_DEFAULTS,
  controls,
};

/** A preview cell that turns its card toward the pointer. The cell's rect is read once per hover. */
function TiltCell({ small, children }: { small?: boolean; children: ReactNode }): JSX.Element {
  const st = useRef<{ rect: DOMRect | null; raf: number; x: number; y: number }>({ rect: null, raf: 0, x: 0, y: 0 });
  const move = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const el = e.currentTarget, s = st.current;
    s.rect ??= el.getBoundingClientRect();
    s.x = e.clientX; s.y = e.clientY;
    if (s.raf) return;
    s.raf = requestAnimationFrame(() => {
      s.raf = 0;
      const r = s.rect;
      if (!r || !r.width || !r.height) return;
      el.style.setProperty('--tx', String(Math.min(1, Math.max(0, (s.x - r.left) / r.width))));
      el.style.setProperty('--ty', String(Math.min(1, Math.max(0, (s.y - r.top) / r.height))));
    });
  };
  const leave = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const s = st.current;
    if (s.raf) { cancelAnimationFrame(s.raf); s.raf = 0; }
    s.rect = null;
    e.currentTarget.style.removeProperty('--tx');
    e.currentTarget.style.removeProperty('--ty');
  };
  return (
    <div className={small ? 'sf-lab-cell sf-lab-small' : 'sf-lab-cell'} onPointerMove={move} onPointerLeave={leave}>
      <div className="sf-lab-tilt">{children}</div>
    </div>
  );
}

function LabPreview(): JSX.Element | null {
  const sample = finishSampleArt();
  if (!sample) return null;
  return createPortal(
    <div className="sf-lab-preview" data-sf-lab="preview">
      <div className="sf-lab-row">
        <TiltCell><InlinePlateCard cardId={sample.cardId} plate={null} art={sample.art} /></TiltCell>
        <TiltCell small><InlinePlateCard cardId={sample.cardId} plate={null} art={sample.art} /></TiltCell>
      </div>
      <div className="sf-lab-cap">8 Bit Sylus · move the pointer over a card to tilt it</div>
    </div>,
    stageHost(),
  );
}

export function SkinFinishTuner(): JSX.Element {
  return (
    <>
      <TunerPanel spec={SPEC} />
      <LabPreview />
    </>
  );
}
