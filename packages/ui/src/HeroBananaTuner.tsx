import { bananaStore, playHeroBanana } from './heroBanana/heroBanana';
import { paintTunerSpec } from './heroAttack/paint/paintTuner';
import { TunerPanel } from './TunerPanel';

/** DEV tuner for Banana Cannon. The play buttons run the real attack between the two real portraits; they never touch the run. */
const tuner = paintTunerSpec({
  id: 'herobanana', title: 'Hero Attack: Banana Cannon', store: bananaStore, play: playHeroBanana, verb: 'You fire',
  tierHints: ['Tier 1: one banana, one punch.', 'Tier 2: three shots, then two slams.', 'Tier 3: six shots, then three slams.', 'Tier 4: ten shots and a giant, then four slams.'],
});

export const SPEC = tuner.spec;
export const demo = tuner.demo;

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__heroBanana = { demo };

export function HeroBananaTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
