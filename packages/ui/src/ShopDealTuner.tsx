import {
  SD_DEFAULTS, SD_DESC, SD_RANGES,
  getShopDealConfig, resetShopDealConfig, setShopDealValue, type ShopDealConfig,
} from './shopDealConfig';
import { TunerPanel } from './TunerPanel';
import type { TunerControl, TunerSpec, TunerUnit } from './tunerSchema';
import { SHOP_DEAL_TEST_EVENT } from './useShopDeal';

/**
 * DEV-only tuner for the shop REFRESH "deal": the old offers fade out, the new ones drop in right to left, each
 * landing with a soft thud. The drop's look is live via `--sd-*` vars; timing and thud jitter are read at each
 * deal. Shipping a feel means pasting the JSON into `SD_DEFAULTS` *and* mirroring it into the styles.css fallbacks.
 *
 * "Deal" replays the deal on the CURRENT shop without rolling (no Gold spent), so a dial can be judged over and over.
 * `interrupt` has no control: only `finish` is built (see shopDealConfig.ts).
 */
type NumKey = keyof typeof SD_RANGES;

/** `[label, unit, group]` per control; the hint is the config module's own `SD_DESC` line. */
const SPECS: Record<NumKey | 'enabled' | 'leftToRight', [string, TunerUnit | undefined, string]> = {
  enabled:     ['Deal on Refresh', undefined, 'Deal'],
  leftToRight: ['Leftmost first', undefined, 'Deal'],
  fadeOutMs:   ['Old offers fade', 'ms', 'Deal'],
  staggerMs:   ['Gap between cards', 'ms', 'Deal'],
  dropMs:      ['Spring duration', 'ms', 'Spring'],
  startScale:  ['Start size', undefined, 'Spring'],
  peakScale:   ['Peak size', undefined, 'Spring'],
  dropPx:      ['Lift height', 'px', 'Spring'],
  overshootPx: ['Landing dip', 'px', 'Spring'],
  rattleDeg:   ['Clatter (flat spin)', undefined, 'Spring'],
  rattleYDeg:  ['Clatter (side swing)', undefined, 'Spring'],
  rattleXDeg:  ['Clatter (front tip)', undefined, 'Spring'],
  rattleMs:    ['Flat spin speed', 'ms', 'Clatter speed'],
  rattleYMs:   ['Side swing speed', 'ms', 'Clatter speed'],
  rattleXMs:   ['Front tip speed', 'ms', 'Clatter speed'],
  fanOut:      ['Fan out from centre', undefined, 'Spring'],
  thudVolume:  ['Volume', undefined, 'Thud'],
  pitchSemis:  ['Pitch randomness', undefined, 'Thud'],
  volJitter:   ['Volume randomness', undefined, 'Thud'],
  landDust:    ['Landing dust', undefined, 'Dust'],
  landDustSpellSize: ['Spell dust size', undefined, 'Dust'],
};

const ORDER: (NumKey | 'enabled' | 'leftToRight')[] = ['enabled', 'leftToRight', 'fadeOutMs', 'staggerMs', 'dropMs', 'startScale', 'peakScale', 'dropPx', 'overshootPx', 'rattleDeg', 'rattleYDeg', 'rattleXDeg', 'rattleMs', 'rattleYMs', 'rattleXMs', 'fanOut', 'thudVolume', 'pitchSemis', 'volJitter', 'landDust', 'landDustSpellSize'];

const controls: TunerControl<Extract<keyof ShopDealConfig, string>>[] = ORDER.map((key) => {
  const [label, unit, group] = SPECS[key];
  const hint = SD_DESC[key];
  if (key === 'enabled' || key === 'leftToRight') {
    return { key, label, hint, group, kind: 'toggle' as const, min: 0, max: 1, step: 1 };
  }
  const [min, max, step] = SD_RANGES[key];
  return { key, label, unit, hint, group, min, max, step };
});

export const SPEC: TunerSpec<ShopDealConfig> = {
  id: 'shopdeal',                   // FROZEN: indexes this panel's dragged position in localStorage
  title: 'Shop Deal',
  note: 'dev · live · press Deal',
  read: getShopDealConfig,
  // The toggle writes 1/0; every other control is a plain number.
  write: (key, value) => {
    if (key === 'enabled' || key === 'leftToRight') setShopDealValue(key, value >= 1);
    else if (key !== 'interrupt') setShopDealValue(key, value);
  },
  reset: resetShopDealConfig,
  defaults: SD_DEFAULTS,
  controls,
  buttonsOnTop: true,
  actions: [{
    label: 'Deal',
    hint: 'Replays the deal on the current shop without rolling: the offers fade out and drop back in, right to left.',
    run: () => window.dispatchEvent(new CustomEvent(SHOP_DEAL_TEST_EVENT)),
  }],
};

export function ShopDealTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
