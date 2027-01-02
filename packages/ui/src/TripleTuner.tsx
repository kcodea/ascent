import { BRAID_RANGES, BRAID_SPEED, braidConfig, resetBraidConfig, setBraidValue, type BraidConfig } from './gildBraid/braidConfig';
import { replayLastBraid } from './gildBraid/braidFx';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/** DEV-only tuner for how fast three copies become one (R-FX-TRIPLE-BRAID-01). The sounds follow. Live on the next triple, or on "Play it again". */
type Key = keyof BraidConfig;
const SPECS: Record<Key, [string, TunerUnit, string]> = {
  speed: ['Overall speed', '%', 'How fast the whole effect plays. At 205 the card turns gold after 0.66 s, at 250 after 0.54 s, at 300 after 0.45 s.'],
  gap:   ['Gap between copies', 'ms', 'How long after one copy the next one leaves, counted as on the page (Overall speed shortens it too). At 0 they leave together.'],
  next:  ['Second triple waits', 'ms', 'When one action finishes two triples, how long the second waits after the first starts.'],
};
const controls: TunerControl<Key>[] = (Object.keys(SPECS) as Key[]).map((key) => {
  const [label, unit, hint] = SPECS[key], [min, max, step] = BRAID_RANGES[key];
  return { key, label, unit, hint, min, max, step };
});

export const SPEC: TunerSpec<BraidConfig> = {
  id: 'triple', // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Triple',
  note: 'dev · next triple',
  read: () => ({ ...braidConfig() }),
  write: setBraidValue,
  reset: resetBraidConfig,
  defaults: { ...BRAID_SPEED },
  controls,
  buttonsSticky: true,
  actions: [{ label: 'Play it again', hint: 'Repeats your last triple, with its sounds. Make a triple first, and keep the Gilded card in your hand or on your board.', run: () => { replayLastBraid(); } }],
};

export function TripleTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
