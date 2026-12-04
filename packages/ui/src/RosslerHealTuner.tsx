import { ROSSLER_HEAL_DEFAULTS, ROSSLER_HEAL_RANGES, getRosslerHealConfig, resetRosslerHealConfig, setRosslerHealValue, type RosslerHealConfig } from './rosslerHeal/rosslerHealConfig';
import { playRosslerHealFx, type HealTarget } from './rosslerHeal/rosslerHealFx';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';

/**
 * DEV 💛 ROSSLER HEAL tuner: every timing and size of Handsome's restoration (`rosslerHeal/rosslerHealConfig.ts`). Live:
 * the runtime reads the config at every fire. ▶ Preview plays it on screen from the hero power to the first three minions
 * it finds. Copy values → paste into the config's DEFAULTS to bake.
 */
type Key = keyof RosslerHealConfig;
const ROWS: [Key, string, TunerUnit | undefined, string, string, 'toggle'?][] = [
  ['chargeMs', 'Gather time', 'ms', 'How long his power gathers itself before the comets leave.', 'The power'],
  ['chargeScale', 'Gather size', '×', 'How large the warm glow on the power grows.', 'The power'],
  ['chargeGlow', 'Gather glow', 'opacity', 'The warm glow on the power. 0 hides it.', 'The power'],
  ['departAt', 'Release at', 'ms', 'When the first comet leaves the power.', 'The comets'],
  ['staggerMs', 'Stagger', 'ms', 'Between allies, left to right.', 'The comets'],
  ['travelMs', 'Flight time', 'ms', 'How long each comet flies. The ally is restored as it lands.', 'The comets'],
  ['bowPx', 'Bow', 'px', 'How far the flight bows upward.', 'The comets'],
  ['headSize', 'Head size', '×', 'The comet head.', 'The comets'],
  ['trailCount', 'Trail sparks', undefined, 'Sparks in the trail.', 'The comets'],
  ['trailMs', 'Trail length', 'ms', 'How far back along its path the trail reaches.', 'The comets'],
  ['flash', 'Flash', 'opacity', 'The hot flash over the card on the landing frame.', 'The restore'],
  ['flashMs', 'Flash time', 'ms', 'How long the flash lasts. Keep it short: it is over the card art.', 'The restore'],
  ['glow', 'Warm glow', 'opacity', 'The warm glow under the card while it restores.', 'The restore'],
  ['glowSize', 'Glow size', '×', 'The glow against the card.', 'The restore'],
  ['restoreMs', 'Restore time', 'ms', 'How long the landing picture lives. Nothing outlives it.', 'The restore'],
  ['ring', 'Ring', 'opacity', 'The ring at the card\'s feet.', 'The restore'],
  ['ringSize', 'Ring size', '×', 'The ring against the card width.', 'The restore'],
  ['winkAt', 'Wink at', 'ms', 'When the star winks at the card\'s corner, after the landing.', 'The wink'],
  ['winkSize', 'Wink size', '×', 'The wink against the card width.', 'The wink'],
  ['wink', 'Wink', 'opacity', 'The wink. 0 hides it.', 'The wink'],
  ['motes', 'Motes', undefined, 'Motes rising off the card\'s edges.', 'The sparkle'],
  ['moteRisePx', 'Mote rise', 'px', 'How far they rise.', 'The sparkle'],
  ['badgeSparks', 'Badge sparks', undefined, 'Sparks off the Health badge as the number rolls back.', 'The sparkle'],
  ['sound', 'Sound', undefined, 'The shimmer on the release and the chime on the first landing.', 'The sparkle', 'toggle'],
];

const controls: TunerControl<Key>[] = ROWS.map(([key, label, unit, hint, group, kind]): TunerControl<Key> => {
  const [min, max, step] = ROSSLER_HEAL_RANGES[key];
  return kind === 'toggle'
    ? { key, label, hint, group, kind, min, max, step, onValue: 1, offValue: 0, onOffLabels: ['on', 'off'] }
    : { key, label, unit, hint, group, min, max, step };
});

/** Preview: from the hero power to up to three minions on screen (left to right). */
export function previewRosslerHeal(): void {
  const btn = document.querySelector('.statusbar .heropowerbtn')?.getBoundingClientRect();
  const units = [...document.querySelectorAll<HTMLElement>('[data-uid]')].map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter((u) => u.r.width > 60 && u.r.height > 80).slice(0, 3);
  const targets: HealTarget[] = units.map((u) => ({ uid: u.el.dataset.uid ?? '', cx: u.r.left + u.r.width / 2, cy: u.r.top + u.r.height / 2, w: u.r.width, h: u.r.height, amount: 0 }))
    .sort((a, b) => a.cx - b.cx);
  if (!targets.length) return;
  const from = btn ? { x: btn.left + btn.width / 2, y: btn.top + btn.height / 2 } : { x: targets[0]!.cx, y: targets[0]!.cy + 300 };
  playRosslerHealFx({ from, targets });
}

export const SPEC: TunerSpec<RosslerHealConfig> = {
  id: 'rosslerheal', // FROZEN
  title: 'Rossler Heal',
  note: 'dev · live',
  read: getRosslerHealConfig,
  write: (key, value) => setRosslerHealValue(key, value),
  reset: resetRosslerHealConfig,
  defaults: ROSSLER_HEAL_DEFAULTS,
  controls,
  buttonsOnTop: true,
  actions: [{ label: '▶ Preview', hint: 'Plays it now from your hero power to the first three minions on screen.', run: () => { previewRosslerHeal(); } }],
};

export function RosslerHealTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}

// DEV capture handle (the art loop's isolated Playwright rig): play it on any points.
if (import.meta.env.DEV && typeof window !== 'undefined') {
  (window as unknown as { __rosslerHeal?: unknown }).__rosslerHeal = { play: playRosslerHealFx, preview: previewRosslerHeal };
}
