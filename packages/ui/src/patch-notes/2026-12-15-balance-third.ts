import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-15',
  category: 'Balance',
  text: 'Balance: Grim, Derenor, Gilligan and eight more changes.',
  details: [
    'Grim: Tier 4, gives +6/+5. It was Tier 5 and +8/+8.',
    'Derenor: when you play 5 minions, get a random Beast. It counted minions you bought.',
    'Gilligan: Quest: activate an Equipment. Reward: get a Tune-Up.',
    'Stopwatch: gives its minion at End of Turn. It was Start of Turn.',
    'Small Print: Tier 2, Consume 3 minions. It was Tier 1 and 4.',
    'Fatecarver: +7/+7. It was +6/+6.',
    'Broodfire: +2/+2. It was +3/+3.',
    'Fine Dining: Tier 1. It was Tier 2.',
    'Moshmellows: Tier 3. It was Tier 4.',
    'Beastmaster: Tier 5. It was Tier 6.',
    'White Belt Walter: Tier 6. It was Tier 5.',
  ],
});
