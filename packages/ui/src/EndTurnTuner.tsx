import {
  ETB_COLOR_KEYS, ETB_DEFAULTS, ETB_RANGES,
  getEndTurnConfig, resetEndTurnConfig, setEndTurnValue, type EndTurnConfig,
} from './endTurnConfig';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV-only tuner for the standalone END TURN diamond — placement, the gem's seat, the sheen and the
 * edge-lightning arcs. How the gem moves is locked in `gemFeel/gemSpring.ts`. Position / scale apply live through
 * `--etb-*` vars; the lightning values are read per-frame by the canvas loop. Shipping a look means pasting the
 * JSON into DEFAULTS *and* mirroring position / scale into the styles.css fallbacks.
 */
type ColorKey = (typeof ETB_COLOR_KEYS)[number];
type NumKey = Exclude<keyof EndTurnConfig, ColorKey>;

const COLOR_SET = new Set<string>(ETB_COLOR_KEYS);

/** `[label, unit, hint, group]` per key. Units are declared, never typed into the label. */
const SPECS: Record<keyof EndTurnConfig, [string, TunerUnit | undefined, string, string]> = {
  x:                ['Horizontal offset', 'px', 'Offset from the stage-pinned base point. Scales with the board.', 'Placement'],
  y:                ['Vertical offset', 'px', 'Offset from that base point. Positive moves the button down.', 'Placement'],
  scale:            ['Button size', '×', 'Overall size of the diamond.', 'Placement'],

  tipW:             ['Max width', 'px', 'How wide the label pill may get before it wraps. Narrower gives a taller, squarer pill seated under the diamond; wide enough keeps it on one line.', 'Hover tip'],
  tipX:             ['Horizontal offset', 'px', 'Nudge the pill left or right of centred under the diamond.', 'Hover tip'],
  tipY:             ['Drop below gem', 'px', 'Gap between the bottom of the diamond and the top of the pill.', 'Hover tip'],
  tipSize:          ['Text size', 'px', 'Label font size.', 'Hover tip'],
  tipLine:          ['Line spacing', '×', 'Space between the label’s lines. Only visible once it wraps.', 'Hover tip'],
  tipPadX:          ['Padding sides', 'px', 'Horizontal padding inside the pill.', 'Hover tip'],
  tipPadY:          ['Padding top/bottom', 'px', 'Vertical padding inside the pill.', 'Hover tip'],
  tipRadius:        ['Corner radius', 'px', 'How rounded the pill’s corners are.', 'Hover tip'],

  gemX:             ['Gem nudge X', 'px', 'Slide the gem overlay horizontally in its socket.', 'Gem overlay'],
  gemY:             ['Gem nudge Y', 'px', 'Slide the gem overlay vertically in its socket.', 'Gem overlay'],
  gemS:             ['Gem fit', '×', 'Size the gem to fill its socket.', 'Gem overlay'],

  sheenCycle:       ['Sweep interval', 's', 'Seconds between one sheen sweep across the gem and the next.', 'Sheen'],
  sheenAlpha:       ['Sweep strength', 'opacity', 'How bright the sheen reads as it passes.', 'Sheen'],

  boltRate:         ['Arcs per second', undefined, 'How often lightning spawns along the edges. 0 disables lightning.', 'Edge lightning'],
  boltScale:        ['Arc length', '×', 'Arc length as a fraction of one diamond edge.', 'Edge lightning'],
  boltMag:          ['Jitter', 'px', 'How violently an arc deviates from the edge it follows.', 'Edge lightning'],
  boltWidth:        ['Stroke width', 'px', 'Thickness of each arc.', 'Edge lightning'],
  boltLife:         ['Arc lifetime', 'ms', 'How long one arc lasts before fading.', 'Edge lightning'],
  boltAlpha:        ['Opacity', 'opacity', 'Arc opacity.', 'Edge lightning'],
  boltColor:        ['Colour', undefined, 'Colour of the lightning arcs.', 'Edge lightning'],
};

/**
 * Declaration order IS render order, and only ADJACENT controls sharing a group merge into one heading — so
 * each colour is listed inside its own group's run rather than collected at the end, as the old panel did.
 */
const ORDER: (keyof EndTurnConfig)[] = [
  'x', 'y', 'scale',
  'tipW', 'tipX', 'tipY', 'tipSize', 'tipLine', 'tipPadX', 'tipPadY', 'tipRadius',
  'gemX', 'gemY', 'gemS',
  'sheenCycle', 'sheenAlpha',
  'boltRate', 'boltScale', 'boltMag', 'boltWidth', 'boltLife', 'boltAlpha', 'boltColor',
];

const controls: TunerControl<Extract<keyof EndTurnConfig, string>>[] = ORDER.map((key) => {
  const [label, unit, hint, group] = SPECS[key];
  if (COLOR_SET.has(key)) {
    return { key, label, hint, group, kind: 'color' as const, min: 0, max: 0, step: 0 };
  }
  const [min, max, step] = ETB_RANGES[key as NumKey];
  return { key, label, unit, hint, group, min, max, step };
});

export const SPEC: TunerSpec<EndTurnConfig> = {
  id: 'endturnbtn',                 // FROZEN — indexes this panel's dragged position in localStorage
  title: 'End Turn Button',
  note: 'dev · live · recruit phase',
  read: getEndTurnConfig,
  write: (key, value) => setEndTurnValue(key, value),
  writeColor: (key, value) => setEndTurnValue(key, value),
  reset: resetEndTurnConfig,
  defaults: ETB_DEFAULTS,
  controls,
};

export function EndTurnTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
