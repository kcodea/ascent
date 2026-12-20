import { patchNote } from '../patchNoteFile';

export default patchNote({
  date: '2026-12-19',
  category: 'Systems',
  text: 'Broad-Axe Brakka has a new attack animation: a wind-up and a fast lunge, one golden line across every minion hit, and then they all slide apart and snap back together.',
  details: [
    'All the damage lands at the moment they come apart. Minions that die do not come back together.',
    'It is only how the attack looks and sounds. Damage and Cleave work as before.',
  ],
});
