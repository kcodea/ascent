import { poisonStore, playHeroPoison } from './heroPoison/heroPoison';
import { paintTunerSpec } from './heroAttack/paint/paintTuner';
import { TunerPanel } from './TunerPanel';

/** DEV tuner for Venom Volley. The play buttons run the real attack between the two real portraits; they never touch the run. */
const tuner = paintTunerSpec({
  id: 'heropoison', title: 'Hero Attack: Venom Volley', store: poisonStore, play: playHeroPoison, verb: 'You poison',
  tierHints: ['Tier 1: a small sting of veins.', 'Tier 2: halfway, one beat.', 'Tier 3: the whole face, two beats.', 'Tier 4: they lash across the table and erupt.'],
});

export const SPEC = tuner.spec;
export const demo = tuner.demo;

if (import.meta.env.DEV && typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__heroPoison = { demo };

export function HeroPoisonTuner(): JSX.Element {
  return <TunerPanel spec={SPEC} />;
}
