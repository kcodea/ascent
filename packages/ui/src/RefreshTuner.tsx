import {
  RFB_COLOR_KEYS, RFB_DEFAULTS, RFB_RANGES,
  getRefreshConfig, resetRefreshConfig, setRefreshValue, type RefreshConfig,
} from './refreshConfig';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV-only tuner for the REFRESH crystal. Mirrors the Tavern Up tuner dial-for-dial minus the gem/pip seats,
 * which do not exist on a single-piece art: placement, the label pill and cost-coin seats, the shine (the hero swap wears it; a press plays `refresh` in moveFx/looks.ts), and the disabled dim — all live via `--rfb-*` vars. Shipping a
 * look means pasting the JSON into DEFAULTS *and* mirroring it into the styles.css fallbacks.
 *
 * The press spin and shockwave rings were dropped in 2026-07 (owner), so those dials are absent rather than
 * sitting at 0 — worth knowing before wondering where they went.
 *
 * WHY THIS FILE IS SHAPED DIFFERENTLY from the earlier migrations: it has colour controls spread across
 * different groups (cost coin, shine). The previous panels split their keys into
 * hand-maintained "before the colour" and "after the colour" arrays, which does not survive that. Here ONE
 * ordered list holds every key and the kind is derived from whether the key is a colour. That is the pattern
 * the remaining panels should follow.
 *
 * Note the original rendered every colour in a block at the very bottom, so "cost coin · colour" sat nowhere
 * near "cost coin · x / y / size". Each colour now sits in its own section.
 */
type ColorKey = (typeof RFB_COLOR_KEYS)[number];
type NumKey = Exclude<keyof RefreshConfig, ColorKey>;

const COLOR_SET = new Set<string>(RFB_COLOR_KEYS);

/** `[label, unit, hint, group]` per key. Units are declared, never typed into the label. */
const SPECS: Record<keyof RefreshConfig, [string, TunerUnit | undefined, string, string]> = {
  x:              ['Horizontal offset', 'px', 'Offset from the stage-pinned base point. Scales with the board.', 'Placement'],
  y:              ['Vertical offset', 'px', 'Offset from that base point. Positive moves the button down.', 'Placement'],
  scale:          ['Button size', '×', 'Overall size of the button.', 'Placement'],

  labelY:         ['Vertical position', 'px', 'Where the label pill sits relative to the crystal.', 'Label pill'],
  labelS:         ['Size', '×', 'Size of the label pill.', 'Label pill'],

  costX:          ['Horizontal position', 'px', 'Nudges the cost coin sideways.', 'Cost coin'],
  costY:          ['Vertical position', 'px', 'Nudges the cost coin vertically.', 'Cost coin'],
  costS:          ['Size', '×', 'Size of the cost coin.', 'Cost coin'],
  costColor:      ['Colour', undefined, 'Cost coin colour when the refresh costs Gold.', 'Cost coin'],
  costFreeColor:  ['Colour when free', undefined, 'Cost coin colour when the refresh is free, so free reads differently at a glance.', 'Cost coin'],

  shineMs:        ['Duration', 'ms', 'How long the shine flare lasts ', 'Shine'],
  shineAlpha:     ['Opacity', 'opacity', 'Peak brightness of the flare.', 'Shine'],
  shineSize:      ['Spread', '×', 'How far the flare spreads from the crystal.', 'Shine'],
  shineBlur:      ['Softness', 'px', 'Blur radius of the flare.', 'Shine'],
  shineColor:     ['Colour', undefined, 'Colour of the click flare.', 'Shine'],

  artDim:         ['Art dim when disabled', 'opacity', 'Crystal opacity while a refresh is unaffordable. 1 never dims.', 'Disabled state'],
};

/**
 * Declaration order IS render order, and only ADJACENT controls sharing a group merge into one heading — so
 * every colour is listed inside its own group's run rather than collected at the end.
 */
const ORDER: (keyof RefreshConfig)[] = [
  'x', 'y', 'scale',
  'labelY', 'labelS',
  'costX', 'costY', 'costS', 'costColor', 'costFreeColor',
  'shineMs', 'shineAlpha', 'shineSize', 'shineBlur', 'shineColor',
  'artDim',
];

const controls: TunerControl<Extract<keyof RefreshConfig, string>>[] = ORDER.map((key) => {
  const [label, unit, hint, group] = SPECS[key];
  if (COLOR_SET.has(key)) {
    return { key, label, hint, group, kind: 'color' as const, min: 0, max: 0, step: 0 };
  }
  const [min, max, step] = RFB_RANGES[key as NumKey];
  return { key, label, unit, hint, group, min, max, step };
});

export const SPEC: TunerSpec<RefreshConfig> = {
  id: 'refreshbtn',                 // FROZEN — indexes this panel's dragged position in localStorage
  title: 'Refresh',
  note: 'dev · live · hover/press it',
  read: getRefreshConfig,
  write: (key, value) => setRefreshValue(key, value),
  writeColor: (key, value) => setRefreshValue(key, value),
  reset: resetRefreshConfig,
  defaults: RFB_DEFAULTS,
  controls,
};

export function RefreshTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
