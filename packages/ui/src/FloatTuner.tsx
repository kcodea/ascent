import { FLOAT_DEFAULTS, FLOAT_RANGES, getFloatConfig, resetFloatConfig, setFloatValue, type FloatConfig } from './floatConfig';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV-only tuner for the combat damage floats — the −N pills that pop over a struck unit. Values write to CSS
 * variables live, so the NEXT float shows the change; start a fight to watch one.
 *
 * "Copy values" grabs the JSON, but shipping a look here means pasting the values back as the CSS FALLBACKS in
 * styles.css (`.float`, `.float.dmg`, `@keyframes floatup`) — not into a config DEFAULTS block like most
 * tuners. That asymmetry is easy to forget, so it is stated on the panel itself via the note below.
 *
 * LANGUAGE. `rise` read "rise (0=stuck)", cramming the most important fact about the control into a
 * parenthetical in its name; that belongs in the hint, where there is room to say what 0 actually does.
 */
const SPECS: Record<keyof FloatConfig, [string, TunerUnit | undefined, string, string]> = {
  size:    ['Number size', 'px', 'Size of an ordinary float, such as a heal or a buff number.', 'Size'],
  dmgSize: ['Damage number size', 'px', 'Size of a damage float specifically — usually larger, so hits read louder than heals.', 'Size'],

  durMs:   ['Time on screen', 'ms', 'How long a float lasts from pop to fully faded.', 'Motion'],
  pop:     ['Pop overshoot', '×', 'How far past full size the number punches at the top of its pop. 1 is no overshoot at all.', 'Motion'],
  popMs:   ['Pop length', 'ms', 'How long the spring/bounce takes on its own — independent of Time on screen. Shorter is a snappier punch; longer is a lazier bounce. Keep it below Time on screen.', 'Motion'],
  rise:    ['Rise distance', 'px', 'How far the number drifts upward before fading. 0 keeps it stuck to the card, holding and fading in place.', 'Motion'],

  inScale: ['Entry size', '×', 'How small the number starts before it pops in. Smaller is a snappier punch.', 'Entry'],
  inY:     ['Entry drop', 'px', 'How far below its resting spot the number starts.', 'Entry'],

  splashImg:      ['Burst art', undefined, 'Which golden-burst PNG sits behind the damage number.', 'Splash'],
  splashEm:       ['Splash size', '×', 'Size of the golden burst behind the damage number, as a multiple of the number height.', 'Splash'],
  splashX:        ['Splash X', 'px', 'Nudge the burst left/right relative to the number.', 'Splash'],
  splashY:        ['Splash Y', 'px', 'Nudge the burst up/down relative to the number.', 'Splash'],
  numStroke:      ['Number outline', 'px', 'Thickness of the dark outline around the damage digits — helps them read over the bright burst. 0 = no outline.', 'Splash'],
  numStrokeColor: ['Outline colour', undefined, 'Colour of the damage-number outline.', 'Splash'],
  rotRandom:      ['Random rotation', undefined, 'Give each damage splash a random tilt so repeated hits look varied. The angle is fixed per hit (it never spins).', 'Splash'],
  rotRange:       ['Rotation range', '°', 'Maximum tilt (±) applied to the splash when Random rotation is on.', 'Splash'],

  numX:           ['Number X', 'px', 'Nudge the whole damage number (burst included) left/right from the card centre.', 'Position'],
  numY:           ['Number Y', 'px', 'Nudge the whole damage number (burst included) up/down from the card centre.', 'Position'],

  dmgSizeMassive: ['Damage size, big hit', 'px', 'Size of the damage number on a hit of 500 and up. A small hit uses Damage number size; hits in between grow between the two.', 'By hit size'],
  popMassive:     ['Pop overshoot, big hit', '×', 'How far the number punches past full size on a hit of 500 and up.', 'By hit size'],
  popMsMassive:   ['Pop length, big hit', 'ms', 'How long the pop takes on a hit of 500 and up. Shorter is a harder snap.', 'By hit size'],
};

/** Declaration order IS render order, and controls sharing a group render together under its heading. */
const ORDER: (keyof FloatConfig)[] = ['size', 'dmgSize', 'durMs', 'pop', 'popMs', 'rise', 'inScale', 'inY', 'numX', 'numY', 'splashImg', 'splashEm', 'splashX', 'splashY', 'numStroke', 'numStrokeColor', 'rotRandom', 'rotRange', 'dmgSizeMassive', 'popMassive', 'popMsMassive'];

const SPLASH_IMG_OPTIONS = ['1', '2'] as const;
const SPLASH_IMG_LABELS: Record<string, string> = { '1': 'Rounded', '2': 'Spiky' };

const controls: TunerControl<Extract<keyof FloatConfig, string>>[] = ORDER.map((key) => {
  const [label, unit, hint, group] = SPECS[key];
  if (key === 'numStrokeColor') return { key, label, hint, group, kind: 'color', min: 0, max: 0, step: 0 };
  if (key === 'splashImg') return { key, label, hint, group, kind: 'select', options: SPLASH_IMG_OPTIONS, optionLabels: SPLASH_IMG_LABELS, min: 0, max: 0, step: 0 };
  // The colour + select keys returned above, narrowing `key` to exactly FLOAT_RANGES's numeric keys.
  const [min, max, step] = FLOAT_RANGES[key];
  if (key === 'rotRandom') return { key, label, hint, group, kind: 'toggle', onValue: 1, offValue: 0, onOffLabels: ['on', 'off'] as [string, string], min, max, step };
  return { key, label, unit, hint, group, min, max, step };
});

export const SPEC: TunerSpec<FloatConfig> = {
  id: 'float',                      // FROZEN — indexes this panel's dragged position in localStorage
  title: 'Damage Float',
  note: 'dev · next float · drag',
  read: getFloatConfig,
  write: setFloatValue,
  writeColor: setFloatValue,
  reset: resetFloatConfig,
  defaults: FLOAT_DEFAULTS,
  controls,
};

export function FloatTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
