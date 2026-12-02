import { createPortal } from 'react-dom';
import { InlinePlateCard } from '../progression/SkinCardPreview';
import { stageHost } from '../stage';
import { TunerPanel } from '../TunerPanel';
import type { TunerControl, TunerSpec } from '../tunerSchema';
import { finishSampleArt } from './skinFinishMaps';
import {
  SF_AREAS, SF_BLENDS, SF_DEFAULTS, SF_HOLO_STYLES, SF_MOTIONS, SF_SHAPES, SF_SPARK_MAX,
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

  { key: 'holo', label: 'Strength', unit: 'opacity', hint: 'How strongly the foil shows. 0 removes it.', group: 'Holo foil', min: 0, max: 1, step: 0.01 },
  sel('holoStyle', 'Foil', 'Pearl, gold and opal are the pack card faces\' foils; rainbow is a full spectrum.', 'Holo foil', SF_HOLO_STYLES),
  sel('holoBlend', 'Blend mode', 'How the foil mixes with the art. Screen keeps hues clean; color-dodge is hotter.', 'Holo foil', SF_BLENDS),
  sel('holoArea', 'Where it shows', 'All = the whole picture. Highlights = only the bright paint (gold, eyes, glows).', 'Holo foil', SF_AREAS),
  sel('holoMotion', 'Motion', 'Drift = a slow sway on its own. Pointer = leans with the pointer over the card.', 'Holo foil', SF_MOTIONS),
  { key: 'holoSpeed', label: 'Drift time', unit: 's', hint: 'Seconds for one sway. Higher is slower.', group: 'Holo foil', min: 1.5, max: 20, step: 0.5 },
  { key: 'holoAngle', label: 'Band angle', unit: '°', hint: 'Which way the foil bands run.', group: 'Holo foil', min: 0, max: 180, step: 1 },
  { key: 'holoBand', label: 'Band width', unit: '×', hint: 'Wider or tighter foil bands.', group: 'Holo foil', min: 0.4, max: 3, step: 0.05 },

  { key: 'gloss', label: 'Strength', unit: 'opacity', hint: 'How bright the band of light is. 0 removes it.', group: 'Gloss band', min: 0, max: 1, step: 0.01 },
  sel('glossBlend', 'Blend mode', 'How the band mixes with the art.', 'Gloss band', SF_BLENDS),
  { key: 'glossCycle', label: 'Cycle', unit: 's', hint: 'Seconds between sweeps (the sweep itself is under half of it).', group: 'Gloss band', min: 1.5, max: 14, step: 0.5 },
  { key: 'glossWidth', label: 'Width', unit: '%', hint: 'The band\'s width, as a share of the picture.', group: 'Gloss band', min: 8, max: 120, step: 1 },
  { key: 'edge', label: 'Edge catch', unit: 'opacity', hint: 'How brightly the art\'s edges light up as the band passes. 0 removes it.', group: 'Gloss band', min: 0, max: 1, step: 0.01 },

  { key: 'emboss', label: 'Strength', unit: 'opacity', hint: 'How deep the pressed, embossed look is. 0 removes it.', group: 'Emboss', min: 0, max: 1, step: 0.01 },
  sel('embossBlend', 'Blend mode', 'Overlay is the natural one; hard-light is punchier, soft-light gentler.', 'Emboss', SF_BLENDS),

  { key: 'sparkle', label: 'Strength', unit: 'opacity', hint: 'How bright the sparkles are. 0 removes them.', group: 'Sparkles', min: 0, max: 1, step: 0.01 },
  { key: 'sparkleCount', label: 'How many', hint: 'How many sparkles twinkle on the picture.', group: 'Sparkles', min: 0, max: SF_SPARK_MAX, step: 1 },
  sel('sparkleShape', 'Shape', 'Pixel = a blocky plus that steps like a sprite. Star = a soft four-point glint.', 'Sparkles', SF_SHAPES),
  { key: 'sparkleSize', label: 'Size', unit: '×', hint: 'Sparkle size.', group: 'Sparkles', min: 0.3, max: 3, step: 0.05 },
  { key: 'sparkleSpeed', label: 'Twinkle time', unit: 's', hint: 'Seconds per twinkle. Higher is slower.', group: 'Sparkles', min: 0.6, max: 8, step: 0.1 },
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

function LabPreview(): JSX.Element | null {
  const sample = finishSampleArt();
  if (!sample) return null;
  return createPortal(
    <div className="sf-lab-preview" data-sf-lab="preview">
      <div className="sf-lab-row">
        <div className="sf-lab-cell"><InlinePlateCard cardId={sample.cardId} plate={null} art={sample.art} /></div>
        <div className="sf-lab-cell sf-lab-small"><InlinePlateCard cardId={sample.cardId} plate={null} art={sample.art} /></div>
      </div>
      <div className="sf-lab-cap">8 Bit Sylus · Collection size and board size</div>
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
