import { wrestleStore, playHeroWrestle } from './heroWrestle/heroWrestle';
import { paintTunerSpec } from './heroAttack/paint/paintTuner';
import { TunerPanel } from './TunerPanel';

/** DEV tuner for Top Rope. The play buttons run the real attack between the two real portraits; they never touch the run. */
const tuner = paintTunerSpec({
  id: 'herowrestle', title: 'Hero Attack: Top Rope', store: wrestleStore, play: playHeroWrestle, verb: 'You throw',
  tierHints: ['Tier 1: one rope, a bump.', 'Tier 2: two ropes.', 'Tier 3: most of the way across.', 'Tier 4: the full table, three ropes.'],
});

export const SPEC = tuner.spec;
export const demo = tuner.demo;

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__heroWrestle = { demo };

export function HeroWrestleTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
