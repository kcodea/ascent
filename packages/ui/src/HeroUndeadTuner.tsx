import { undeadStore, playHeroUndead } from './heroUndead/heroUndead';
import { paintTunerSpec } from './heroAttack/paint/paintTuner';
import { TunerPanel } from './TunerPanel';

/** DEV tuner for Grave Call. The play buttons run the real attack between the two real portraits; they never touch the run. */
const tuner = paintTunerSpec({
  id: 'heroundead', title: 'Hero Attack: Grave Call', store: undeadStore, play: playHeroUndead, verb: 'You call',
  tierHints: ['Tier 1: two tendrils, a tug.', 'Tier 2: three tendrils.', 'Tier 3: five tendrils, a third of the way.', 'Tier 4: seven tendrils, to the middle of the table.'],
});

export const SPEC = tuner.spec;
export const demo = tuner.demo;

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__heroUndead = { demo };

export function HeroUndeadTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
