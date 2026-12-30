/** The DEV tuner every painted attack shares (`paintConfig.ts` lists the dials). Production plays the defaults. */
import type { ConfigStore } from '../configStore';
import type { HeroAttackHandle, HeroAttackOptions } from '../options';
import { rareTunerSpec, type RareGlobalSpec } from '../rareTuner';
import { PAINT_DEFAULTS, PAINT_RANGES, PAINT_TIERS, type PaintConfig } from './paintConfig';

const GLOBALS: Record<string, RareGlobalSpec> = {
  previewDamage: ['Preview damage', undefined, 'The blow the You / Foe buttons use (preview only, never shipped).', 'Preview'],
  previewParts: ['Preview numbers', undefined, 'How many numbers combine in the preview (the tier plus survivors).', 'Preview'],
  tier2At: ['Tier 2 from', undefined, 'Shared damage tier 2 (6).', 'Damage tiers'],
  tier3At: ['Tier 3 from', undefined, 'Shared damage tier 3 (12).', 'Damage tiers'],
  tier4At: ['Tier 4 from', undefined, 'Shared damage tier 4 (20). A knockout always plays it.', 'Damage tiers'],
  absorbMs: ['Absorb', 'ms', 'The total sinking into the hero.', 'Whole attack'],
  leadMs: ['Breath', 'ms', 'The wait between the total sinking in and the attack starting.', 'Whole attack'],
  pushIn: ['Push in', '×', 'How far the view eases toward the hit at Tier 4 (smaller tiers take a share).', 'Whole attack'],
  reducedMs: ['Reduced motion', 'ms', 'With reduced motion on, how long after the numbers the blow lands.', 'Whole attack'],
  sfxGain: ['Sound', '×', 'Every sound of this attack together.', 'Whole attack'],
  sfxDuck: ['Duck others', '×', 'Other sounds dip to this while it plays (1 = no dip).', 'Whole attack'],
};

export function paintTunerSpec(i: { id: string; title: string; store: ConfigStore<PaintConfig>; play: (o: HeroAttackOptions) => HeroAttackHandle; verb: string; tierHints: readonly [string, string, string, string] }): ReturnType<typeof rareTunerSpec<PaintConfig>> {
  return rareTunerSpec<PaintConfig>({
    ...i, defaults: PAINT_DEFAULTS, ranges: PAINT_RANGES, globals: GLOBALS, levels: PAINT_TIERS,
    levelNames: { t1: 'Tier 1 (1 to 5)', t2: 'Tier 2 (6 to 11)', t3: 'Tier 3 (12 to 19)', t4: 'Tier 4 (20 and up)' },
    suffixes: ['Pace'], levelSpecs: { Pace: ['Pace', '×', 'How fast this tier plays up to the hit (1 = as authored).'] },
    colors: [['colorPlayer', 'Your side', 'Your total colour when YOU attack.'], ['colorFoe', 'Foe side', 'Their total colour when THEY attack.']],
    clipOf: {}, note: () => 'dev · a painted attack: its look is authored in code', smallHint: i.tierHints[0], bigHint: i.tierHints[3],
  });
}
