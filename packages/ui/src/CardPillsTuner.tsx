import {
  CARD_PILLS_COLOR_KEYS, CARD_PILLS_RANGES, PILLS_DEFAULTS,
  getCardPillsConfig, resetCardPillsConfig, setCardPillsColor, setCardPillsValue,
  type CardPillsColorKey, type CardPillsConfig, type CardPillsNumKey,
} from './cardPillsConfig';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV-only tuner for the CARD PILLS — the cost coin, the tier badge, the Spell/Ruby type pill and the ×N
 * multicast badge. Each gets its own offset and size so they can be seated INDEPENDENTLY (owner ask); nothing
 * here is shared between them. Applies live through the composed `--cpl-*` vars — no reload, no re-render.
 *
 * WHY SO MANY NEAR-DUPLICATE CONTROLS. The tier badge needs separate seats per FRAME
 * SHAPE, because the shapes put their top edge in different places: the generic oval, the square spell frame, the
 * heater Taunt shield, and the circle. Twelve of these controls are the same three dials repeated across those
 * four shapes, which is why they are grouped by shape rather than by dial — otherwise "x" appears four times in a
 * row with nothing to distinguish it.
 *
 * The ×N badge fill is the SINGLE colour its minted gradient is mixed from — its highlight and shade are derived,
 * not separate dials.
 */
const COLOR_SET = new Set<string>(CARD_PILLS_COLOR_KEYS);

const SPECS: Record<keyof CardPillsConfig, [string, TunerUnit | undefined, string, string]> = {
  costX:      ['Horizontal', 'px', 'Nudges the cost coin sideways.', 'Cost coin'],
  costY:      ['Vertical', 'px', 'Nudges the cost coin vertically.', 'Cost coin'],
  costScale:  ['Size', '×', 'Size of the cost coin.', 'Cost coin'],

  tierX:      ['Horizontal', 'px', 'Nudges the tier badge sideways on the generic oval frame.', 'Tier badge · oval frame'],
  tierY:      ['Vertical', 'px', 'Nudges them vertically on the oval frame.', 'Tier badge · oval frame'],
  tierScale:  ['Size', '×', 'Badge size on the oval frame.', 'Tier badge · oval frame'],

  stierX:     ['Horizontal', 'px', 'Nudges the tier badge sideways on the square spell frame.', 'Tier badge · spell frame'],
  stierY:     ['Vertical', 'px', 'Nudges them vertically on the spell frame.', 'Tier badge · spell frame'],
  stierScale: ['Size', '×', 'Badge size on the spell frame.', 'Tier badge · spell frame'],

  ttierX:     ['Horizontal', 'px', 'Nudges the tier badge sideways on the heater Taunt shield.', 'Tier badge · Taunt shield'],
  ttierY:     ['Vertical', 'px', 'Nudges them vertically on the Taunt shield.', 'Tier badge · Taunt shield'],
  ttierScale: ['Size', '×', 'Badge size on the Taunt shield.', 'Tier badge · Taunt shield'],

  otierX:     ['Horizontal', 'px', 'Nudges the tier badge sideways on the circle frame.', 'Tier badge · circle frame'],
  otierY:     ['Vertical', 'px', 'Nudges them vertically on the circle frame.', 'Tier badge · circle frame'],
  otierScale: ['Size', '×', 'Badge size on the circle frame.', 'Tier badge · circle frame'],






  spellX:     ['Horizontal', 'px', 'Nudges the Spell / Ruby type pill sideways.', 'Type pill'],
  spellY:     ['Vertical', 'px', 'Nudges it vertically.', 'Type pill'],
  spellScale: ['Size', '×', 'Size of the type pill.', 'Type pill'],

  multX:      ['Horizontal', 'px', 'Nudges the ×N multicast badge sideways.', '×N badge'],
  multY:      ['Vertical', 'px', 'Nudges it vertically.', '×N badge'],
  multScale:  ['Size', '×', 'Size of the badge.', '×N badge'],
  multBadge:  ['Fill colour', undefined, 'The single colour the badge’s minted gradient is mixed from — its highlight and shade are derived from this, not set separately.', '×N badge'],
  multFont:   ['Numeral colour', undefined, 'Colour of the number on the badge.', '×N badge'],
};

/** Declaration order IS render order, grouped by the part (and by frame shape where a part repeats). */
const ORDER: (keyof CardPillsConfig)[] = [
  'costX', 'costY', 'costScale',
  'tierX', 'tierY', 'tierScale',
  'stierX', 'stierY', 'stierScale',
  'ttierX', 'ttierY', 'ttierScale',
  'otierX', 'otierY', 'otierScale',
  'spellX', 'spellY', 'spellScale',
  'multX', 'multY', 'multScale', 'multBadge', 'multFont',
];

const controls: TunerControl<Extract<keyof CardPillsConfig, string>>[] = ORDER.map((key) => {
  const [label, unit, hint, group] = SPECS[key];
  if (COLOR_SET.has(key)) return { key, label, hint, group, kind: 'color' as const, min: 0, max: 0, step: 0 };
  const [min, max, step] = CARD_PILLS_RANGES[key as CardPillsNumKey];
  return { key, label, unit, hint, group, min, max, step };
});

export const SPEC: TunerSpec<CardPillsConfig> = {
  id: 'cardpills',                  // FROZEN — indexes this panel's dragged position in localStorage
  title: 'Card Pills',
  note: 'dev · live · cards',
  read: getCardPillsConfig,
  write: (key, value) => setCardPillsValue(key as CardPillsNumKey, value),
  // This config keeps a separate colour setter, because a colour mints a gradient rather than writing a var.
  writeColor: (key, value) => setCardPillsColor(key as CardPillsColorKey, value),
  reset: resetCardPillsConfig,
  defaults: PILLS_DEFAULTS,
  controls,
};

export function CardPillsTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
